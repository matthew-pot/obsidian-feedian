// Vault のノートと記事を RelatedEngine に読み込む。初回は開いたときにまとめて読み、以後は変更のたびに差し替える。

import { App, TFile, getAllTags, getFrontMatterInfo } from "obsidian";
import { RelatedEngine, type RelatedResult } from "./engine";

const MAX_BYTES = 200_000;

export class RelatedService {
  readonly engine = new RelatedEngine();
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
    this.dirty.delete(path);
  }

  rename(oldPath: string, newPath: string): void {
    this.engine.rename(oldPath, newPath);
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
    this.engine.upsert({
      id: file.path,
      kind: article ? "article" : "note",
      title: file.basename,
      text: article && typeof fm?.summary === "string" ? `${fm.summary}\n${body}` : body,
      lang: typeof fm?.lang === "string" ? fm.lang : undefined,
      tags: cache ? (getAllTags(cache) ?? []).map((t) => t.replace(/^#/, "")) : [],
      links,
      version: file.stat.mtime,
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
        for (let i = 0; i < files.length; i++) {
          await this.load(files[i]!);
          // 画面を止めないよう、ときどき手放す
          if (i % 200 === 199) await new Promise((r) => window.setTimeout(r, 0));
        }
        this.ready = true;
      })();
    }
    await this.building;
  }

  get isReady(): boolean {
    return this.ready;
  }

  async related(path: string): Promise<RelatedResult> {
    await this.ensure();
    const f = this.app.vault.getFileByPath(path);
    if (f) await this.load(f);
    return this.engine.query(path);
  }
}
