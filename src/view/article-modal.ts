// 記事のポップアップ：全文をこの中で読む。外側のクリックと Esc・O で閉じる。
// 右側に、Vault の関連ノート・意外なつながり・似ている記事を、理由つきで出す。

import { looksPartial } from "../fulltext";
import { Component, MarkdownRenderer, Modal, setIcon } from "obsidian";
import type FeedianPlugin from "../main";
import type { ReaderView } from "./reader-view";
import { formatDateTime, timeAgo } from "./time";
import type { RelatedHit } from "../related/engine";
import { formatWhy } from "./why";
import { CONTENT_LANGS } from "../catalog/vocab";
import { LANG_NAMES } from "../settings";

export class ArticleModal extends Modal {
  onClosed: (() => void) | null = null;
  private component = new Component();
  private showTranslation = false;
  /** 利用者が原文に切り替えたか（見出しも原題にする） */
  private showOriginal = false;
  private renderToken = 0;

  constructor(
    private plugin: FeedianPlugin,
    private view: ReaderView,
    public path: string,
    private translateOnOpen = false,
  ) {
    super(plugin.app);
    this.modalEl.addClass("feedian-modal");
    const s = this.scope;
    const close = () => {
      this.close();
      return false;
    };
    s.register([], "o", close);
    s.register([], "j", () => (this.go(1), false));
    s.register([], "k", () => (this.go(-1), false));
    s.register([], "v", () => (this.plugin.openOriginal(this.plugin.store.get(this.path)), false));
    s.register([], "s", () => (void this.plugin.toggleSaved(this.plugin.store.get(this.path)).then(() => this.renderTop()), false));
    s.register([], "m", () => (void this.plugin.toggleRead(this.plugin.store.get(this.path)), false));
    const rate = (value: "good" | "bad") => () => (void this.plugin.rate(this.plugin.store.get(this.path), value).then(() => this.renderTop()), false);
    s.register([], "+", rate("good"));
    s.register(["Shift"], "+", rate("good"));
    s.register([], "=", rate("good"));
    s.register([], "-", rate("bad"));
    s.register([], "t", () => (void this.toggleTranslation(), false));
  }

  /** 訳文と原文を切り替える（コマンドからも使う） */
  toggleTranslationNow(): void {
    void this.toggleTranslation();
  }

  onOpen(): void {
    this.component.load();
    void this.show(this.path);
  }

  onClose(): void {
    this.plugin.rank.closing();
    this.component.unload();
    this.contentEl.empty();
    this.onClosed?.();
  }

  /** 次・前の記事に切り替える（J・K とコマンド） */
  go(d: number): void {
    const next = this.view.step(this.path, d);
    if (next) void this.show(next);
  }

  /** 開くたびに作り直す */
  async show(path: string): Promise<void> {
    this.path = path;
    this.showTranslation = false;
    this.showOriginal = false;
    const token = ++this.renderToken;
    const meta = this.plugin.store.get(path);
    if (!meta) return;
    if (!meta.read) void this.plugin.store.setFlag(path, "read", true);
    this.plugin.rank.opening(path, this.view.selectedIndex());

    const { t } = this.plugin.i18n;
    this.contentEl.empty();
    const layout = this.contentEl.createDiv("feedian-article-layout");
    const main = layout.createDiv("feedian-article-main");
    main.createDiv("feedian-article-top");
    const scroller = main.createDiv("feedian-article-scroll");
    scroller.setAttr("tabindex", "0");
    const aside = layout.createDiv("feedian-article-aside");
    this.renderTop();

    // サイトのロゴは記事の画像ではないので、大きくは出さない
    if (meta.thumbnail && !meta.video && meta.thumbPage !== "logo") {
      const hero = scroller.createDiv("feedian-article-hero");
      const img = hero.createEl("img", { attr: { src: meta.thumbnail, alt: "", referrerpolicy: "no-referrer" } });
      img.onerror = () => hero.remove();
    }
    // 見出しは訳題に置き換える（原題は、重ねると出る）
    scroller.createEl("h1", { cls: "feedian-article-title" });
    this.renderTitle();
    const notice = scroller.createDiv("feedian-article-notice");
    const bodyEl = scroller.createDiv("feedian-article-body markdown-rendered");
    const footer = scroller.createDiv("feedian-article-footer");
    const src = footer.createEl("a", { text: `${t("popup.original")} ↗`, href: meta.url });
    src.setAttr("target", "_blank");
    src.setAttr("rel", "noopener");
    scroller.focus({ preventScroll: true });
    void this.renderRelated(aside, path, token);

    // 他の言語の記事は、本文を訳文に置き換えて見せる。訳しているあいだ原文は出さない
    const translate = this.translateOnOpen || this.plugin.shouldAutoTranslate(path);
    this.translateOnOpen = false;
    if (!translate) await this.renderBody(bodyEl, path);

    // 要約しかない記事は、先にページから全文を取得する（訳すのは全文）
    const partial = meta.fulltext === "feed" && !meta.video && looksPartial((await this.plugin.store.readBody(path)).body);
    if ((meta.fulltext === "page" || partial) && meta.url) {
      notice.setText(t("popup.loadingFull"));
      const ok = await this.plugin.loadFullText(path);
      if (token !== this.renderToken) return;
      notice.setText(ok ? "" : t("popup.fullFailed"));
      if (ok && !translate) await this.renderBody(bodyEl, path);
    }

    if (translate) {
      const failed = notice.getText();
      notice.setText(t("popup.translating"));
      const ok = await this.toggleTranslation(false, token);
      if (token !== this.renderToken) return;
      notice.setText(failed);
      // 訳せなかったときは原文を出す（理由は通知で伝える）
      if (!ok) await this.renderBody(bodyEl, path);
    }
  }

