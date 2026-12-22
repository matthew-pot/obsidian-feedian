// 1列モード：記事を1列に並べて全文で読む（Reddit のように）。下に近づくと次の記事を足していくので、
// 記事から記事へ途切れずに読み進められる（AutoPagerize のように）。↑↓ はスクロール、J/K で前後の記事の頭へ移る。
// 読んでいる記事（画面の上のほうにある記事）を「開いた」として、既読と閲覧時間を記録する。
import { Component, MarkdownRenderer, setIcon } from "obsidian";
import type FeedianPlugin from "../main";
import type { ArticleMeta } from "../types";
import { formatDateTime, timeAgo } from "./time";
import { mergeStream } from "./stream-list";
import type { StreamAside } from "./stream-aside";
import { attachTextMenu, selectContents } from "./text-menu";

/** 一度に足す記事の数 */
const BATCH = 4;
/** 画面の上端からこの距離までに頭が来た記事を「読んでいる記事」とする */
const READ_LINE = 96;

interface Item {
  meta: ArticleMeta;
  el: HTMLElement;
  /** 読むのにかかる見込みの秒数（本文を描いたあとに分かる） */
  expected: number;
  translated: boolean;
  /** 自動で訳そうとしたか（原文に戻したあと、また勝手に訳さないため） */
  autoTried: boolean;
  /** この記事の前の切れ目の「何件目か」（最初の記事には無い） */
  sep?: HTMLElement;
}

export interface StreamOptions {
  /** 記事のポップアップで開く（翻訳・関連ノートを見るため） */
  open: (path: string, translate: boolean) => void;
  /** 終わりまで読んだとき、新しい記事も含めて並べ直す */
  reload: () => void;
  /** 右の欄（読んでいる記事についての「AI に聞く」と関連ノート） */
  aside: StreamAside;
}

export class ArticleStream {
  /** 外枠（スクロールしない。左右の三角のボタンを置く） */
  readonly el: HTMLElement;
  /** 記事が並び、スクロールする部分 */
  private scroller: HTMLElement;
  private inner: HTMLElement;
  private sentinel: HTMLElement;
  private items: Item[] = [];
  private shown = 0;
  private current = -1;
  private component = new Component();
  private observer: IntersectionObserver | null = null;
  private frame = 0;
  private scrollTop = 0;

  constructor(
    private plugin: FeedianPlugin,
    /** 並べる記事。同じ並びのあいだは作り直さない（描き直しても、読んでいる位置を保つ） */
    readonly key: string,
    private list: ArticleMeta[],
    private opts: StreamOptions,
  ) {
    this.el = createDiv({ cls: "feedian-stream" });
    this.scroller = this.el.createDiv({ cls: "feedian-stream-scroll", attr: { tabindex: "0" } });
    this.inner = this.scroller.createDiv("feedian-stream-inner");
    // 右クリック：選んだ文字のコピーと翻訳、右クリックした記事の翻訳
    attachTextMenu(this.plugin, this.inner, {
      article: (target) => {
        const item = this.items.find((it) => it.el.contains(target));
        return item ? { translated: item.translated, toggle: () => void this.translate(item, true) } : null;
      },
    });
    this.sentinel = this.scroller.createDiv("feedian-stream-more");
    this.el.appendChild(this.opts.aside.el);
    this.component.load();
    this.scroller.addEventListener("scroll", () => {
      this.scrollTop = this.scroller.scrollTop;
      if (this.frame) return;
      this.frame = this.el.win.requestAnimationFrame(() => {
        this.frame = 0;
        this.track();
      });
    });
  }

  /** 画面に置いたあとに呼ぶ（描き直しで付け直したときも）。前の位置まで戻す */
  attach(): void {
    if (!this.observer) {
      const win = this.el.win;
      const IO = (win as Window & { IntersectionObserver?: typeof IntersectionObserver }).IntersectionObserver ?? IntersectionObserver;
      this.observer = new IO((entries) => entries.some((e) => e.isIntersecting) && this.more(), { root: this.scroller, rootMargin: "0px 0px 1600px 0px" });
      this.observer.observe(this.sentinel);
    }
    if (!this.shown) this.more();
    this.scroller.scrollTop = this.scrollTop;
    this.syncAside();
  }

