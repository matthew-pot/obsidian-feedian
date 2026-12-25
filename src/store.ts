// 記事のノートの保存と索引。すべての記事を1件ずつノートにし、上限を超えたら古いものから削除する。
// 削除しないもの: 保存した記事（saved: true）、記事フォルダの外のノートからリンクされた記事。

import { articleTitle, safeName, titleIsCut } from "./names";
import { looksPartial } from "./fulltext";
import { App, TFile, normalizePath, stringifyYaml, htmlToMarkdown, getFrontMatterInfo, Events } from "obsidian";
import type { ArticleMeta, Rating, Subscription } from "./types";
import { addAskEntry, splitAskSection } from "./ask";
import type { ParsedItem } from "./feeds/parse";

/** 記事の印（ノートのプロパティ） */
export type Flag = "read" | "saved" | "hidden";

export const TR_START = "%% feedian:translation %%";
export const TR_END = "%% feedian:translation-end %%";

/** frontmatter と「AI に聞いたこと」を除いた記事のノートを、本文と訳文に分ける */
export function splitTranslation(rest: string): { body: string; translation: string | null } {
  const s = rest.indexOf(TR_START);
  if (s < 0) return { body: rest.trim(), translation: null };
  const e = rest.indexOf(TR_END, s);
  return {
    body: (rest.slice(0, s) + (e >= 0 ? rest.slice(e + TR_END.length) : "")).trim(),
    translation: rest.slice(s + TR_START.length, e >= 0 ? e : undefined).trim(),
  };
}

/** 取り込む前の HTML の掃除：危ない要素を除き、相対 URL を絶対にする。 */
export function cleanHtml(html: string, base: string): HTMLElement {
  const doc = new DOMParser().parseFromString(html, "text/html");
  doc.querySelectorAll("script, style, noscript, iframe, form, input, button, object, embed, link, meta").forEach((e) => e.remove());
  doc.querySelectorAll("img").forEach((img) => {
    const src = img.getAttribute("src") ?? img.getAttribute("data-src") ?? "";
    if (img.getAttribute("width") === "1" || img.getAttribute("height") === "1" || !src || src.startsWith("data:")) {
      img.remove();
      return;
    }
    try {
      img.setAttribute("src", new URL(src, base).href);
    } catch {
      img.remove();
    }
  });
  doc.querySelectorAll("a[href]").forEach((a) => {
    try {
      a.setAttribute("href", new URL(a.getAttribute("href") ?? "", base).href);
    } catch {
      a.removeAttribute("href");
    }
  });
  return doc.body;
}

function str(v: unknown): string {
  return typeof v === "string" ? v : typeof v === "number" || typeof v === "boolean" ? String(v) : "";
}

/** 変わったのが概要文とその訳だけか */
export function onlySummaryChanged(a: ArticleMeta, b: ArticleMeta): boolean {
  const rest = (m: ArticleMeta) => JSON.stringify({ ...m, summary: "", summaryTr: "", summaryPage: "" });
  return (a.summary !== b.summary || a.summaryTr !== b.summaryTr || a.summaryPage !== b.summaryPage) && rest(a) === rest(b);
}

export class ArticleStore extends Events {
  private index = new Map<string, ArticleMeta>();

  constructor(
    private app: App,
    private folder: () => string,
  ) {
    super();
  }

  inFolder(path: string): boolean {
    const f = normalizePath(this.folder());
    return path.startsWith(f + "/");
  }

  all(): ArticleMeta[] {
    return [...this.index.values()];
  }

  get(path: string): ArticleMeta | undefined {
    return this.index.get(path);
  }

  /** frontmatter から索引を作り直す */
  rebuild(): void {
    this.index.clear();
    for (const f of this.app.vault.getMarkdownFiles()) this.refreshFile(f, false);
    this.trigger("changed");
  }

