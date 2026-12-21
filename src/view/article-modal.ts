// 記事のポップアップ：全文をこの中で読む。外側のクリックと Esc・O で閉じる。J・K で前後の記事、X で隠して次へ、方向キーと周りの三角のボタンで上下左右の記事へ移る。
// 右側に、Vault の関連ノート・意外なつながり・似ている記事を、理由つきで出す。

import { Component, MarkdownRenderer, Modal, setIcon } from "obsidian";
import type FeedianPlugin from "../main";
import type { GridDir, ReaderView } from "./reader-view";
import { formatDateTime, timeAgo } from "./time";
import type { RelatedHit } from "../related/engine";
import { formatWhy } from "./why";
import { addTargetOptions } from "./target-options";
import { AskPanel } from "./ask-panel";
import { attachTextMenu, selectContents } from "./text-menu";

export class ArticleModal extends Modal {
  onClosed: (() => void) | null = null;
  private component = new Component();
  private showTranslation = false;
  /** 利用者が原文に切り替えたか（見出しも原題にする） */
  private showOriginal = false;
  private renderToken = 0;
  /** 上下左右の三角のボタン（枠に置き、記事を替えても作り直さない） */
  private navButtons = new Map<GridDir, HTMLButtonElement>();
  /** 右側の「AI に聞く」の欄（記事を替えても作り直さず、やりとりだけ替える） */
  private ask: AskPanel;
  /** 開いたら「AI に聞く」の欄に移る（/ キーで開いたとき） */
  askOnOpen = false;