  /** 右の欄を、読んでいる記事に合わせる（幅が変わって欄が出たときにも呼ぶ） */
  syncAside(): void {
    this.opts.aside.show(this.currentArticle());
  }

  /** 左右の余白の三角のボタン（隣の列か「全フィード」へ移る）。無い側は null */
  setArrows(prev: { label: string; go: () => void } | null, next: { label: string; go: () => void } | null): void {
    this.el.querySelectorAll(":scope > .feedian-side-arrow").forEach((b) => b.remove());
    const side = (spec: { label: string; go: () => void } | null, d: 1 | -1) => {
      if (!spec) return;
      const b = this.el.createEl("button", { cls: `feedian-side-arrow ${d < 0 ? "is-prev" : "is-next"}`, attr: { "aria-label": spec.label } });
      b.tabIndex = -1;
      setIcon(b, d < 0 ? "chevron-left" : "chevron-right");
      b.addEventListener("click", spec.go);
    };
    side(prev, -1);
    side(next, 1);
  }

  destroy(): void {
    this.plugin.rank.closing();
    this.observer?.disconnect();
    this.observer = null;
    if (this.frame) this.el.win.cancelAnimationFrame(this.frame);
    this.component.unload();
    this.el.remove();
  }

  /** 並べる記事（まだ画面に出していない分も） */
  articles(): ArticleMeta[] {
    return this.list;
  }

  /** 並べる記事の数 */
  get size(): number {
    return this.list.length;
  }

  /**
   * 並べる記事が変わったとき（更新で新しい記事が届いた、など）。読んでいる位置が動かないよう、
   * もう並べた記事はそのまま残し、まだ並べていない分だけを新しい一覧にする（新しい記事は後ろに続く）
   */
  update(list: ArticleMeta[]): void {
    const next = mergeStream(this.list, this.shown, list);
    if (!next) return;
    this.list = next;
    const { t } = this.plugin.i18n;
    this.items.forEach((item, n) => item.sep?.setText(t("stream.position", { n: n + 1, total: this.list.length })));
    const end = this.inner.querySelector(":scope > .feedian-stream-end");
    end?.remove();
    // 終わりまで並べてあったなら、届いた記事をすぐ足す（終わりの印の近くにいても続けて読める）
    if (this.shown < this.list.length) {
      if (end) this.more();
    } else this.renderEnd();
  }

  /** 読んでいる記事 */
  currentArticle(): ArticleMeta | undefined {
    const item = this.items[this.current];
    return item ? (this.plugin.store.get(item.meta.path) ?? item.meta) : undefined;
  }

  focus(): void {
    this.scroller.focus({ preventScroll: true });
  }

  /** キーを受け取れる状態か（1列の部分にフォーカスがある） */
  hasFocus(): boolean {
    return this.el.contains(this.el.doc.activeElement);
  }

  /** 次・前の記事の頭へ移る。前へ戻るとき、読んでいる記事の途中にいれば、まずその記事の頭へ */
  step(d: 1 | -1): void {
    let to = Math.max(this.current, 0) + d;
    const cur = this.items[this.current];
    if (d < 0 && cur && this.offsetOf(cur.el) < this.scroller.scrollTop - 8) to = this.current;
    if (to >= this.items.length && this.shown < this.list.length) this.more();
    const item = this.items[to];
    if (!item) return;
    this.scroller.scrollTo({ top: this.offsetOf(item.el), behavior: "smooth" });
  }

  /** 最初・最後（いま並べてある中で）の記事へ */
  edge(last: boolean): void {
    const item = last ? this.items[this.items.length - 1] : this.items[0];
    if (item) this.scroller.scrollTo({ top: this.offsetOf(item.el), behavior: "smooth" });
  }

  /** 評価・保存などが変わったかもしれないので、ボタンを描き直す */
  refreshActions(): void {
    for (const item of this.items) this.renderActions(item);
  }

  /** 読んでいる記事の題と本文を選ぶ（Ctrl/Cmd+A）。選べたら true */
  selectCurrent(): boolean {
    const item = this.items[this.current];
    if (!item) return false;
    return selectContents(item.el, item.el.querySelector(".feedian-stream-title"), item.el.querySelector(".feedian-article-body"));
  }

