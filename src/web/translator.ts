// Web ビューア（コアプラグイン）で開いたページを、Feedian の翻訳の設定で訳す。デスクトップ版だけ。
//
// - Feedian から開いた元の記事は、他の言語なら自動で訳す（設定でオフにできる）。ほかのページは、ボタンを押したときだけ訳す。
// - いま見えている所の近くだけを訳し、スクロールに合わせて続きを訳す（長いページでも待たせず、費用を抑える）。
// - Web ビューアは公開された API ではないので、形が変わっていたら何もしない。

import { ItemView, Notice, Platform, setIcon, type WorkspaceLeaf } from "obsidian";
import type FeedianPlugin from "../main";
import { openUrl } from "../browser";
import { detectLanguage } from "../langdetect";
import { isGoogleNewsLink } from "../feeds/site";
import { sameLanguage } from "../languages";
import { autoTranslationReady, translateTexts } from "../translate";
import { selectedText, SelectionTranslation } from "../view/text-menu";
import { translateAligned } from "./align";
import { BLOCKED_AFTER, BLOCKED_AFTER_MS, CHALLENGE_PROBE, mayBeChallenge, siteOf } from "./blocked";
import { withMenuEntries, type ElectronHost, type MenuEntry } from "./menu";
import { applyPage, collectPage, pageCall, restorePage, type PageItem } from "./page";

export const WEB_VIEW = "webviewer";

interface WebviewEl extends HTMLElement {
  executeJavaScript: (code: string) => Promise<unknown>;
  getURL?: () => string;
}
type WebView = ItemView & {
  webview?: WebviewEl;
  url?: string;
  /** Web ビューアの閲覧ビュー（Obsidian の中に描く） */
  readerView?: HTMLElement;
  /** 右クリックのメニューを出す、Obsidian の処理 */
  displayContextMenu?: (e: Event) => void;
  onReaderModeContextMenu?: (e: Event) => void;
};
/** webview の context-menu イベントに入っている値 */
interface MenuParams {
  selectionText?: string;
  isEditable?: boolean;
}

interface Tab {
  button: HTMLElement;
  /** 外部ブラウザで開くボタン */
  external: HTMLElement;
  webview: WebviewEl | null;
  reader: HTMLElement | null;
  /** 訳しているか（訳文を見せているか） */
  on: boolean;
  /** 読み込めたら自動で訳す（Feedian から開いた元の記事） */
  auto: boolean;
  /** 自動で訳せるかを確かめ始めるたびに変わる番号。古い確かめを止めるのに使う */
  tries: number;
  /** 訳し始めるたびに変わる番号。古い処理を止めるのに使う */
  run: number;
  /** 原文に戻したときの訳文（もう一度押すと、訳し直さずに出す） */
  kept: PageItem[];
  page: string;
  /** Feedian から開いた元の記事の URL。記事が表示されたら空にする */
  article: string;
  /** 認証の画面が続いた回数と、それを知らせたお知らせ */
  refused: number;
  notice: Notice | null;
}

/** 自動で訳すのは、これより長いページだけ（読み込み中や確認の画面を訳さない） */
const MIN_AUTO_CHARS = 300;
/** 元の記事のタブができるのを待つ時間 */
const EXPECT_MS = 5000;
/** 本文があとから出るページを、待って確かめ直す回数と間隔 */
const AUTO_TRIES = 10;
const AUTO_WAIT_MS = 1500;
const ANSWER_MS = 5000;
const BATCH_CHARS = 3000;
const BATCH_ITEMS = 40;
const CACHE_LIMIT = 4000;

