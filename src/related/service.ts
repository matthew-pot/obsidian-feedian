// Vault のノートと記事を RelatedEngine に読み込む。初回は開いたときにまとめて読み、以後は変更のたびに差し替える。

import { App, TFile, getAllTags, getFrontMatterInfo } from "obsidian";
import { splitAskSection } from "../ask";
import { articleTitle } from "../names";
import { splitTranslation } from "../store";
import { RelatedEngine, type RelatedResult } from "./engine";
import { SimilarIndex, plainText, type SimilarHit } from "./similar";
import { tagKey, tagMeanings, type TagSense } from "./tag-meaning";

/** ノートの列の条件：タグとその意味（概念）と重み */
export interface NoteSense {
  tag: string;
  concept: string;
  weight: number;
}

export interface NoteSpec {
  senses: NoteSense[];
  /** ノートにタグがなく、リンク先・バックリンクのノートのタグを使った */
  linked: boolean;
}

export type Related = RelatedResult & { articles: SimilarHit[] };

const str = (v: unknown): string => (typeof v === "string" ? v : "");

const MAX_NOTE_SENSES = 8;
/** 条件に使う意味の重みの下限。リンク先のタグなら、リンク先のノートの3割以上に付いているもの */
const MIN_NOTE_SENSE = 0.3;

const MAX_BYTES = 200_000;

export class RelatedService {
  readonly engine = new RelatedEngine();
  private similar = new SimilarIndex();
  private ready = false;
  private building: Promise<void> | null = null;
  private dirty = new Set<string>();

  constructor(
    private app: App,
    private isArticle: (path: string) => boolean,
  ) {}

  markDirty(path: string): void {
    if (this.ready) this.dirty.add(path);
  }

  remove(path: string): void {
    this.engine.remove(path);
    this.similar.remove(path);
    this.dirty.delete(path);
  }

  rename(oldPath: string, newPath: string): void {
    this.engine.rename(oldPath, newPath);
    // 新しい名前では、読み直したときに入る
    this.similar.remove(oldPath);
    this.markDirty(newPath);
  }