  /** 読んでいる記事の訳文と原文を切り替える（T キー） */
  translateCurrent(): void {
    const item = this.items[this.current];
    if (item) void this.translate(item, true);
  }

  private offsetOf(el: HTMLElement): number {
    return el.offsetTop - 8;
  }

  /** 続きの記事を足す。最後まで並べたら、終わりの印を出す */
  private more(): void {
    if (this.shown >= this.list.length) return;
    const next = this.list.slice(this.shown, this.shown + BATCH);
    this.shown += next.length;
    for (const meta of next) this.add(meta);
    if (this.shown >= this.list.length) this.renderEnd();
    if (this.current < 0) this.track();
  }

  private renderEnd(): void {
    const { t } = this.plugin.i18n;
    const end = this.inner.createDiv("feedian-stream-end");
    end.createDiv({ text: this.list.length ? t("stream.end", { count: this.list.length }) : t("stream.empty") });
    const again = end.createEl("button", { text: t("stream.reload") });
    again.onclick = () => this.opts.reload();
  }

  private add(meta: ArticleMeta): void {
    const { t } = this.plugin.i18n;
    const n = this.items.length;
    let sepText: HTMLElement | undefined;
    // 記事の切れ目：AutoPagerize のページの区切りのように、何件目かとフィードの名前を出す
    if (n > 0) {
      const sep = this.inner.createDiv("feedian-stream-sep");
      sepText = sep.createSpan({ text: t("stream.position", { n: n + 1, total: this.list.length }) });
    }
    const el = this.inner.createEl("article", { cls: "feedian-stream-item" });
    const item: Item = { meta, el, expected: 60, translated: false, autoTried: false, sep: sepText };
    this.items.push(item);

    const head = el.createDiv("feedian-stream-head");
    const info = head.createDiv("feedian-article-info");
    info.createSpan({ cls: "feedian-article-feed", text: this.plugin.feedNameOf(meta) });
    const { locale, dateStyle } = this.plugin.i18n;
    info.createSpan({ text: timeAgo(meta.published, locale, dateStyle), attr: { title: formatDateTime(meta.published, locale, dateStyle) } });
    if (meta.lang) info.createSpan({ cls: "feedian-lang", text: meta.lang.toUpperCase() });
    head.createDiv("feedian-stream-actions");
    this.renderActions(item);

    // サイトのロゴは記事の画像ではないので、大きくは出さない
    if (meta.thumbnail && !meta.video && meta.thumbPage !== "logo") {
      const hero = el.createDiv("feedian-article-hero");
      const img = hero.createEl("img", { attr: { src: meta.thumbnail, alt: "", referrerpolicy: "no-referrer", loading: "lazy" } });
      img.onerror = () => hero.remove();
    }
    const title = el.createEl("h2", { cls: "feedian-article-title feedian-stream-title", text: this.plugin.displayTitle(meta) });
    if (title.getText() !== meta.title) title.setAttr("title", meta.title);
    const notice = el.createDiv("feedian-article-notice");
    const body = el.createDiv("feedian-article-body markdown-rendered");
    void this.fill(item, body, notice);
  }

  /** 本文を描く。要約しかない記事は、先にページから全文を取る（ポップアップと同じ） */
  private async fill(item: Item, body: HTMLElement, notice: HTMLElement): Promise<void> {
    const { t } = this.plugin.i18n;
    const path = item.meta.path;
    await this.renderBody(item, body);
    const meta = this.plugin.store.get(path);
    if (!meta) return;
    const stored = (await this.plugin.store.readBody(path)).body;
    if (this.plugin.needsFullText(meta, stored)) {
      notice.setText(t("popup.loadingFull"));
      const ok = await this.plugin.loadFullText(path);
      if (!this.el.isConnected && !this.observer) return;
      notice.setText(ok ? "" : t("popup.fullFailed"));
      if (ok) await this.renderBody(item, body);
    }
  }