  private renderTop(): void {
    const meta = this.plugin.store.get(this.path);
    const top = this.contentEl.querySelector<HTMLElement>(".feedian-article-top");
    if (!meta || !top) return;
    const { t } = this.plugin.i18n;
    top.empty();
    const info = top.createDiv("feedian-article-info");
    info.createSpan({ cls: "feedian-article-feed", text: meta.feedTitle });
    const { locale, dateStyle } = this.plugin.i18n;
    info.createSpan({ text: timeAgo(meta.published, locale, dateStyle), attr: { title: formatDateTime(meta.published, locale, dateStyle) } });
    // 正確な日時（24 時間制）
    info.createSpan({ cls: "feedian-datetime", text: formatDateTime(meta.published, locale, dateStyle) });
    if (meta.lang) info.createSpan({ cls: "feedian-lang", text: meta.lang.toUpperCase() });
    const actions = top.createDiv("feedian-article-actions");
    const btn = (icon: string, label: string, onClick: () => void, active = false) => {
      const b = actions.createEl("button", { cls: "feedian-action", attr: { "aria-label": label } });
      setIcon(b.createSpan(), icon);
      b.createSpan({ text: label });
      if (active) b.addClass("is-active");
      b.onclick = onClick;
      return b;
    };
    btn("languages", this.showTranslation ? t("popup.showOriginal") : t("popup.translate"), () => void this.toggleTranslation());
    // 訳す先の言語（ここで変えると設定も変わる。初期値は Obsidian の表示言語）
    const sel = actions.createEl("select", { cls: "dropdown feedian-target", attr: { "aria-label": t("popup.translateTo") } });
    for (const l of CONTENT_LANGS) sel.createEl("option", { value: l, text: `→ ${LANG_NAMES[l] ?? l}` });
    sel.value = this.plugin.translateTarget();
    sel.onchange = () => void this.changeTarget(sel.value);
    btn("bookmark", meta.saved ? t("popup.saved") : t("popup.save"), () => void this.plugin.toggleSaved(meta).then(() => this.renderTop()), meta.saved);
    // 評価（自分の並び順にだけ使う）。ラベルは画面を狭くしないよう、アイコンだけにする
    const rateBtn = (value: "good" | "bad") => {
      const b = btn(value === "good" ? "thumbs-up" : "thumbs-down", t(value === "good" ? "popup.good" : "popup.bad"), () => void this.plugin.rate(this.plugin.store.get(this.path), value).then(() => this.renderTop()), meta.rating === value);
      b.addClass("feedian-action-icon");
    };
    rateBtn("good");
    rateBtn("bad");
    btn("external-link", t("popup.original"), () => this.plugin.openOriginal(meta));
    const close = actions.createEl("button", { cls: "clickable-icon feedian-close", attr: { "aria-label": t("popup.close") } });
    setIcon(close, "x");
    close.onclick = () => this.close();
  }

  private async renderBody(el: HTMLElement, path: string): Promise<void> {
    const { body, translation } = await this.plugin.store.readBody(path);
    el.empty();
    const md = this.showTranslation && translation ? translation : body;
    await MarkdownRenderer.render(this.app, md || (this.plugin.store.get(path)?.summary ?? ""), el, path, this.component);
    const words = (md.match(/\S+/g) ?? []).length;
    const cjk = (md.match(/[぀-ヿ㐀-鿿가-힯]/g) ?? []).length;
    const minutes = Math.max(1, Math.round(words / 230 + cjk / 500));
    // 滞在時間を「読んだ」と数えるかどうかは、記事の長さに対する割合で決める
    // 動画は説明文が短く、文字数から見込むと少し見ただけで「読んだ」になる。動画は数分見たかで決める
    const isVideo = !!this.plugin.store.get(path)?.video;
    this.plugin.rank.expect(path, isVideo ? 300 : (words / 230 + cjk / 500) * 60);
    const info = this.contentEl.querySelector(".feedian-article-info");
    info?.querySelector(".feedian-minutes")?.remove();
    info?.createSpan({ cls: "feedian-minutes", text: this.plugin.i18n.t("popup.minutes", { n: minutes }) });
  }

