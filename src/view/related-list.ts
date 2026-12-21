// 記事に関連する Vault のノート・意外なつながり・似ている記事の一覧（理由つき）。
// 記事のポップアップと、1列モードの右の欄で使う。

import { setIcon, type TFile } from "obsidian";
import type FeedianPlugin from "../main";
import type { RelatedHit } from "../related/engine";
import type { Related } from "../related/service";
import { formatWhy } from "./why";

export interface RelatedListOptions {
  /** 似ている記事を押したとき */
  openArticle: (path: string) => void;
  /** ノートを押したとき */
  openNote: (file: TFile) => void;
}

export class RelatedList {
  readonly el: HTMLElement;
  /** 記事を替えたら、前の記事の結果は描かない */
  private token = 0;
  private timer = 0;

  constructor(
    private plugin: FeedianPlugin,
    private opts: RelatedListOptions,
  ) {
    this.el = createDiv("feedian-related-list");
  }

  /**
   * 記事を替える。wait（ミリ秒）を渡すと、そのあいだに次の記事へ移らなかったときだけ調べる
   * （続けて送っているときに、通り過ぎる記事まで計算しない）。それまでは前の一覧を残す
   */
  setArticle(path: string, wait = 0): void {
    const token = ++this.token;
    window.clearTimeout(this.timer);
    if (!wait) return void this.load(path, token);
    this.timer = window.setTimeout(() => void this.load(path, token), wait);
  }

  /** 待っている計算と、届いていない結果を捨てる */
  stop(): void {
    this.token++;
    window.clearTimeout(this.timer);
  }

  private async load(path: string, token: number): Promise<void> {
    const { t } = this.plugin.i18n;
    this.el.empty();
    this.el.createEl("h3", { text: t("popup.relatedNotes") });
    const loading = this.el.createDiv({ cls: "feedian-muted", text: this.plugin.related.isReady ? "" : t("popup.indexing") });
    let result: Related;
    try {
      result = await this.plugin.related.related(path);
    } catch (e) {
      console.error("Feedian: related", e);
      if (token === this.token) loading.setText("");
      return;
    }
    if (token !== this.token) return;
    loading.remove();
    if (!result.notes.length) this.el.createDiv({ cls: "feedian-muted", text: t("popup.noRelated") });
    for (const hit of result.notes) this.item(hit, false);
    if (result.bridge) {
      this.el.createEl("h3", { text: t("popup.bridge") });
      this.el.createDiv({ cls: "feedian-muted", text: t("popup.bridgeHint") });
      this.item(result.bridge, true);
    }
    if (result.articles.length) {
      this.el.createEl("h3", { text: t("popup.similar") });
      for (const { id, score, shared, also } of result.articles) {
        this.item({ id, kind: "article", score, why: { kind: "shared", items: shared.slice(0, 3).map((value) => ({ type: "term", value })) } }, false);
        this.also(also);
      }
    }
    this.el.createDiv({ cls: "feedian-footnote", text: t("popup.footnote") });
    this.el.scrollTop = 0;
  }

  /** 同じ出来事を伝えるほかの記事：フィードの名前だけを1行に並べる */
  private also(paths: string[]): void {
    const metas = paths.flatMap((p) => this.plugin.store.get(p) ?? []);
    if (!metas.length) return;
    const row = this.el.createDiv({ cls: "feedian-related-also" });
    row.createSpan({ text: this.plugin.i18n.t("popup.alsoIn") });
    for (const m of metas) {
      const title = this.plugin.displayTitle(m);
      const b = row.createEl("button", { text: this.plugin.feedNameOf(m), attr: { title, "aria-label": `${this.plugin.feedNameOf(m)}: ${title}` } });
      b.onclick = () => this.opts.openArticle(m.path);
    }
  }

  private item(hit: RelatedHit, bridge: boolean): void {
    const { app } = this.plugin;
    const file = app.vault.getFileByPath(hit.id);
    if (!file) return;
    const meta = hit.kind === "article" ? this.plugin.store.get(hit.id) : undefined;
    const b = this.el.createEl("button", { cls: "feedian-related" + (bridge ? " is-bridge" : "") });
    const row = b.createDiv("feedian-related-title");
    setIcon(row.createSpan(), hit.kind === "article" ? "newspaper" : "file-text");
    const title = meta ? this.plugin.displayTitle(meta) : file.basename;
    // 2行に収まらないときのために、全文は指したときに出す
    row.createSpan({ text: title, attr: { title } });
    b.createDiv({ cls: "feedian-related-path", text: meta ? this.plugin.feedNameOf(meta) : (file.parent?.path ?? "") });
    b.createDiv({ cls: "feedian-related-why", text: formatWhy(hit.why, app, this.plugin.i18n, this.plugin.uiContentLang) });
    b.onclick = () => (meta ? this.opts.openArticle(hit.id) : this.opts.openNote(file));
  }
}