  private async renderBody(item: Item, el: HTMLElement): Promise<void> {
    const path = item.meta.path;
    const { body, translation } = await this.plugin.store.readBody(path);
    const md = item.translated && translation ? translation : body;
    el.empty();
    await MarkdownRenderer.render(this.plugin.app, md || (this.plugin.store.get(path)?.summary ?? ""), el, path, this.component);
    const words = (md.match(/\S+/g) ?? []).length;
    const cjk = (md.match(/[぀-ヿ㐀-鿿가-힯]/g) ?? []).length;
    // 動画は説明文が短いので、数分見たかで決める（ポップアップと同じ）
    item.expected = item.meta.video ? 300 : Math.max(10, (words / 230 + cjk / 500) * 60);
    if (this.items[this.current] === item) this.plugin.rank.expect(path, item.expected);
  }

  /** 訳文と原文を切り替える */
  private async translate(item: Item, byUser: boolean): Promise<void> {
    const body = item.el.querySelector<HTMLElement>(".feedian-article-body");
    const notice = item.el.querySelector<HTMLElement>(".feedian-article-notice");
    if (!body) return;
    if (item.translated) item.translated = false;
    else {
      if (byUser) this.plugin.rank.log(item.meta.path, "translate");
      notice?.setText(this.plugin.i18n.t("popup.translating"));
      const ok = await this.plugin.ensureTranslation(item.meta.path);
      notice?.setText("");
      if (!ok) return;
      item.translated = true;
    }
    this.renderActions(item);
    await this.renderBody(item, body);
  }

  private renderActions(item: Item): void {
    const box = item.el.querySelector<HTMLElement>(".feedian-stream-actions");
    const meta = this.plugin.store.get(item.meta.path);
    if (!box || !meta) return;
    const { t } = this.plugin.i18n;
    box.empty();
    const btn = (icon: string, label: string, onClick: () => void, active = false) => {
      const b = box.createEl("button", { cls: "clickable-icon feedian-stream-action", attr: { "aria-label": label, "aria-pressed": String(active) } });
      setIcon(b, icon);
      if (active) b.addClass("is-active");
      b.onclick = onClick;
    };
    btn("languages", item.translated ? t("popup.showOriginal") : t("popup.translate"), () => void this.translate(item, true), item.translated);
    btn("bookmark", meta.saved ? t("popup.saved") : t("popup.save"), () => void this.plugin.toggleSaved(meta).then(() => this.renderActions(item)), meta.saved);
    btn("thumbs-up", t(meta.rating === "good" ? "popup.goodOn" : "popup.good"), () => void this.plugin.rate(meta, "good").then(() => this.renderActions(item)), meta.rating === "good");
    btn("thumbs-down", t(meta.rating === "bad" ? "popup.badOn" : "popup.bad"), () => void this.plugin.rate(meta, "bad").then(() => this.renderActions(item)), meta.rating === "bad");
    btn("maximize-2", t("stream.openPopup"), () => this.opts.open(meta.path, false));
    btn("external-link", t("popup.original"), () => this.plugin.openOriginal(meta));
  }

  /** 画面の上のほうに頭がある記事を、読んでいる記事にする（既読にし、閲覧時間を測り始める） */
  private track(): void {
    if (!this.items.length) return;
    const line = this.scroller.scrollTop + READ_LINE;
    let k = 0;
    for (let i = 0; i < this.items.length; i++) {
      if (this.items[i]!.el.offsetTop <= line) k = i;
      else break;
    }
    // いちばん下まで送ったら、最後の記事
    const sc = this.scroller;
    if (sc.scrollTop + sc.clientHeight >= sc.scrollHeight - 4 && this.shown >= this.list.length) k = this.items.length - 1;
    if (k === this.current) return;
    this.items[this.current]?.el.removeClass("is-current");
    this.current = k;
    const item = this.items[k]!;
    item.el.addClass("is-current");
    const path = item.meta.path;
    this.plugin.rank.opening(path, k, true);
    this.plugin.rank.expect(path, item.expected);
    this.syncAside();
    const meta = this.plugin.store.get(path);
    if (meta && !meta.read) void this.plugin.store.setFlag(path, "read", true);
    // 他の言語の記事は、読む位置に来たところで訳す（並べただけの記事まで訳さない）
    if (!item.autoTried && !item.translated && this.plugin.shouldAutoTranslate(path)) {
      item.autoTried = true;
      void this.translate(item, false);
    }
  }
}