const wait = (ms: number) => new Promise<void>((r) => window.setTimeout(r, ms));
const stripHash = (u: string) => u.replace(/#.*$/, "");

/** 訳す文章を、いちどに頼む量に分ける */
export function batches(items: PageItem[]): PageItem[][] {
  const out: PageItem[][] = [];
  let size = 0;
  for (const it of items) {
    const last = out[out.length - 1];
    if (!last || last.length >= BATCH_ITEMS || size + it.text.length > BATCH_CHARS) {
      out.push([it]);
      size = it.text.length;
    } else {
      last.push(it);
      size += it.text.length;
    }
  }
  return out;
}

export class WebTranslator {
  private tabs = new Map<WebView, Tab>();
  /** Obsidian に任せて開いた元の記事（どのタブに出るかは、出てから分かる） */
  private expected: { url: string; until: number; known: Set<unknown> } | null = null;
  /** この起動のあいだの訳文（同じページを開き直したときに使う） */
  private cache = new Map<string, string>();

  constructor(private plugin: FeedianPlugin) {}

  start(): void {
    if (!Platform.isDesktopApp) return;
    const { workspace } = this.plugin.app;
    const scan = () => this.scan();
    this.plugin.registerEvent(workspace.on("layout-change", scan));
    this.plugin.registerEvent(workspace.on("active-leaf-change", scan));
    workspace.onLayoutReady(scan);
    this.plugin.register(() => this.stop());
  }

  private stop(): void {
    for (const [view, tab] of this.tabs) {
      tab.run++;
      if (tab.on) void this.call(view, restorePage).catch(() => undefined);
      tab.button.remove();
      tab.external.remove();
      tab.notice?.hide();
    }
    this.tabs.clear();
  }

  /** これから開く元の記事を見守る（自動で訳す・認証の画面の繰り返しに気づく） */
  expect(url: string): void {
    const known = new Set<unknown>(this.plugin.app.workspace.getLeavesOfType(WEB_VIEW).map((l) => l.view));
    this.expected = { url, until: Date.now() + EXPECT_MS, known };
  }

  /** 元の記事を開いたタブ */
  opened(leaf: WorkspaceLeaf): void {
    this.scan();
    const view = leaf.view as WebView;
    const tab = this.tabs.get(view);
    if (!tab) return;
    const url = this.expected?.url ?? this.url(view);
    this.expected = null;
    this.follow(view, tab, url);
  }

  private follow(view: WebView, tab: Tab, url: string): void {
    tab.article = url;
    tab.refused = 0;
    tab.auto = this.plugin.settings.translation.autoOriginal;
    void this.tryAuto(view, tab);
  }

  /** 認証の画面が繰り返されていないか見る（Feedian から開いた元の記事だけ。記事が表示されたら見るのをやめる） */
  private async watch(view: WebView, tab: Tab, status: number | undefined): Promise<void> {
    const url = this.url(view);
    if (!tab.article || !/^https?:/i.test(url) || isGoogleNewsLink(url)) return;
    if (!mayBeChallenge(status)) {
      tab.article = "";
      tab.notice?.hide();
      tab.notice = null;
      return;
    }
    const article = tab.article;
    // 画面の中身ができるのを少し待つ
    await wait(800);
    const stuck = async () =>
      (await view.webview?.executeJavaScript(CHALLENGE_PROBE).catch(() => false)) === true && tab.article === article && this.tabs.get(view) === tab;
    if (!(await stuck())) return;
    if (++tab.refused < BLOCKED_AFTER) {
      // 読み直されずに、認証の画面のまま止まることもある
      await wait(BLOCKED_AFTER_MS);
      if (!(await stuck())) return;
    }
    if (tab.notice) return;
    // Google ニュースの転送で来たときは、記事の URL ではなく、着いた先を開く
    const target = isGoogleNewsLink(article) ? url : article;
    const sites = [...new Set([siteOf(target), siteOf(url)])].filter(Boolean);
    tab.notice = this.plugin.offerExternal(target, sites, () => view.leaf.detach());
  }

  /** 開いている Web ビューアにボタンを付け、読み込みを見守る */
  private scan(): void {
    const leaves = this.plugin.app.workspace.getLeavesOfType(WEB_VIEW);
    const open = new Set(leaves.map((l) => l.view as WebView));
    for (const [view, tab] of this.tabs)
      if (!open.has(view)) {
        tab.run++;
        tab.notice?.hide();
        this.tabs.delete(view);
      }
    for (const view of open) {
      let tab = this.tabs.get(view);
      if (!tab) {
        // タブが裏にあるあいだは、まだ中身が無いことがある
        if (!(view instanceof ItemView)) continue;
        // addAction は左に足していくので、「…」の隣に置くものを先に足す
        const external = view.addAction("external-link", this.plugin.i18n.t("web.blockedOpen"), () => this.openExternal(view));
        external.addClass("feedian-web-external");
        const button = view.addAction("languages", this.plugin.i18n.t("web.translate"), () => void this.toggle(view));
        button.addClass("feedian-web-translate");
        tab = { button, external, webview: null, reader: null, on: false, auto: false, tries: 0, run: 0, kept: [], page: "", article: "", refused: 0, notice: null };
        this.tabs.set(view, tab);
      }
      const t = tab;
      const wv = view.webview;
      if (wv && wv !== t.webview && typeof wv.executeJavaScript === "function") {
        t.webview = wv;
        // Obsidian の処理より先に受け取り、項目を足してから任せる
        wv.addEventListener("context-menu", (e) => this.pageMenu(view, t, e), true);
        wv.addEventListener("did-navigate", (e) => {
          this.reset(view, t);
          void this.watch(view, t, (e as Event & { httpResponseCode?: number }).httpResponseCode);
        });
        wv.addEventListener("did-navigate-in-page", () => {
          if (stripHash(this.url(view)) !== t.page) this.reset(view, t);
        });
        for (const ev of ["dom-ready", "did-finish-load", "did-stop-loading"]) wv.addEventListener(ev, () => void this.tryAuto(view, t));
      }
      const reader = view.readerView;
      if (reader && reader !== t.reader) {
        t.reader = reader;
        reader.addEventListener("contextmenu", (e) => this.readerMenu(view, t, e), true);
      }
      this.claim(view, t);
    }
  }

  /** 元の記事を開いた直後にできたタブなら見守る（できた時点では URL がまだ無く、転送で変わることもあるので、URL では見分けない） */
  private claim(view: WebView, tab: Tab): void {
    const ex = this.expected;
    if (!ex) return;
    if (Date.now() > ex.until) this.expected = null;
    else if (!ex.known.has(view)) {
      this.expected = null;
      this.follow(view, tab, ex.url);
    }
  }

  /** ページの右クリック：選んだ部分の翻訳と、ページの翻訳を足す */
  private pageMenu(view: WebView, tab: Tab, e: Event): void {
    // プラグインを止めた後は、Obsidian に任せる
    if (this.tabs.get(view) !== tab || typeof view.displayContextMenu !== "function") return;
    const { t } = this.plugin.i18n;
    const params = (e as Event & { params?: MenuParams }).params;
    const entries: MenuEntry[] = [];
    const text = params?.selectionText?.trim();
    // 入力欄の中身は翻訳サービスに送らない
    if (text && !params?.isEditable) entries.push({ label: t("menu.translateSelection"), click: () => void this.translateSelection(view, text) });
    entries.push({ label: t(tab.on ? "web.original" : "web.translate"), click: () => void this.toggle(view) });
    e.stopImmediatePropagation();
    withMenuEntries((window as { electron?: ElectronHost }).electron, entries, () => view.displayContextMenu?.(e));
  }

  /** 閲覧ビューの右クリック：選んだ部分の翻訳を足す（ページの翻訳は、閲覧ビューには効かない） */
  private readerMenu(view: WebView, tab: Tab, e: Event): void {
    if (this.tabs.get(view) !== tab || !tab.reader || typeof view.onReaderModeContextMenu !== "function") return;
    const text = selectedText(tab.reader);
    if (!text) return;
    e.stopImmediatePropagation();
    const entry = { label: this.plugin.i18n.t("menu.translateSelection"), click: () => new SelectionTranslation(this.plugin, text).open() };
    withMenuEntries((window as { electron?: ElectronHost }).electron, [entry], () => view.onReaderModeContextMenu?.(e));
  }

  /** メニューに渡される文字は改行が落ちることがあるので、ページから読み直す（枠の中の文字は読めないので、渡されたものを使う） */
  private async translateSelection(view: WebView, given: string): Promise<void> {
    const read = await view.webview?.executeJavaScript("String(window.getSelection())").catch(() => "");
    new SelectionTranslation(this.plugin, (typeof read === "string" && read.trim()) || given).open();
  }

  /** いま表示しているページを、外部ブラウザで開く（タブはそのまま残す） */
  private openExternal(view: WebView): void {
    const url = this.url(view);
    if (/^https?:/i.test(url)) openUrl(this.plugin.app, url, "external");
  }

  private url(view: WebView): string {
    try {
      return view.webview?.getURL?.() || view.url || "";
    } catch {
      // 読み込む前は getURL が使えない
      return view.url ?? "";
    }
  }

  /** 別のページに移った */
  private reset(view: WebView, tab: Tab): void {
    tab.run++;
    tab.on = false;
    tab.kept = [];
    tab.page = stripHash(this.url(view));
    this.paint(tab, false);
  }

  private paint(tab: Tab, busy: boolean): void {
    const { t } = this.plugin.i18n;
    tab.button.toggleClass("is-active", tab.on);
    tab.button.setAttr("aria-pressed", String(tab.on));
    tab.button.setAttr("aria-busy", String(busy));
    tab.button.setAttr("aria-label", tab.on ? t(busy ? "web.translating" : "web.original") : t("web.translate"));
    setIcon(tab.button, busy ? "loader" : "languages");
  }

  private async call<T>(view: WebView, fn: (...a: never[]) => T, ...args: unknown[]): Promise<T | null> {
    const raw = await view.webview?.executeJavaScript(pageCall(fn, ...args));
    return typeof raw === "string" ? (JSON.parse(raw) as T | null) : null;
  }

  /** まだ訳していない近くの文章（ページから来る値なので、形を確かめる） */
  private async collect(view: WebView): Promise<PageItem[]> {
    const list: unknown = await this.call(view, collectPage);
    if (!Array.isArray(list)) return [];
    return (list as unknown[]).filter((x): x is PageItem => {
      const it = x as Partial<PageItem> | null;
      return typeof it?.id === "number" && typeof it.text === "string";
    });
  }

  private async tryAuto(view: WebView, tab: Tab): Promise<void> {
    const tr = this.plugin.settings.translation;
    if (!tab.auto || tab.on || !tr.autoOriginal || !autoTranslationReady(tr)) return;
    const mine = ++tab.tries;
    for (let i = 0; i < AUTO_TRIES; i++) {
      if (i) {
        await wait(AUTO_WAIT_MS);
        // 別のウィンドウに開いたときは、途中で webview が作り直されるので、新しいほうを見守り直す
        this.scan();
      }
      if (tab.tries !== mine || !tab.auto || tab.on || this.tabs.get(view) !== tab) return;
      const run = tab.run;
      const lang = await this.pageLanguage(view);
      if (tab.tries !== mine || !tab.auto || tab.on) return;
      // 本文がまだ出ていない（あとから読み込むページ、Cookie の確認だけの画面など）か、別のページに移った
      if (!lang || run !== tab.run) continue;
      tab.auto = false;
      if (sameLanguage(lang, this.plugin.translateTarget())) return;
      // 初めてのときだけ確認する。確認しているあいだに、別のページに移ったり、ボタンで訳し始めたりしていたら何もしない
      if ((await this.plugin.confirmWebTranslate()) && run === tab.run && !tab.on) await this.show(view, tab);
      return;
    }
  }

  /** 表示しているページの言語。まだ読み込めていないか、本文が短くて分からなければ空文字 */
  private async pageLanguage(view: WebView): Promise<string> {
    // Google ニュースの転送の画面は訳さず、転送先を待つ
    if (isGoogleNewsLink(this.url(view))) return "";
    try {
      // 作り直された webview からは返事が来ないので、待ち続けない
      const text = await Promise.race([view.webview?.executeJavaScript(`document.body ? document.body.innerText.slice(0, 6000) : ""`), wait(ANSWER_MS)]);
      return typeof text === "string" && text.length >= MIN_AUTO_CHARS ? detectLanguage(text) : "";
    } catch {
      return "";
    }
  }

  /** 訳す・原文に戻す（ボタンとコマンド） */
  async toggle(view: ItemView): Promise<void> {
    this.scan();
    const tab = this.tabs.get(view);
    if (!tab) return;
    tab.auto = false;
    if (tab.on) {
      tab.run++;
      tab.on = false;
      this.paint(tab, false);
      tab.kept = (await this.call(view, restorePage).catch(() => null)) ?? [];
      return;
    }
    const problem = this.plugin.translateProblem();
    if (problem) {
      new Notice(problem);
      return;
    }
    await this.show(view, tab);
  }

  private async show(view: WebView, tab: Tab): Promise<void> {
    const run = ++tab.run;
    const live = () => tab.on && tab.run === run && this.tabs.get(view) === tab;
    tab.on = true;
    tab.page = stripHash(this.url(view));
    this.paint(tab, true);
    const target = this.plugin.translateTarget();
    const tr = this.plugin.settings.translation;
    const byModel = tr.provider !== "deepl" && tr.provider !== "google" && tr.provider !== "proton";
    try {
      if (tab.kept.length) await this.call(view, applyPage, tab.kept);
      tab.kept = [];
      while (live()) {
        // 見えていないタブは、見えるまで待つ
        const items = view.containerEl.isShown() ? await this.collect(view) : [];
        if (!live()) break;
        if (!items.length) {
          this.paint(tab, false);
          await wait(1500);
          continue;
        }
        this.paint(tab, true);
        const key = (s: string) => `${target}\n${s}`;
        const known = items.flatMap((i) => {
          const hit = this.cache.get(key(i.text));
          return hit === undefined ? [] : [{ id: i.id, text: hit }];
        });
        if (known.length) await this.call(view, applyPage, known);
        const queue = batches(items.filter((i) => !this.cache.has(key(i.text))));
        await Promise.all(
          Array.from({ length: 3 }, async () => {
            for (let b = queue.shift(); b && live(); b = queue.shift()) {
              const out = await translateAligned(b.map((i) => i.text), (x) => translateTexts(x, target, tr, true), byModel);
              const done = b.map((i, k) => ({ id: i.id, text: out[k]?.trim() || i.text }));
              b.forEach((i, k) => this.cache.set(key(i.text), done[k]?.text ?? i.text));
              if (live()) await this.call(view, applyPage, done);
            }
          }),
        );
        while (this.cache.size > CACHE_LIMIT) this.cache.delete(this.cache.keys().next().value ?? "");
      }
    } catch (e) {
      if (!live()) return;
      // 訳せた分も原文に戻し、ボタンをもう一度押せば続きから訳せるようにする
      tab.run++;
      tab.on = false;
      this.paint(tab, false);
      tab.kept = (await this.call(view, restorePage).catch(() => null)) ?? [];
      new Notice(this.plugin.i18n.t("notice.translateFailed", { error: e instanceof Error ? e.message : String(e) }));
    }
  }
}