  /** 訳す先の言語を変える。訳文を表示中なら、その言語で訳し直す */
  private async changeTarget(lang: string): Promise<void> {
    await this.plugin.setTranslateTarget(lang);
    const body = this.contentEl.querySelector<HTMLElement>(".feedian-article-body");
    if (this.showTranslation && body) {
      this.showTranslation = false;
      await this.toggleTranslation(false);
    } else {
      this.renderTop();
    }
  }

  /** 見出し：訳文を見ているあいだ（と訳す前）は訳題、原文に切り替えたら原題 */
  private renderTitle(): void {
    const meta = this.plugin.store.get(this.path);
    const h1 = this.contentEl.querySelector<HTMLElement>(".feedian-article-title");
    if (!meta || !h1) return;
    const shown = this.showOriginal ? meta.title : this.plugin.displayTitle(meta);
    h1.setText(shown);
    if (shown !== meta.title) h1.setAttr("title", meta.title);
    else h1.removeAttribute("title");
  }

  /**
   * 訳文と原文を切り替える。byUser は利用者が自分で翻訳を求めたか（関心の記録に使う）。
   * 訳文を表示できたかを返す。token は開き直したときに古い結果を描かないため。
   */
  private async toggleTranslation(byUser = true, token = this.renderToken): Promise<boolean> {
    const body = this.contentEl.querySelector<HTMLElement>(".feedian-article-body");
    if (!body) return false;
    if (this.showTranslation) {
      this.showTranslation = false;
      this.showOriginal = true;
    } else {
      if (byUser) this.plugin.rank.log(this.path, "translate");
      const ok = await this.plugin.ensureTranslation(this.path);
      if (!ok || token !== this.renderToken) return false;
      this.showTranslation = true;
      this.showOriginal = false;
    }
    this.renderTop();
    this.renderTitle();
    await this.renderBody(body, this.path);
    return this.showTranslation;
  }

  // ---- 関連 ----

  private async renderRelated(aside: HTMLElement, path: string, token: number): Promise<void> {
    const { t } = this.plugin.i18n;
    aside.empty();
    aside.createEl("h3", { text: t("popup.relatedNotes") });
    const loading = aside.createDiv({ cls: "feedian-muted", text: this.plugin.related.isReady ? "" : t("popup.indexing") });
    let result;
    try {
      result = await this.plugin.related.related(path);
    } catch (e) {
      console.error("Feedian: related", e);
      loading.setText("");
      return;
    }
    if (token !== this.renderToken) return;
    loading.remove();
    if (!result.notes.length) aside.createDiv({ cls: "feedian-muted", text: t("popup.noRelated") });
    for (const hit of result.notes) this.relatedItem(aside, hit, false);
    if (result.bridge) {
      aside.createEl("h3", { text: t("popup.bridge") });
      aside.createDiv({ cls: "feedian-muted", text: t("popup.bridgeHint") });
      this.relatedItem(aside, result.bridge, true);
    }
    if (result.articles.length) {
      aside.createEl("h3", { text: t("popup.similar") });
      for (const hit of result.articles) this.relatedItem(aside, hit, false);
    }
    aside.createDiv({ cls: "feedian-footnote", text: t("popup.footnote") });
  }

  private relatedItem(parent: HTMLElement, hit: RelatedHit, bridge: boolean): void {
    const file = this.app.vault.getFileByPath(hit.id);
    if (!file) return;
    const meta = hit.kind === "article" ? this.plugin.store.get(hit.id) : undefined;
    const b = parent.createEl("button", { cls: "feedian-related" + (bridge ? " is-bridge" : "") });
    const row = b.createDiv("feedian-related-title");
    setIcon(row.createSpan(), hit.kind === "article" ? "newspaper" : "file-text");
    row.createSpan({ text: meta ? this.plugin.displayTitle(meta) : file.basename });
    b.createDiv({ cls: "feedian-related-path", text: meta ? meta.feedTitle : (file.parent?.path ?? "") });
    b.createDiv({ cls: "feedian-related-why", text: formatWhy(hit.why, this.app, this.plugin.i18n, this.plugin.uiContentLang) });
    b.onclick = () => {
      if (hit.kind === "article" && meta) {
        void this.show(hit.id);
      } else {
        this.close();
        void this.app.workspace.getLeaf("tab").openFile(file);
      }
    };
  }

}