  refreshFile(file: TFile, notify = true): void {
    const fm = this.app.metadataCache.getFileCache(file)?.frontmatter;
    if (!fm || fm.feedian !== "article") {
      if (this.index.delete(file.path) && notify) this.trigger("changed");
      return;
    }
    const published = Date.parse(str(fm.published));
    const prev = this.index.get(file.path);
    const next: ArticleMeta = {
      path: file.path,
      title: articleTitle(file.basename, str(fm.full_title)),
      subId: str(fm.feed_id),
      feedTitle: str(fm.feed),
      url: str(fm.url),
      published: Number.isNaN(published) ? file.stat.ctime : published,
      lang: str(fm.lang),
      thumbnail: str(fm.thumbnail),
      thumbPage: str(fm.thumbnail_page),
      summary: str(fm.summary),
      summaryPage: str(fm.summary_page),
      titleTr: str(fm.title_tr),
      summaryTr: str(fm.summary_tr),
      trLang: str(fm.tr_lang),
      read: fm.read === true,
      saved: fm.saved === true,
      ...(fm.hidden === true ? { hidden: true } : {}),
      ...(fm.rating === "good" || fm.rating === "bad" ? { rating: fm.rating as Rating } : {}),
      fulltext: str(fm.fulltext),
      video: str(fm.video),
    };
    this.index.set(file.path, next);
    if (!notify) return;
    // 概要文だけが変わったときは、カードを描き直さない（開いている吹き出しが消えないように）。吹き出しだけに知らせる
    if (prev && onlySummaryChanged(prev, next)) this.trigger("summary", file.path);
    else this.trigger("changed");
  }

  forget(path: string): void {
    if (this.index.delete(path)) this.trigger("changed");
  }

  async create(sub: Subscription, item: ParsedItem, extra: { titleTr?: string; summaryTr?: string; trLang?: string; lang?: string }): Promise<TFile> {
    const folder = normalizePath(`${this.folder()}/${safeName(sub.title || new URL(sub.url).hostname, 60)}`);
    if (!this.app.vault.getAbstractFileByPath(folder)) await this.app.vault.createFolder(folder).catch(() => undefined);
    const base = safeName(item.title || item.link || "Untitled");
    let path = normalizePath(`${folder}/${base}.md`);
    for (let n = 2; this.app.vault.getAbstractFileByPath(path); n++) path = normalizePath(`${folder}/${base} ${n}.md`);

    const fm: Record<string, unknown> = {
      feedian: "article",
      feed: sub.title,
      feed_id: sub.id,
      url: item.link,
      published: item.published ?? new Date().toISOString(),
      lang: extra.lang || sub.lang || "",
      thumbnail: item.thumbnail ?? "",
      summary: item.summary,
      read: false,
      saved: false,
      fulltext: sub.fulltext ?? "feed",
    };
    if (titleIsCut(item.title)) fm.full_title = item.title.trim();
    if (item.author) fm.author = item.author;
    if (item.videoId) fm.video = item.videoId;
    if (extra.titleTr) fm.title_tr = extra.titleTr;
    if (extra.summaryTr) fm.summary_tr = extra.summaryTr;
    if (extra.trLang && (extra.titleTr || extra.summaryTr)) fm.tr_lang = extra.trLang;

    let body = item.html ? htmlToMarkdown(cleanHtml(item.html, item.link || sub.url)).trim() : "";
    // フィードが全文入りでも、記事ごとに抜粋のことがある。抜粋らしければ、開いたときにページから全文を取る
    if (fm.fulltext === "feed" && !item.videoId && item.link && looksPartial(body)) fm.fulltext = "page";
    if (item.videoId) body = `![](https://www.youtube.com/watch?v=${item.videoId})\n\n${body}`;
    const content = `---\n${stringifyYaml(fm)}---\n\n${body}\n`;
    return this.app.vault.create(path, content);
  }

  async setFlag(path: string, key: Flag, value: boolean): Promise<void> {
    if (await this.writeFlag(path, key, value)) this.trigger("changed");
  }

  /** いくつもの記事に同じ印を付ける（全部を既読にする・隠すなど）。描き直しは最後に1回 */
  async setFlags(paths: string[], key: Flag, value: boolean): Promise<void> {
    let any = false;
    for (const path of paths) if (await this.writeFlag(path, key, value)) any = true;
    if (any) this.trigger("changed");
  }

  /** 印をノートのプロパティに書く。hidden は外すときプロパティごと消す（ふだんの記事には書かない） */
  private async writeFlag(path: string, key: Flag, value: boolean): Promise<boolean> {
    const f = this.app.vault.getFileByPath(path);
    if (!f) return false;
    await this.app.fileManager.processFrontMatter(f, (fm: Record<string, unknown>) => {
      if (key === "hidden" && !value) delete fm[key];
      else fm[key] = value;
    });
    const m = this.index.get(path);
    if (!m) return false;
    if (key === "hidden") {
      if (value) m.hidden = true;
      else delete m.hidden;
    } else m[key] = value;
    return true;
  }