  constructor(
    private plugin: FeedianPlugin,
    private view: ReaderView,
    public path: string,
    private translateOnOpen = false,
  ) {
    super(plugin.app);
    this.modalEl.addClass("feedian-modal");
    // 右クリック：選んだ文字のコピーと翻訳、記事の翻訳（contentEl は記事を替えても作り直さないので、ここで一度だけ付ける）
    attachTextMenu(plugin, this.contentEl, { article: () => ({ translated: this.showTranslation, toggle: () => void this.toggleTranslation() }) });
    const s = this.scope;
    const close = () => {
      this.close();
      return false;
    };
    // 先に登録したものから調べられるので、リーダー全体の移動（⌘K・G に続くキー・Shift+J/K・Shift+A）を最初に置く。
    // 当たらなければ undefined を返し、下の記事のキー（O・T など）へ回す
    // 質問欄などに文字を打っているあいだは、1文字のキー（O で閉じる、J/K など）を記事の操作にしない。Esc と、修飾キーつきのホットキーはそのまま
    s.register(null, null, (evt) => {
      const el = evt.target as HTMLElement | null;
      const typing = !!el && (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || el.isContentEditable);
      if (typing) return evt.key === "Escape" || evt.metaKey || evt.ctrlKey || evt.altKey ? undefined : true;
      return this.view.popupKey(evt, () => this.close()) ? false : undefined;
    });
    s.register([], "o", close);
    s.register([], "j", () => (this.go(1), false));
    s.register([], "k", () => (this.go(-1), false));
    s.register([], "v", () => (this.plugin.openOriginal(this.plugin.store.get(this.path)), false));
    s.register([], "s", () => (void this.plugin.toggleSaved(this.plugin.store.get(this.path)).then(() => this.renderTop()), false));
    s.register([], "m", () => (void this.plugin.toggleRead(this.plugin.store.get(this.path)), false));
    const rate = (value: "good" | "bad") => () => (this.rateNow(value), false);
    s.register([], "+", rate("good"));
    s.register(["Shift"], "+", rate("good"));
    s.register([], "=", rate("good"));
    s.register([], "-", rate("bad"));
    s.register([], "t", () => (void this.toggleTranslation(), false));
    // Ctrl/Cmd+A：記事の題と本文だけを選ぶ（画面全体ではなく。そのまま Ctrl/Cmd+C でコピーできる）。入力欄ではふつうの全選択
    s.register(["Mod"], "a", (evt) => {
      const el = evt.target as HTMLElement | null;
      if (el && (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || el.isContentEditable)) return true;
      return !selectContents(this.contentEl, this.contentEl.querySelector(".feedian-article-title"), this.contentEl.querySelector(".feedian-article-body"));
    });
    // X：既読にして隠し、次の記事へ（次が無ければ閉じる）。? はキーの一覧
    s.register([], "x", () => (this.hideNow(), false));
    s.register([], "?", () => (this.view.showShortcuts(), false));
    s.register(["Shift"], "?", () => (this.view.showShortcuts(), false));
    // /：この記事について AI に聞く
    s.register([], "/", () => (this.ask.focus(), false));
    // 方向キー：↑↓は同じ列の前後の記事、←→は隣の列の記事へ。入力欄（訳す先の言語の選択など）では、ふつうの働きのまま
    const nav = (dir: GridDir) => (evt: KeyboardEvent) => {
      const el = evt.target as HTMLElement | null;
      if (el && /^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName)) return true;
      this.goDir(dir);
      return false;
    };
    s.register([], "ArrowUp", nav("up"));
    s.register([], "ArrowDown", nav("down"));
    s.register([], "ArrowLeft", nav("left"));
    s.register([], "ArrowRight", nav("right"));
    this.makeNavButtons();
    this.ask = new AskPanel(plugin, this.component);
  }

  /** 「AI に聞く」の欄に移る（/ キーとコマンド） */
  focusAsk(): void {
    this.ask.focus();
  }

  /** ポップアップの外側（上下左右の余白）に、移る方向の三角のボタンを置く。中に置くと本文に重なる */
  private makeNavButtons(): void {
    for (const dir of ["up", "down", "left", "right"] as const) {
      const b = this.containerEl.createEl("button", { cls: `feedian-nav feedian-nav-${dir}` });
      setIcon(b, "triangle");
      b.addEventListener("click", () => this.goDir(dir));
      this.navButtons.set(dir, b);
    }
  }

  /** ボタンを、移る先があるかと、移る先の記事の題に合わせる */
  private updateNavButtons(): void {
    const { t } = this.plugin.i18n;
    const label: Record<GridDir, string> = { up: t("popup.navUp"), down: t("popup.navDown"), left: t("popup.navLeft"), right: t("popup.navRight") };
    for (const [dir, b] of this.navButtons) {
      const next = this.view.peekGrid(this.path, dir);
      b.disabled = !next;
      b.toggleClass("is-disabled", !next);
      b.setAttr("aria-label", next ? `${label[dir]}: ${this.plugin.displayTitle(next)}` : label[dir]);
    }
  }

  /** 上下左右の記事に切り替える（方向キーと三角のボタン） */
  goDir(dir: GridDir): void {
    const next = this.view.stepGrid(this.path, dir);
    if (next) void this.show(next);
  }

  /** 評価する（もう一度押すと外す）。押したボタンは、塗りつぶして少し弾ませる */
  private justRated: "good" | "bad" | null = null;
  private rateNow(value: "good" | "bad"): void {
    void this.plugin.rate(this.plugin.store.get(this.path), value).then(() => {
      this.justRated = value;
      this.renderTop();
      this.justRated = null;
    });
  }

  /** 訳文と原文を切り替える（コマンドからも使う） */
  /** 開いている記事を既読にして隠し（Feedly の X）、次の記事を開く。次が無ければ閉じる */
  hideNow(): void {
    const a = this.plugin.store.get(this.path);
    if (!a) return;
    const next = this.view.step(this.path, 1);
    if (next) void this.show(next);
    else this.close();
    void this.plugin.hideArticle(a);
  }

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
    this.updateNavButtons();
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
    aside.appendChild(this.ask.el);
    this.ask.setArticle(path);
    if (this.askOnOpen) {
      this.askOnOpen = false;
      // 開いた直後は Obsidian がポップアップ自体にフォーカスを移すので、描き終えてから欄に移る
      this.containerEl.win.setTimeout(() => this.ask.focus(), 50);
    }
    const related = aside.createDiv("feedian-related-list");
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
    src.addEventListener("click", (e) => {
      e.preventDefault();
      this.plugin.openOriginal(this.plugin.store.get(path));
    });
    if (!aside.contains(activeDocument.activeElement)) scroller.focus({ preventScroll: true });
    void this.renderRelated(related, path, token);

    // 他の言語の記事は、本文を訳文に置き換えて見せる。訳しているあいだ原文は出さない
    const translate = this.translateOnOpen || this.plugin.shouldAutoTranslate(path);
    this.translateOnOpen = false;
    if (!translate) await this.renderBody(bodyEl, path);

    // 要約しかない記事は、先にページから全文を取得する（訳すのは全文）
    const stored = (await this.plugin.store.readBody(path)).body;
    if (this.plugin.needsFullText(meta, stored)) {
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
    info.createSpan({ cls: "feedian-article-feed", text: this.plugin.feedNameOf(meta) });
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
      b.setAttr("aria-pressed", String(active));
      b.onclick = onClick;
      return b;
    };
    btn("languages", this.showTranslation ? t("popup.showOriginal") : t("popup.translate"), () => void this.toggleTranslation());
    // 訳す先の言語（ここで変えると設定も変わる。初期値は Obsidian の表示言語）
    const sel = actions.createEl("select", { cls: "dropdown feedian-target", attr: { "aria-label": t("popup.translateTo") } });
    addTargetOptions(sel, this.plugin, "→ ");
    sel.value = this.plugin.translateTarget();
    sel.onchange = () => void this.changeTarget(sel.value);
    btn("bookmark", meta.saved ? t("popup.saved") : t("popup.save"), () => void this.plugin.toggleSaved(meta).then(() => this.renderTop()), meta.saved);
    // 評価（自分の並び順にだけ使う）。ラベルは画面を狭くしないよう、アイコンだけにする
    const rateBtn = (value: "good" | "bad") => {
      const on = meta.rating === value;
      const b = btn(value === "good" ? "thumbs-up" : "thumbs-down", t(value === "good" ? "popup.good" : "popup.bad"), () => this.rateNow(value), on);
      b.addClass("feedian-action-icon", `feedian-rate-${value}`);
      // 押したことが分かるように、説明も「Good にした（もう一度押すと外す）」に替える
      if (on) b.setAttr("aria-label", t(value === "good" ? "popup.goodOn" : "popup.badOn"));
      if (on && this.justRated === value) b.addClass("is-just-rated");
    };
    rateBtn("good");
    rateBtn("bad");
    btn("external-link", t("popup.original"), () => this.plugin.openOriginal(meta));
    // 元のページをそのまま埋め込んだノートを、記事のノートの隣に作る
    btn("file-symlink", t("popup.originalNote"), () => void this.plugin.makeOriginalNote(meta)).addClass("feedian-action-icon");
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
    const title = meta ? this.plugin.displayTitle(meta) : file.basename;
    // 2行に収まらないときのために、全文は指したときに出す
    row.createSpan({ text: title, attr: { title } });
    b.createDiv({ cls: "feedian-related-path", text: meta ? this.plugin.feedNameOf(meta) : (file.parent?.path ?? "") });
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