  private async load(file: TFile): Promise<void> {
    if (file.stat.size > MAX_BYTES) return;
    if (this.engine.has(file.path, file.stat.mtime) && !this.dirty.has(file.path)) return;
    const text = await this.app.vault.cachedRead(file);
    const cache = this.app.metadataCache.getFileCache(file);
    const body = text.slice(getFrontMatterInfo(text).contentStart);
    const fm = cache?.frontmatter;
    const article = this.isArticle(file.path) || fm?.feedian === "article";
    const links = Object.keys(this.app.metadataCache.resolvedLinks[file.path] ?? {});
    // 読む文章だけを渡す（URL・画像・AIとのやりとりは語にしない）。訳文は言語の違う記事をつなぐので残す
    const prose = plainText(article ? splitAskSection(body).rest : body);
    this.engine.upsert({
      id: file.path,
      kind: article ? "article" : "note",
      title: file.basename,
      text: article && typeof fm?.summary === "string" ? `${plainText(fm.summary)}\n${prose}` : prose,
      lang: typeof fm?.lang === "string" ? fm.lang : undefined,
      tags: cache ? (getAllTags(cache) ?? []).map((t) => t.replace(/^#/, "")) : [],
      links,
      version: file.stat.mtime,
    });
    // 利用者が隠した記事は、似ている記事に出さない
    if (!article || !fm || fm.hidden === true) {
      this.similar.remove(file.path);
      return;
    }
    const { body: original, translation } = splitTranslation(splitAskSection(body).rest);
    const published = Date.parse(str(fm.published));
    this.similar.upsert({
      id: file.path,
      title: articleTitle(file.basename, str(fm.full_title)),
      summary: str(fm.summary),
      body: original,
      lang: str(fm.lang),
      translated: { title: str(fm.title_tr), summary: str(fm.summary_tr), body: translation ?? "", lang: str(fm.tr_lang) },
      feed: str(fm.feed_id),
      url: str(fm.url),
      published: Number.isNaN(published) ? undefined : published,
    });
  }

  /** すべてを読み込む（初回だけ時間がかかる） */
  async ensure(): Promise<void> {
    if (this.ready) {
      const paths = [...this.dirty];
      this.dirty.clear();
      for (const p of paths) {
        const f = this.app.vault.getFileByPath(p);
        if (f && f.extension === "md") await this.load(f);
      }
      return;
    }
    if (!this.building) {
      this.building = (async () => {
        const files = this.app.vault.getMarkdownFiles();
        for (const [i, file] of files.entries()) {
          await this.load(file);
          // 画面を止めないよう、ときどき手放す
          if (i % 200 === 199) await new Promise((r) => window.setTimeout(r, 0));
        }
        this.ready = true;
      })();
    }
    await this.building;
  }

  private meaningCache: { revision: number; meanings: Map<string, TagSense[]> } | null = null;

  /** タグの意味（タグの正規化した鍵 → 概念）。読み込みが済んでいなければ null */
  tagMeanings(): Map<string, TagSense[]> | null {
    if (!this.ready) return null;
    if (this.meaningCache?.revision !== this.engine.revision)
      this.meaningCache = { revision: this.engine.revision, meanings: tagMeanings(this.engine.notes()) };
    return this.meaningCache.meanings;
  }

  private specCache = new Map<string, { revision: number; spec: NoteSpec }>();

  /**
   * ノートの列の条件。ノートのタグの意味を使う。ノートにタグがなければ（MOC など）、リンク先とバックリンクのノートのタグを、
   * 付いているノートの割合で重みを付けて使う。読み込みが済んでいなければ null
   */
  noteSpec(path: string): NoteSpec | null {
    const meanings = this.tagMeanings();
    if (!meanings) return null;
    const cached = this.specCache.get(path);
    if (cached?.revision === this.engine.revision) return cached.spec;
    const notes = this.engine.notes();
    const byId = new Map(notes.map((x) => [x.id, x]));
    const sensesOf = (tag: string, w: number): NoteSense[] => (meanings.get(tagKey(tag)) ?? []).map((s) => ({ tag, concept: s.concept, weight: s.weight * w }));
    const me = byId.get(path);
    let senses = (me?.tags ?? []).flatMap((t) => sensesOf(t, 1));
    let linked = false;
    if (me && !senses.length) {
      const near = new Set([...me.links.filter((l) => byId.has(l)), ...notes.filter((x) => x.links.includes(path)).map((x) => x.id)]);
      const count = new Map<string, { label: string; n: number }>();
      for (const id of near)
        for (const t of new Set(byId.get(id)?.tags ?? [])) {
          const k = tagKey(t);
          const e = count.get(k) ?? { label: t, n: 0 };
          e.n++;
          count.set(k, e);
        }
      senses = [...count.values()].flatMap((e) => sensesOf(e.label, e.n / Math.max(1, near.size)));
      linked = senses.some((s) => s.weight >= MIN_NOTE_SENSE);
    }
    // 同じ概念は重みの大きいほうだけ
    const best = new Map<string, NoteSense>();
    for (const s of senses) if (s.weight >= MIN_NOTE_SENSE && (best.get(s.concept)?.weight ?? -1) < s.weight) best.set(s.concept, s);
    const spec = { senses: [...best.values()].sort((a, b) => b.weight - a.weight).slice(0, MAX_NOTE_SENSES), linked };
    this.specCache.set(path, { revision: this.engine.revision, spec });
    return spec;
  }

  /** タグの列の条件：そのタグの意味。意味のないタグは空。読み込みが済んでいなければ null */
  tagSpec(tag: string): NoteSpec | null {
    const meanings = this.tagMeanings();
    if (!meanings) return null;
    return { senses: (meanings.get(tagKey(tag)) ?? []).map((s) => ({ tag, concept: s.concept, weight: s.weight })), linked: false };
  }

  /**
   * 列にできる Vault のタグ：意味（話題）が分かるもの。付いているノートの多い順。
   * 「#inbox」「#todo」のように、どんな話題のノートにも付くタグは意味が出ないので入らない。読み込みが済んでいなければ null
   */
  meaningfulTags(): { tag: string; notes: number; senses: TagSense[] }[] | null {
    const meanings = this.tagMeanings();
    if (!meanings) return null;
    const count = new Map<string, { tag: string; notes: number }>();
    for (const n of this.engine.notes())
      for (const t of new Set(n.tags)) {
        const k = tagKey(t);
        const e = count.get(k) ?? { tag: t, notes: 0 };
        e.notes++;
        count.set(k, e);
      }
    return [...count]
      .filter(([k]) => meanings.has(k))
      .map(([k, e]) => ({ ...e, senses: meanings.get(k) ?? [] }))
      .sort((a, b) => b.notes - a.notes || a.tag.localeCompare(b.tag));
  }

  get isReady(): boolean {
    return this.ready;
  }

  async related(path: string): Promise<Related> {
    await this.ensure();
    const f = this.app.vault.getFileByPath(path);
    if (f) await this.load(f);
    return { ...this.engine.query(path), articles: this.similar.query(path) };
  }

  /** 記事の語の重み（長さ 1）。おすすめ順で、記事どうしを直接比べるのに使う */
  vector(path: string, limit?: number): [string, number][] {
    return this.similar.vector(path, limit);
  }

  /** 語の重みと各記事の近さ */
  match(vec: [string, number][]): Map<string, number> {
    return this.similar.match(vec);
  }
}