  /** 評価を書く（プロパティ rating）。undefined なら消す */
  async setRating(path: string, value: Rating | undefined): Promise<void> {
    const f = this.app.vault.getFileByPath(path);
    if (!f) return;
    await this.app.fileManager.processFrontMatter(f, (fm: Record<string, unknown>) => {
      if (value) fm.rating = value;
      else delete fm.rating;
    });
    const m = this.index.get(path);
    if (m) {
      if (value) m.rating = value;
      else delete m.rating;
      this.trigger("changed");
    }
  }

  async setFields(path: string, fields: Record<string, string>): Promise<void> {
    const f = this.app.vault.getFileByPath(path);
    if (!f) return;
    await this.app.fileManager.processFrontMatter(f, (fm: Record<string, unknown>) => {
      Object.assign(fm, fields);
    });
  }

  /** 本文と訳文（frontmatter を除く） */
  async readBody(path: string): Promise<{ body: string; translation: string | null }> {
    const f = this.app.vault.getFileByPath(path);
    if (!f) return { body: "", translation: null };
    // 「AI に聞いたこと」の欄は本文でも訳文でもない
    const text = splitAskSection(await this.app.vault.cachedRead(f)).rest;
    const info = getFrontMatterInfo(text);
    return splitTranslation(text.slice(info.contentStart));
  }

  /** 本文を置き換える。前の本文の訳文は合わなくなるので捨てる（次に訳すときに全文を訳し直す） */
  async replaceBody(path: string, body: string): Promise<void> {
    const f = this.app.vault.getFileByPath(path);
    if (!f) return;
    await this.app.vault.process(f, (whole) => {
      // 「AI に聞いたこと」の欄は残す
      const { rest: text, section } = splitAskSection(whole);
      const info = getFrontMatterInfo(text);
      const head = text.slice(0, info.contentStart);
      return `${head}\n${body.trim()}\n${section ? `\n${section}\n` : ""}`;
    });
  }

  async writeTranslation(path: string, translation: string): Promise<void> {
    const f = this.app.vault.getFileByPath(path);
    if (!f) return;
    await this.app.vault.process(f, (whole) => {
      // 「AI に聞いたこと」の欄は残し、訳文のあとに置く
      const { rest: text, section } = splitAskSection(whole);
      const s = text.indexOf(TR_START);
      const base = s >= 0 ? text.slice(0, s).trimEnd() : text.trimEnd();
      return `${base}\n\n${TR_START}\n${translation.trim()}\n${TR_END}\n${section ? `\n${section}\n` : ""}`;
    });
  }

  /** 「AI に聞いたこと」の欄に1件書き足す（欄が無ければ見出しを付けて作る） */
  async appendAsk(path: string, entry: string, heading: string): Promise<boolean> {
    const f = this.app.vault.getFileByPath(path);
    if (!f) return false;
    await this.app.vault.process(f, (text) => addAskEntry(text, entry, heading));
    return true;
  }

  /** 上限を超えた分を古い順に削除する。削除した件数を返す。 */
  async prune(max: number): Promise<number> {
    const list = this.all().sort((a, b) => a.published - b.published);
    let excess = list.length - max;
    if (excess <= 0) return 0;
    const linked = new Set<string>();
    const resolved = this.app.metadataCache.resolvedLinks;
    for (const src in resolved) {
      // 記事どうしのリンクは数えない。Feedian のフォルダの中でも、記事でないノート（「元の記事」のノートなど）からのリンクは数える
      if (this.inFolder(src) && this.index.has(src)) continue;
      for (const dst in resolved[src]) linked.add(dst);
    }
    let removed = 0;
    for (const a of list) {
      if (excess <= 0) break;
      if (a.saved || linked.has(a.path)) continue;
      const f = this.app.vault.getFileByPath(a.path);
      if (!f) continue;
      await this.app.fileManager.trashFile(f);
      this.index.delete(a.path);
      excess--;
      removed++;
    }
    if (removed) this.trigger("changed");
    return removed;
  }
}
