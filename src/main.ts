import { isExternalSite } from "./web/blocked";
import { ItemView, Notice, Platform, Plugin, TFile, debounce, getLanguage, normalizePath, requestUrl } from "obsidian";
import { looksGarbled, responseText } from "./charset";
import { finalUrl } from "./redirect";
import { openUrl, webViewerName, webViewerOn } from "./browser";
import { WEB_VIEW, WebTranslator } from "./web/translator";
import bundledCatalog from "../catalog/feeds.json";
import bundledSearchOnly from "../catalog/search-only.json";
import type { ArticleMeta, FeedianData, FeedianSettings, Rating, Subscription } from "./types";
import { defaultSettings, FeedianSettingTab } from "./settings";
import { I18n, contentLangFor } from "./i18n";
import { ArticleStore } from "./store";
import { articleTitle, safeName, titleIsCut } from "./names";
import { originalNote } from "./original-note";
import { parseXSource, xReady, xSourceUrl, isXUrl, fetchXPosts, xMe, xUserByName, xListName, compareIds, rememberNames, XError, xMinutes, type XSource, type XFetcher } from "./feeds/x";
import { XMeter } from "./feeds/x-spend";
import { isDue, waitUntil, TICK_MS } from "./refresh";
import { parseFeed, discoverFeeds, discoverIcons, youtubeFeedUrl, youtubeNoShorts, htmlToText, type ParsedFeed, type ParsedItem } from "./feeds/parse";
import { clampLead, leadFromWeights } from "./catalog/priority";
import { CatalogSource, type PackedCatalog } from "./catalog/pack";
import { ClosedPages, currentCatalog, isCatalog, languageOrder, resolveTag, tagQuotas, searchCatalog, searchOnlyCatalog, suggestFeeds, type Catalog, type CatalogFeed, type SearchHit, type Suggestion } from "./catalog/catalog";
import { mainTopic, topField, normalizeTerm } from "./catalog/vocab";
import { moveToNewFields, renameMergedTopics } from "./catalog/migrate";
import { askAI, localReady, type AskEngineId } from "./ai";
import { askInput, askNoteEntry, askSystemPrompt, type AskTurn } from "./ask";
import { formatDateTime } from "./view/time";
import { type WebSource, claudeFindSources, codexFindSources, gatewayFindSources, aiAvailable, findClaude, findCodex, gatewayReady, LOCAL_MIN_CHARS_PER_SEC, markLocalSlow, onLocalSlow } from "./ai";
import { rankFound, resolveSource, type FoundFeed } from "./feeds/discover";
import { newsFeedUrl, newsLanguage, newsMarket } from "./feeds/news";
import { googleNewsSearchUrl, newsSources, siteNamedBy, type NewsSource } from "./feeds/find-site";
import {
  articleLikeUrl,
  articleLinks,
  googleNewsMarket,
  googleNewsSiteUrl,
  googleSourceName,
  isGoogleNewsLink,
  mergeNews,
  normTitle,
  pageItem,
  pageMeta,
  parseSitemap,
  pickChildSitemaps,
  sitemapCandidates,
  titleFromUrl,
  type SitemapEntry,
  type WatchMode,
} from "./feeds/site";
import { planFolders, type ColumnName } from "./feeds/folders";
import { exportCsv, exportJson, exportOpml, parseImportFile, type ImportedSub } from "./feeds/subs-io";
import { RelatedService } from "./related/service";
import { RankService } from "./rank/service";
import { ReaderView, VIEW_TYPE } from "./view/reader-view";
import { canHoldFeeds, columnsOf, copyFeedTo, groupLabel, moveFeedTo, NOTE_PREFIX, removeFeedFrom, returnFeedsFrom } from "./view/columns";
import { LocaleModal } from "./view/locale-modal";
import { REGIONAL_FIELDS } from "./catalog/regions";
import { offerStarter } from "./starter";
import { AddFeedModal, ColumnModal, ConfirmModal, FoldersModal, RenameModal, SuggestModal, WebTranslateModal } from "./view/modals";
import { excerptOf } from "./excerpt";
import { extractFullText, fullTextOf, looksPartial } from "./fulltext";
import { pageImageCandidates, siteLogos } from "./thumbnail";
import { feedGuesses, pastedFeedAddress } from "./feeds/paste";
import { ToolMissing, TranslateHealth, isBadReply } from "./translate-health";
import { autoTranslationReady, serviceName, translateMarkdown, translateTexts, translationReady } from "./translate";
import { detectLanguage } from "./langdetect";
import { folderFilter, syncIgnore } from "./ignore";
import { LANG_NAMES, normalizeLang, pickLang, sameLanguage, sameTarget, spanishFor, supportsTarget, targetForUi } from "./languages";

/** 設定の移行の番号（loadAll を参照） */
const SETTINGS_VERSION = 6;
const CATALOG_URL = "https://raw.githubusercontent.com/matthew-pot/obsidian-feedian/main/catalog/feeds.json";
const SEARCH_ONLY_URL = "https://raw.githubusercontent.com/matthew-pot/obsidian-feedian/main/catalog/search-only.json";
const FIRST_FETCH_LIMIT = 20;
/** 返事の形が違う記事を、自動で試し直す回数 */
const TRANSLATE_TRIES = 3;
/** つながらないか混んでいるサイトのページを、概要文のために読みに行かない時間 */
const PAGE_REST_MS = 30 * 60_000;
/** X の投稿のアドレスか（ページは読めない） */
const isXPost = (url: string) => /^https?:\/\/(www\.)?(x|twitter)\.com\//i.test(url);
/** quiet：うまくいかなくても知らせない（次の候補を試すとき）。onAdded：購読した（または購読済みの）フィード */
interface AddOptions {
  quiet?: boolean;
  onAdded?: (sub: Subscription) => void;
}

/** 検索語だけで購読するときの、いまの段階（check の site が空なら、複数の候補を確かめている） */
export type FindStage = { step: "news" | "ai" } | { step: "check"; site: string };

export interface FindResult {
  /** 購読したフィードと、購読に使ったアドレス（話題で探したときは複数） */
  added: { sub: Subscription; site: string }[];
  /** 合うサイトが無く、検索語のニュースを購読した */
  news: boolean;
  /** 前から購読していた */
  existing: boolean;
  /** Google ニュースにつながらなかった */
  unreachable: boolean;
  /** ほかに見つかったフィード */
  others: FoundFeed[];
  error: string;
}

/**
 * 応答を待つ時間の上限。requestUrl には時間制限が無いので、つながらない相手
 * （中国本土からの Google や YouTube など）を待ち続けて止まらないようにする
 */
const FETCH_TIMEOUT = 30_000;
/** 検索の途中で確かめる相手には、短くする（ほかの手がかりに早く移る） */
const LOOKUP_TIMEOUT = 8_000;
/** AI が挙げたサイト1つを確かめる時間の上限 */
const SOURCE_TIMEOUT = 15_000;
/** 話題で探したときに、一度に購読するサイトの数 */
const TOPIC_SITES = 3;

const MEDIA_ORDER: FeedianSettings["mediaFilter"][] = ["all", "text", "video"];
function nextMedia(m: FeedianSettings["mediaFilter"]): FeedianSettings["mediaFilter"] {
  return MEDIA_ORDER[(MEDIA_ORDER.indexOf(m) + 1) % MEDIA_ORDER.length] ?? "all";
}

function withTimeout<T>(work: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = window.setTimeout(() => reject(new Error("Timeout")), ms);
    work.then(resolve, reject).finally(() => window.clearTimeout(timer));
  });
}

function hostLabel(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

/** サイトが自動の読み込みを断ったことを示す応答（回避はしない） */
const BLOCKED_STATUS = new Set([401, 403, 406, 429, 451, 503]);
const SEEN_LIMIT = 30000;

function newId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

export default class FeedianPlugin extends Plugin {
  settings!: FeedianSettings;
  data!: FeedianData;
  i18n!: I18n;
  uiContentLang = "en";
  store!: ArticleStore;
  related!: RelatedService;
  web!: WebTranslator;
  rank!: RankService;
  private refreshing = false;
  private lastCatalogCheck = 0;
  /** 起動時の取得と自動購読が済んだか */
  private started = false;

  async onload(): Promise<void> {
    const obsidianLang = getLanguage();
    this.i18n = new I18n(obsidianLang);
    this.uiContentLang = contentLangFor(obsidianLang);
    await this.loadAll();
    const { t } = this.i18n;

    // ローカル LLM：自動翻訳には遅すぎると判定したら、記録して知らせる（手動の翻訳には使い続ける）
    const slow = this.settings.translation.localSlow;
    if (slow) markLocalSlow(slow.url, slow.model, true);
    onLocalSlow((sp) => {
      this.settings.translation.localSlow = sp;
      void this.saveAll();
      new Notice(t("notice.localSlow", { model: sp.model, cps: String(sp.charsPerSec), min: String(LOCAL_MIN_CHARS_PER_SEC) }), 15000);
    });

    this.store = new ArticleStore(this.app, () => this.settings.folder);
    this.related = new RelatedService(this.app, (p) => this.store.inFolder(p));
    this.rank = new RankService(this);
    this.web = new WebTranslator(this);
    this.web.start();

    this.registerView(VIEW_TYPE, (leaf) => new ReaderView(leaf, this));
    this.addRibbonIcon("rss", "Feedian", () => void this.activateView());

    this.addCommand({ id: "open-reader", name: t("cmd.open"), callback: () => void this.activateView() });
    this.addCommand({ id: "refresh", name: t("cmd.refresh"), callback: () => void this.refreshAll(true) });
    this.addCommand({ id: "add-feed", name: t("cmd.add"), callback: () => this.openAddFeed() });
    this.addCommand({ id: "subscribe-clipboard-url", name: t("cmd.pasteUrl"), callback: () => void this.subscribeClipboard() });
    this.addCommand({ id: "choose-locale", name: t("cmd.locale"), callback: () => this.openLocale() });
    this.addCommand({ id: "open-settings", name: t("cmd.settings"), callback: () => this.openSettings() });
    this.addCommand({
      id: "translate-web-page",
      name: t("cmd.translateWeb"),
      checkCallback: (checking) => {
        const view = this.app.workspace.getActiveViewOfType(ItemView);
        if (!Platform.isDesktopApp || view?.getViewType() !== WEB_VIEW) return false;
        if (!checking) void this.web.toggle(view);
        return true;
      },
    });
    this.addCommand({ id: "suggest-feeds", name: t("cmd.suggest"), callback: () => this.openSuggestions() });
    this.addCommand({ id: "add-column", name: t("view.addColumn"), callback: () => this.openColumns() });
    this.addCommand({
      id: "add-note-column",
      name: t("columns.noteCommand"),
      checkCallback: (checking) => {
        const f = this.app.workspace.getActiveFile();
        if (!f || !this.canBeNoteColumn(f) || this.settings.customColumns.includes(NOTE_PREFIX + f.path)) return false;
        if (!checking) void this.addColumn(NOTE_PREFIX + f.path).then(() => this.activateView());
        return true;
      },
    });
    // 記事の操作（Feedly・Inoreader と同じキーを、リーダーの画面の中で受け付ける。ここではコマンドとしても出す）
    // when：その場で使えるときだけコマンドパレットに出す
    const viewCmd = (id: string, name: string, fn: (v: ReaderView) => void, when: (v: ReaderView) => boolean = () => true) =>
      this.addCommand({
        id,
        name,
        checkCallback: (checking) => {
          const v = this.app.workspace.getActiveViewOfType(ReaderView);
          if (!v || !when(v)) return false;
          if (!checking) fn(v);
          return true;
        },
      });
    // 選択を動かす・列を操作する（リーダーの中のキーと同じ動き。ホットキーを割り当てられる）
    viewCmd("select-next-article", t("cmd.selectNext"), (v) => v.moveRow(1));
    viewCmd("select-previous-article", t("cmd.selectPrev"), (v) => v.moveRow(-1));
    viewCmd("select-next-column", t("cmd.selectNextColumn"), (v) => v.moveSideways(1));
    viewCmd("select-previous-column", t("cmd.selectPrevColumn"), (v) => v.moveSideways(-1));
    viewCmd("select-first-article", t("cmd.selectFirst"), (v) => v.moveToEdge(false));
    viewCmd("select-last-article", t("cmd.selectLast"), (v) => v.moveToEdge(true));
    viewCmd("next-article", t("cmd.next"), (v) => v.openStep(1));
    viewCmd("previous-article", t("cmd.prev"), (v) => v.openStep(-1));
    viewCmd("slide-columns-forward", t("cmd.slideNext"), (v) => v.slide(1));
    viewCmd("slide-columns-back", t("cmd.slidePrev"), (v) => v.slide(-1));
    viewCmd("toggle-expand-column", t("cmd.toggleExpand"), (v) => v.toggleExpand());
    viewCmd("remove-column", t("cmd.removeColumn"), (v) => v.removeSelectedColumn(), (v) => !v.isFeedOnly());
    viewCmd("clear-feed-filter", t("view.feedBarClear"), (v) => v.showFeed(null), (v) => v.isFeedOnly());
    viewCmd("open-column-note", t("cmd.openColumnNote"), (v) => v.openSelectedColumnNote(), (v) => v.hasSelectedColumnNote());
    // 名前を変える：選択した列と、開いている（なければ選択した）記事のフィード
    viewCmd("rename-column", t("cmd.renameColumn"), (v) => v.renameSelectedColumn());
    const articleOf = (v: ReaderView) => (v.articleModal ? this.store.get(v.articleModal.path) : v.selected());
    const feedOfArticle = (v: ReaderView) => {
      const a = articleOf(v);
      return a && this.settings.subscriptions.some((s) => s.id === a.subId) ? a.subId : null;
    };
    viewCmd("rename-feed", t("cmd.renameFeed"), (v) => this.promptRenameFeed(feedOfArticle(v) ?? ""), (v) => !!feedOfArticle(v));
    // 記事を開いているとき：上下左右の記事へ（方向キー・三角のボタンと同じ）
    const open = (v: ReaderView) => !!v.articleModal;
    viewCmd("article-below", t("cmd.articleBelow"), (v) => v.articleModal?.goDir("down"), open);
    viewCmd("article-above", t("cmd.articleAbove"), (v) => v.articleModal?.goDir("up"), open);
    viewCmd("article-right", t("cmd.articleRight"), (v) => v.articleModal?.goDir("right"), open);
    viewCmd("article-left", t("cmd.articleLeft"), (v) => v.articleModal?.goDir("left"), open);
    viewCmd("focus-tags", t("cmd.focusTags"), (v) => v.focusTags());
    viewCmd("open-article", t("cmd.openArticle"), (v) => v.openSelected());
    // Feedly と同じ移動（G に続くキー・Ctrl/Cmd+K・Shift+J/K）と、まとめて既読・隠す・キーの一覧
    viewCmd("go-to", t("cmd.goTo"), (v) => v.openGoTo());
    viewCmd("go-home", t("cmd.goHome"), (v) => v.goHome());
    viewCmd("go-all", t("cmd.goAll"), (v) => v.goAll());
    viewCmd("go-saved", t("cmd.goSaved"), (v) => v.showSaved());
    this.addCommand({ id: "go-subscriptions", name: t("cmd.goFeeds"), callback: () => this.openSubscriptionSettings() });
    viewCmd("next-column", t("cmd.nextColumn"), (v) => v.goColumn(1));
    viewCmd("previous-column", t("cmd.prevColumn"), (v) => v.goColumn(-1));
    viewCmd("mark-all-read", t("cmd.markAllRead"), (v) => v.markAllRead());
    viewCmd("hide-article", t("cmd.hide"), (v) => (v.articleModal ? v.articleModal.hideNow() : v.hideSelected()));
    viewCmd("show-shortcuts", t("cmd.shortcuts"), (v) => v.showShortcuts());
    this.addCommand({ id: "toggle-sort-order", name: t("cmd.toggleSort"), callback: () => void this.setSortOrder(this.settings.sortOrder === "personal" ? "time" : "personal") });
    this.addCommand({ id: "toggle-stream", name: t("cmd.toggleStream"), callback: () => void this.setReadingMode(this.settings.readingMode === "stream" ? "columns" : "stream") });
    this.addCommand({ id: "toggle-card-scope", name: t("cmd.toggleCardScope"), callback: () => void this.setCardScope(this.settings.cardScope === "all" ? "column" : "all") });
    this.addCommand({ id: "toggle-stream-scope", name: t("cmd.toggleStreamScope"), callback: () => void this.setStreamScope(this.settings.streamScope === "all" ? "column" : "all") });
    this.addCommand({ id: "cycle-media-filter", name: t("cmd.cycleMedia"), callback: () => void this.setMediaFilter(nextMedia(this.settings.mediaFilter)) });
    this.addCommand({ id: "toggle-card-style", name: t("cmd.toggleCardStyle"), callback: () => void this.toggleCardStyle() });
    viewCmd("close-article", t("cmd.closeArticle"), (v) => v.articleModal?.close());
    viewCmd("view-original", t("cmd.viewOriginal"), (v) => this.openOriginal(this.currentArticle(v)));
    viewCmd("original-note", t("cmd.originalNote"), (v) => void this.makeOriginalNote(this.currentArticle(v)));
    viewCmd("save-article", t("cmd.save"), (v) => void this.toggleSaved(this.currentArticle(v)));
    viewCmd("read-article", t("cmd.read"), (v) => void this.toggleRead(this.currentArticle(v)));
    viewCmd("rate-good", t("cmd.good"), (v) => void this.rate(this.currentArticle(v), "good"));
    this.addCommand({ id: "export-subscriptions-json", name: t("io.cmdJson"), callback: () => void this.exportSubscriptions("json") });
    this.addCommand({ id: "export-subscriptions-csv", name: t("io.cmdCsv"), callback: () => void this.exportSubscriptions("csv") });
    this.addCommand({ id: "export-subscriptions-opml", name: t("io.cmdOpml"), callback: () => void this.exportSubscriptions("opml") });
    this.addCommand({ id: "import-subscriptions", name: t("io.cmdImport"), callback: () => this.pickImportFile() });
    viewCmd("rate-bad", t("cmd.bad"), (v) => void this.rate(this.currentArticle(v), "bad"));
    // T と同じ：記事を開いていれば訳文と原文を切り替え、開いていなければ訳して開く
    // / と同じ：記事を開いていればその記事、開いていなければ選んだ記事を開いて、「AI に聞く」の欄へ
    viewCmd("ask-ai", t("cmd.ask"), (v) => v.openSelected(false, true));
    viewCmd("translate-article", t("cmd.translate"), (v) => (v.articleModal ? v.articleModal.toggleTranslationNow() : v.openSelected(true)));

    // 設定の画面は、コマンドを登録した後に足す（Obsidian 1.13 以降は addSettingTab の時点で行の定義を読み、コマンドの一覧もそこに入る）
    this.addSettingTab(new FeedianSettingTab(this.app, this));

    // 記事のノートの索引と、関連度の索引を最新に保つ
    this.registerEvent(
      this.app.metadataCache.on("changed", (file) => {
        this.store.refreshFile(file);
        this.related.markDirty(file.path);
      }),
    );
    this.registerEvent(
      this.app.vault.on("delete", (f) => {
        this.store.forget(f.path);
        this.related.remove(f.path);
        this.rank.renamed(f.path, null);
      }),
    );
    this.registerEvent(
      this.app.vault.on("rename", (f, old) => {
        this.store.forget(old);
        if (f instanceof TFile) this.store.refreshFile(f);
        this.related.rename(old, f.path);
        this.rank.renamed(old, f.path);
        // ノートの列は、ノートの名前を変えても付いていく
        const from = NOTE_PREFIX + old;
        const s = this.settings;
        if (s.customColumns.includes(from)) {
          const to = NOTE_PREFIX + f.path;
          s.customColumns = s.customColumns.map((k) => (k === from ? to : k));
          s.columnOrder = s.columnOrder.map((k) => (k === from ? to : k));
          void this.saveAll();
          this.rerender();
        }
      }),
    );
    // ノートの右クリック：そのノートに近い記事の列を足す
    this.registerEvent(
      this.app.workspace.on("file-menu", (menu, file) => {
        if (!(file instanceof TFile) || !this.canBeNoteColumn(file)) return;
        const key = NOTE_PREFIX + file.path;
        if (this.settings.customColumns.includes(key)) return;
        menu.addItem((i) =>
          i
            .setTitle(t("columns.noteMenu"))
            .setIcon("columns-3")
            .onClick(() => void this.addColumn(key)),
        );
      }),
    );

    // ノートを開いた時刻を、関心の強さの計算に使う
    this.registerEvent(
      this.app.workspace.on("file-open", (f) => {
        if (f && f.extension === "md" && !this.store.inFolder(f.path)) this.rank.noteOpened(f.path);
      }),
    );

    this.app.workspace.onLayoutReady(() => {
      // 設定だけが別の端末から同期されてきたときにも、除外をそろえる
      if (this.settings.hideFromSearch) this.syncIgnore(true);
      this.store.rebuild();
      this.scheduleRank();
      window.setTimeout(() => void this.startup(), 3000);
      this.registerInterval(window.setInterval(() => void this.tick(), TICK_MS));
    });
  }

  /** 定期の見回り：フィードを取得し、訳せないまま残った記事があれば訳し直す */
  private async tick(): Promise<void> {
    await this.refreshAll(false);
    if (this.started && this.translateHealth.mayTry(Date.now())) await this.translatePending();
  }

  private async startup(): Promise<void> {
    await this.updateCatalog();
    await this.autoRegister(false);
    this.started = true;
    await this.refreshAll(false);
    // 前からある、サムネイルや概要文の無い記事にも補う
    void this.fillFromPages();
    await this.translatePending();
  }

  // ---- 設定と保存 ----

  async loadAll(): Promise<void> {
    const raw = ((await this.loadData()) ?? {}) as Partial<FeedianData>;
    const defaults = defaultSettings(this.uiContentLang);
    const rawAsk = raw.settings?.ask;
    this.settings = {
      ...defaults,
      ...(raw.settings ?? {}),
      ask: { ...defaults.ask, ...(rawAsk ?? {}), models: { ...defaults.ask.models, ...(rawAsk?.models ?? {}) }, efforts: { ...defaults.ask.efforts, ...(rawAsk?.efforts ?? {}) } },
      translation: { ...defaults.translation, ...(raw.settings?.translation ?? {}) }, x: { ...defaults.x, ...(raw.settings?.x ?? {}) } };
    // 前の既定のままの人を、今の既定に移す（それぞれ一度だけ）
    const version = raw.settings ? (raw.settingsVersion ?? 0) : SETTINGS_VERSION;
    const tr = this.settings.translation;
    // 本文の自動翻訳をオフにしている人には、あとから足した元の記事の自動翻訳もオフで始める
    if (raw.settings?.translation && raw.settings.translation.autoOriginal === undefined && version >= 1) tr.autoOriginal = tr.autoFullText;
    if (version < 1) {
      // 0.2 まで：翻訳なし・全文の自動翻訳はオフ
      if (tr.provider === "none") tr.provider = defaults.translation.provider;
      tr.autoFullText = true;
    }
    // 0.3 まで：Claude の思考量は中（訳すだけなら低で足り、速い）
    if (version < 2 && tr.claudeEffort === "medium") tr.claudeEffort = "low";
    // 0.5 まで：カタログの自動更新は既定でオフだった（それでは月ごとの見直しが届かない）
    if (version < 3) this.settings.catalogAutoUpdate = true;
    // 0.25 まであった「表示する列の数」（上限）は、今は使わない
    delete (this.settings as { visibleColumns?: number }).visibleColumns;
    // 0.9 まで：言語は比重（スライダー）で持っていた。今は並べた順が優先順位なので、比重の大きい順に並べた言語の一覧にする
    // 比重から、いちばん近い配分（スライダーの値）も見積もって引き継ぐ（60 と 40 なら 60:40）
    const rawLangs: unknown = raw.settings?.languages;
    if (Array.isArray(rawLangs) && rawLangs.some((x) => x && typeof x === "object")) {
      const weights = (rawLangs as { weight?: unknown }[]).map((x) => Number(x?.weight ?? 0)).sort((a, b) => b - a);
      this.settings.languageLead = leadFromWeights(weights) ?? defaults.languageLead;
    }
    this.settings.languageLead = clampLead(this.settings.languageLead);
    this.settings.languages = languageOrder(this.settings.languages);
    if (!this.settings.languages.length) this.settings.languages = defaults.languages;
    // 行動の記録など、設定以外の項目もそのまま引き継ぐ
    // スペイン語を地域で分ける前に選んでいた設定
    if (this.settings.translation.target === "es") this.settings.translation.target = spanishFor(navigator.language);
    this.data = { ...raw, settings: this.settings, seen: raw.seen ?? {}, settingsVersion: SETTINGS_VERSION };
    // 0.50 まで：取得した一覧を圧縮せずに置いていた。同梱の方が新しくなったものは捨てる
    this.data.remoteCatalog = this.feedSource.keep(raw.remoteCatalog);
    this.data.remoteSearchOnly = this.searchOnlySource.keep(raw.remoteSearchOnly);
    // 0.36 まで：「ニュース」の分野がなく、「睡眠」「本・読書」は独立した話題だった
    renameMergedTopics(this.settings);
    const tagsOf = (url: string) => this.catalogTagsByUrl().get(url);
    if (version < 5) moveToNewFields(this.settings, tagsOf, { news: ["politics-society", "travel-regional"] });
    // 0.37 まで：美術は「デザイン・アート」、音楽は「エンタメ」の中にあった
    if (version < 6) moveToNewFields(this.settings, tagsOf, { "fine-art": ["design-art"], music: ["entertainment"] });
    // 小さくした一覧をすぐに書き出す（一度だけ。次からは圧縮した形で読むので、ここは通らない）
    if (raw.remoteCatalog !== this.data.remoteCatalog || raw.remoteSearchOnly !== this.data.remoteSearchOnly) await this.saveAll();
  }

  async saveAll(): Promise<void> {
    this.data.settings = this.settings;
    await this.saveData(this.data);
  }

  // 同梱の一覧は、ビルドで圧縮したもの（esbuild.config.mjs）
  private feedSource = new CatalogSource(bundledCatalog as Catalog | PackedCatalog);
  private searchOnlySource = new CatalogSource(bundledSearchOnly as Catalog | PackedCatalog);

  catalog(): Catalog {
    return currentCatalog(this.feedSource.read(this.data.remoteCatalog));
  }

  private searchOnlyOf: { from: Catalog; catalog: Catalog } | null = null;
  /** 検索のみの媒体。利用者が自分で探したときだけ出し、自動の購読やおすすめには使わない */
  searchOnly(): Catalog {
    const from = this.searchOnlySource.read(this.data.remoteSearchOnly);
    if (this.searchOnlyOf?.from !== from) this.searchOnlyOf = { from, catalog: searchOnlyCatalog(from) };
    return this.searchOnlyOf.catalog;
  }

  private async updateSearchOnly(): Promise<void> {
    try {
      const res = await requestUrl({ url: SEARCH_ONLY_URL, throw: false });
      if (res.status !== 200) return;
      const c: unknown = res.json;
      if (!isCatalog(c) || c.version <= this.searchOnly().version) return;
      this.data.remoteSearchOnly = this.searchOnlySource.keep(c);
      await this.saveAll();
    } catch (e) {
      console.warn("Feedian: search-only list update failed", e);
    }
  }

  /** GitHub のカタログを取りに行く（起動時と、その後は1時間ごと）。新しい版なら、その場で自動購読をやり直す */
  private async updateCatalog(): Promise<void> {
    if (!this.settings.catalogAutoUpdate || Date.now() - this.lastCatalogCheck < 3600_000) return;
    this.lastCatalogCheck = Date.now();
    void this.updateSearchOnly();
    try {
      const res = await requestUrl({ url: CATALOG_URL, throw: false });
      if (res.status !== 200) return;
      const c: unknown = res.json;
      const before = this.catalog().version;
      // 同じ版を保存し直さない（data.json は同期にも載る）
      if (isCatalog(c) && c.version > before) {
        this.data.remoteCatalog = this.feedSource.keep(c);
        await this.saveAll();
        // 起動の途中（startup）でなければ、新しいカタログのフィードを関心のタグに合わせて足し、画面を描き直す
        if (this.started && this.catalog().version !== before) {
          await this.autoRegister(false);
          this.rerender();
        }
      }
    } catch (e) {
      console.warn("Feedian: catalog update failed", e);
    }
  }

  // ---- X ----

  private xFetcher: XFetcher = async (r) => {
    const res = await requestUrl({ url: r.url, headers: r.headers, throw: false });
    let json: unknown = null;
    try {
      json = res.json;
    } catch {
      json = null;
    }
    if (res.status === 200) this.xMeter().add(r.url, json, Date.now());
    return { status: res.status, json, headers: res.headers };
  };

  private meter: XMeter | null = null;
  private xMeter(): XMeter {
    return (this.meter ??= new XMeter(this.data));
  }

  /** X の今月の費用の見積もり（ドル） */
  xSpent(): number {
    return this.xMeter().usd(Date.now());
  }

  private xOverLimit(): boolean {
    return this.xMeter().reached(this.settings.x.monthlyLimit, Date.now());
  }

  private xLimitText(): string {
    return this.i18n.t("notice.xLimit", { usd: this.settings.x.monthlyLimit });
  }

  /** X に断られた購読（id ごと）：続けて断られた回数と、次に自動で取りに行ってよい時刻 */
  private xRefusals = new Map<string, { count: number; until: number }>();

  /** 鍵を替えたら、待たずに取りに行く */
  forgetXRefusals(): void {
    this.xRefusals.clear();
  }

  xReady(): boolean {
    return xReady(this.settings.x);
  }

  /** X の投稿を取りに行く（前回のいちばん新しい投稿より新しいものだけ） */
  private async fetchX(sub: Subscription): Promise<ParsedFeed> {
    const x = this.settings.x;
    if (!xReady(x)) throw new Error("X: set your API keys in the settings");
    if (this.xOverLimit()) throw new Error(this.xLimitText());
    const src = parseXSource(sub.url);
    if (!src) throw new Error("X: unknown source");
    let target: Parameters<typeof fetchXPosts>[0];
    if (src.kind === "home") {
      if (!x.meId) {
        x.meId = (await xMe(x, this.xFetcher)).id;
        await this.saveAll();
      }
      target = { kind: "home", me: x.meId };
    } else if (src.kind === "list") target = { kind: "list", id: src.id };
    else target = { kind: "user", id: src.id ?? "" };
    const known = Object.keys(this.data.seen).some((k) => k.startsWith(sub.id + "|"));
    const { feed, newestId } = await fetchXPosts(
      target,
      {
        // 初めての取得は、取り込む分（FIRST_FETCH_LIMIT）だけを読む。読んでも取り込まない投稿にお金を払わない
        max: known ? x.maxPosts : Math.min(x.maxPosts, FIRST_FETCH_LIMIT),
        sinceId: sub.sinceId,
        // リストは since_id が使えないので、取り込み済みの投稿に届いたところで止める
        isKnown: known ? (id) => !!this.data.seen[`${sub.id}|${id}`] : undefined,
        title: sub.title,
        siteUrl: sub.siteUrl ?? "https://x.com/",
        names: (this.data.xNames ??= {}),
      },
      x,
      this.xFetcher,
    );
    if (newestId && (!sub.sinceId || compareIds(newestId, sub.sinceId) > 0)) sub.sinceId = newestId;
    return feed;
  }

  /** X のホームのタイムライン・リスト・アカウントを購読する */
  async addX(src: XSource, group: string): Promise<boolean> {
    const { t } = this.i18n;
    const x = this.settings.x;
    if (!xReady(x)) {
      new Notice(t("notice.xNoKeys"));
      this.openSettings();
      return false;
    }
    if (this.xOverLimit()) {
      new Notice(this.xLimitText(), 15_000);
      return false;
    }
    try {
      let title: string;
      let siteUrl: string;
      let resolved: XSource = src;
      if (src.kind === "home") {
        title = t("x.home");
        siteUrl = "https://x.com/home";
      } else if (src.kind === "list") {
        title = `${await xListName(src.id, x, this.xFetcher).catch(() => "")}` || t("x.list", { id: src.id });
        siteUrl = `https://x.com/i/lists/${src.id}`;
      } else {
        const u = src.username ? await xUserByName(src.username, x, this.xFetcher) : null;
        if (u) rememberNames((this.data.xNames ??= {}), [u], Date.now());
        resolved = { kind: "user", id: u?.id ?? src.id };
        title = u ? `${u.name} (@${u.username})` : `X ${src.id ?? ""}`;
        siteUrl = u ? `https://x.com/${u.username}` : "https://x.com/";
      }
      const url = xSourceUrl(resolved);
      if (this.subscribedUrls().has(url)) return true;
      const sub: Subscription = { id: newId(), url, title, siteUrl, kind: "article", group: group || "X", fulltext: "none" };
      const parsed = await this.fetchX(sub);
      sub.lastFetched = Date.now();
      this.settings.subscriptions.push(sub);
      await this.saveAll();
      new Notice(t("notice.feedAdded", { title: sub.title }));
      await this.ingest(sub, parsed);
      await this.saveAll();
      this.rerender();
      return true;
    } catch (e) {
      new Notice(t("notice.feedFailed", { error: e instanceof Error ? e.message : String(e) }));
      return false;
    }
  }

  // ---- ファビコン ----

  /** フィードのサイトのホスト名（ファビコンを取る先） */
  siteHost(sub: Subscription): string {
    try {
      return new URL(sub.siteUrl || sub.url).hostname;
    } catch {
      return "";
    }
  }

  /** 覚えているファビコン（undefined：まだ探していない、""：見つからなかった） */
  knownFavicon(host: string): string | undefined {
    return this.data.favicons?.[host];
  }

  rememberFavicon(host: string, url: string): void {
    if (!host || this.data.favicons?.[host] === url) return;
    (this.data.favicons ??= {})[host] = url;
    this.saveFavicons();
  }

  private saveFavicons = debounce(() => void this.saveAll(), 2000, true);
  private faviconLookups = new Map<string, Promise<string>>();

  /**
   * /favicon.ico が無いサイト：トップページの <link rel="icon"> から探す（外のサービスは使わない。
   * ただし、ニュースの検索で購読しているサイトは、もう Google に問い合わせているので、読めなければ Google のファビコンを使う）
   */
  findFavicon(sub: Subscription): Promise<string> {
    const host = this.siteHost(sub);
    const running = this.faviconLookups.get(host);
    if (running) return running;
    const job = (async () => {
      let url = "";
      try {
        const page = sub.siteUrl || `https://${host}/`;
        // 「全文は取らない」購読のサイトは、トップページも読まない
        const res = sub.fulltext === "none" || this.closedPages().has(sub.url, page) ? null : await requestUrl({ url: page, throw: false });
        if (res?.status === 200) url = discoverIcons(responseText(res), page)[0] ?? "";
      } catch {
        url = "";
      }
      if (!url && sub.watch === "news") url = `https://www.google.com/s2/favicons?domain=${encodeURIComponent(host)}&sz=128`;
      this.rememberFavicon(host, url);
      return url;
    })();
    this.faviconLookups.set(host, job);
    return job;
  }

  // ---- 画面 ----

  async activateView(): Promise<void> {
    const existing = this.app.workspace.getLeavesOfType(VIEW_TYPE)[0];
    const leaf = existing ?? this.app.workspace.getLeaf("tab");
    if (!existing) await leaf.setViewState({ type: VIEW_TYPE, active: true });
    await this.app.workspace.revealLeaf(leaf);
    (leaf.view as ReaderView).contentEl.focus();
    // 言語と国・地域をまだ確かめていなければ、最初に選んでもらう
    if (!this.settings.localeConfirmed) this.openLocale(true);
  }

  /** 新しい記事が届いたあとなど：ノートへの書き込みが索引に届くのを少し待ってから並べ直す */
  scheduleRank = debounce(() => void this.rank.recompute(), 2500, true);

  /** 届いた順とパーソナライズ順を切り替える */
  async setSortOrder(order: "time" | "personal"): Promise<void> {
    this.settings.sortOrder = order;
    await this.saveAll();
    this.rerender();
    if (order === "personal") void this.rank.recompute();
  }

  /** 記事のフォルダを、Obsidian の「除外するファイル」に入れる・外す（設定に合わせる） */
  syncIgnore(quiet = false): void {
    const s = this.settings;
    const before = s.ignoreAdded;
    const res = syncIgnore(this.app, s.ignoreAdded, s.hideFromSearch ? folderFilter(s.folder) : null);
    if (quiet && res.added === before) return;
    if (!res.ok && !quiet) new Notice(this.i18n.t("notice.hideSearchFailed"), 6000);
    s.ignoreAdded = res.added;
    void this.saveAll();
  }

  /** 記事のフォルダの名前を入力しているあいだは待ち、打ち終えてから付け替える */
  syncIgnoreLater = debounce(() => this.syncIgnore(), 1000, true);

  /** 列に並べるか、1列に全文を並べるか */
  async setReadingMode(mode: FeedianSettings["readingMode"]): Promise<void> {
    this.settings.readingMode = mode;
    await this.saveAll();
    this.rerender();
  }

  /** 1列モードで、すべての列を混ぜるか、列ごとに読むか */
  /** カードの表示で、全フィードを1つの格子にするか、列ごとに並べるか */
  async setCardScope(scope: FeedianSettings["cardScope"]): Promise<void> {
    this.settings.cardScope = scope;
    await this.saveAll();
    this.rerender();
  }

  async setStreamScope(scope: FeedianSettings["streamScope"]): Promise<void> {
    this.settings.streamScope = scope;
    await this.saveAll();
    this.rerender();
  }

  /** 見せる記事の種類（区別しない・テキスト・動画）を変える */
  async setMediaFilter(filter: FeedianSettings["mediaFilter"]): Promise<void> {
    this.settings.mediaFilter = filter;
    await this.saveAll();
    this.rerender();
  }

  /** 大きいカードと細長いカードを切り替える */
  async toggleCardStyle(): Promise<void> {
    this.settings.cardStyle = this.settings.cardStyle === "compact" ? "large" : "compact";
    await this.saveAll();
    this.rerender();
  }

  rerender(): void {
    // まだ読み込まれていないタブ（Obsidian の遅延読み込み）は、開いたときに描かれるので飛ばす
    for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE)) if (leaf.view instanceof ReaderView) leaf.view.render();
  }

  // ---- 名前 ----

  /** 購読フィードの表示名（利用者が付けた名前、なければフィードの題） */
  feedName(sub: Subscription): string {
    return sub.name?.trim() || sub.title || sub.url;
  }

  private subIndex: { subs: Subscription[]; map: Map<string, Subscription> } | null = null;
  /** 記事のフィードの表示名。購読をやめたフィードの記事は、記事に書いてあるフィードの題 */
  feedNameOf(a: ArticleMeta): string {
    const subs = this.settings.subscriptions;
    if (this.subIndex?.subs !== subs) this.subIndex = { subs, map: new Map(subs.map((s) => [s.id, s])) };
    const sub = this.subIndex.map.get(a.subId);
    return sub ? this.feedName(sub) : a.feedTitle;
  }

  /** 列の表示名（利用者が付けた名前、なければ base） */
  columnName(key: string, base: string): string {
    return this.settings.columnNames[key]?.trim() || base;
  }

  /** 購読フィードの名前を変える。空ならフィードの題に戻す */
  async renameFeed(id: string, name: string): Promise<void> {
    const sub = this.settings.subscriptions.find((s) => s.id === id);
    if (!sub) return;
    if (name && name !== sub.title) sub.name = name;
    else delete sub.name;
    await this.saveAll();
    this.rerender();
  }

  /** 列の名前を変える。空ならもとの名前に戻す */
  async renameColumn(key: string, name: string, base: string): Promise<void> {
    if (name && name !== base) this.settings.columnNames[key] = name;
    else delete this.settings.columnNames[key];
    await this.saveAll();
    this.rerender();
  }

  /** 購読フィードの名前を変える画面 */
  promptRenameFeed(id: string, after?: () => void): void {
    const sub = this.settings.subscriptions.find((s) => s.id === id);
    if (!sub) return;
    const { t } = this.i18n;
    new RenameModal(this.app, {
      title: t("rename.feedTitle"),
      value: this.feedName(sub),
      original: sub.title || sub.url,
      hint: t("rename.feedHint", { original: sub.title || sub.url }),
      save: t("rename.save"),
      cancel: t("rename.cancel"),
      onSave: async (name) => {
        await this.renameFeed(id, name);
        after?.();
      },
    }).open();
  }

  /** 列の名前を変える画面。base はもとの名前 */
  promptRenameColumn(key: string, base: string, after?: () => void): void {
    const { t } = this.i18n;
    new RenameModal(this.app, {
      title: t("rename.columnTitle"),
      value: this.columnName(key, base),
      original: base,
      hint: t("rename.columnHint", { original: base }),
      save: t("rename.save"),
      cancel: t("rename.cancel"),
      onSave: async (name) => {
        await this.renameColumn(key, name, base);
        after?.();
      },
    }).open();
  }

  openAddFeed(query = ""): void {
    new AddFeedModal(this.app, this, query).open();
  }

  /** ウェブで探すのに使う AI。使えるものが無ければ null */
  searchEngine(): "claude" | "codex" | "gateway" | null {
    const tr = this.settings.translation;
    const usable = (e: string): e is "claude" | "codex" | "gateway" =>
      e === "claude"
        ? aiAvailable() && !!findClaude(tr.claudePath)
        : e === "codex"
          ? aiAvailable() && !!findCodex(tr.codexPath)
          : e === "gateway" && gatewayReady({ url: tr.gatewayUrl, model: tr.gatewayModel });
    if (tr.searchEngine !== "auto") return usable(tr.searchEngine) ? tr.searchEngine : null;
    // 自動：翻訳に使っている AI、なければ使えるものを順に
    return [tr.provider, "claude", "codex", "gateway"].find(usable) ?? null;
  }

  /** 画面に出す、探す AI の名前 */
  searchEngineName(): string {
    const e = this.searchEngine();
    return e === "claude" ? "Claude Code" : e === "codex" ? "Codex" : e === "gateway" ? this.settings.translation.gatewayModel || "AI" : "";
  }

  canSearchWeb(): boolean {
    return this.searchEngine() !== null;
  }

  /**
   * 自然言語の問い合わせから、ウェブ上のフィードを探す。Claude Code がサイトや YouTube のチャンネルを挙げ、
   * Feedian が実際に取得して、フィードがあり、更新が続き、件数が多すぎないものだけを返す
   */
  async searchWeb(query: string): Promise<FoundFeed[]> {
    return this.checkSources(await this.askSources(query));
  }

  /** AI にウェブで情報源を探させる（フィードはまだ確かめていない） */
  private async askSources(query: string): Promise<WebSource[]> {
    const s = this.settings;
    const tr = s.translation;
    const langs = s.languages;
    const engine = this.searchEngine();
    if (!engine) throw new Error("no AI");
    return engine === "claude"
      ? claudeFindSources(query, langs, s.regions, { path: tr.claudePath, model: tr.claudeModel })
      : engine === "codex"
        ? codexFindSources(query, langs, s.regions, { path: tr.codexPath, model: tr.codexModel })
        : gatewayFindSources(query, langs, s.regions, { url: tr.gatewayUrl, key: tr.gatewayKey, model: tr.gatewayModel, webSearch: tr.gatewayWebSearch });
  }

  /** 情報源を実際に取得して、使えるフィードがあるものだけを、挙げられた順に返す */
  private async checkSources(sources: WebSource[]): Promise<FoundFeed[]> {
    const get = async (url: string) => {
      const r = await withTimeout(requestUrl({ url, throw: false }), LOOKUP_TIMEOUT * 2);
      return { status: r.status, text: r.status === 200 ? responseText(r) : "" };
    };
    // どれも別のサイトなので、一度に確かめる。遅いサイトは待たずに外す
    const out = await Promise.all(sources.map((src) => withTimeout(resolveSource(src, get), SOURCE_TIMEOUT).catch(() => null)));
    const seen = new Set<string>();
    return out.filter((f): f is FoundFeed => !!f && !seen.has(f.url) && !!seen.add(f.url));
  }

  /** 検索語がサイトの名前なら、そのサイト（Google ニュースの配信元から）。found は、ニュースの記事が一つでもあったか。reached は、Google につながったか */
  private async siteByName(query: string): Promise<{ site: NewsSource | null; found: boolean; reached: boolean }> {
    const langs = [this.newsTarget(query).lang, ...this.settings.languages].slice(0, 4);
    const urls = [...new Set(langs.map((l) => googleNewsSearchUrl(query, newsMarket(l, this.settings.regions))))].slice(0, 3);
    let found = false;
    for (const url of urls) {
      const res = await this.fetchText(url, undefined, LOOKUP_TIMEOUT).catch(() => null);
      // つながらなければ、ほかの市場も同じ。すぐに次の手段に移る
      if (!res) return { site: null, found, reached: false };
      const sources = res.status === 200 ? newsSources(res.text) : [];
      if (sources.length) found = true;
      const site = siteNamedBy(query, sources);
      if (site) return { site, found, reached: true };
    }
    return { site: null, found, reached: true };
  }

  /**
   * 検索語だけで、合うサイトを選んで購読する（カタログに無いとき）。順に：
   * 1. 検索語がサイトの名前なら、そのサイト（Google ニュースの配信元で分かる）
   * 2. AI のウェブ検索：名指しされたサイト、なければフィードを確かめられた上位3つ（足りなければ、更新を追えるサイト）
   * 3. 検索語のニュース
   * Google と Bing のウェブ検索は、自動の読み込みを断っているので使わない。
   * サイトにフィードが無ければ、addFeed がサイトマップ・ページ・ニュースの検索で更新を追う
   */
  async findAndSubscribe(query: string, stage: (s: FindStage) => void): Promise<FindResult> {
    const result: FindResult = { added: [], news: false, existing: false, unreachable: false, others: [], error: "" };
    const before = new Set(this.settings.subscriptions.map((s) => s.id));
    const note = (site: string) => (sub: Subscription) => {
      if (!result.added.some((a) => a.sub.id === sub.id)) result.added.push({ sub, site });
      result.existing = before.has(sub.id);
    };
    const add = (site: string, group: string): Promise<boolean> => {
      stage({ step: "check", site: hostLabel(site) });
      return this.addFeed(site, group, undefined, { quiet: true, onAdded: note(site) });
    };
    stage({ step: "news" });
    const { site, found, reached } = await this.siteByName(query);
    result.unreachable = !reached;
    if (site && (await add(site.url, ""))) return result;
    if (this.canSearchWeb()) {
      stage({ step: "ai" });
      try {
        const sources = await this.askSources(query);
        const address = (s: WebSource) => (s.youtube ? (s.youtube.startsWith("@") ? `https://www.youtube.com/${s.youtube}` : s.youtube) : s.site || s.feed);
        const named = sources.find((s) => s.named);
        if (named && (await add(address(named), ""))) return result;
        stage({ step: "check", site: "" });
        const rest = sources.filter((s) => s !== named);
        const { lang } = this.newsTarget(query);
        result.others = rankFound(await this.checkSources(rest), (l) => sameLanguage(l, lang));
        // 名指しされたサイトを購読できなかったときは、代わりに別のサイトを購読しない（候補として出すだけ）
        if (!named) {
          const group = this.groupForQuery(query);
          const hosts = new Set(result.others.map((f) => hostLabel(f.siteUrl || f.url)));
          for (const f of [...result.others]) {
            if (result.added.length >= TOPIC_SITES) break;
            // もう購読しているものは飛ばして、新しいものを足す
            if (!this.isSubscribed(f.url) && (await add(f.url, group))) result.others = result.others.filter((o) => o !== f);
          }
          // 足りなければ、フィードの見つからなかったサイト（動画を除く）の更新で補う。試すのは2つまで
          const without = rest.filter((s) => s.site && !s.youtube && !/youtube\.com\//.test(s.site) && !hosts.has(hostLabel(s.site)));
          for (const s of without.slice(0, 2)) {
            if (result.added.length >= TOPIC_SITES) break;
            await add(s.site, group);
          }
          if (result.added.length) return result;
        }
      } catch (e) {
        result.error = e instanceof Error ? e.message : String(e);
      }
    }
    // Google につながらないときは、Bing ニュースに記事があるかを直接確かめる
    if (!result.added.length && (found || (!reached && (await this.hasNews(query))))) {
      result.news = await this.subscribeNews(query, undefined, { quiet: true, onAdded: note("") });
    }
    return result;
  }

  /** 検索語のニュースが Bing ニュースにあるか（つながらない・結果が無いときは false） */
  private async hasNews(query: string): Promise<boolean> {
    const url = newsFeedUrl(query, this.newsTarget(query).market);
    try {
      return parseFeed((await this.fetchText(url, undefined, LOOKUP_TIMEOUT)).text, url).items.length > 0;
    } catch {
      return false;
    }
  }

  /** 検索語で見つけたものを入れる列：語彙にあればその分野、なければ検索語 */
  private groupForQuery(query: string): string {
    const concept = resolveTag(query);
    return concept ? topField(concept) : query.trim().slice(0, 40);
  }

  /** ウェブで見つけたフィードを購読する。列は問い合わせの話題（語彙にあればその分野、なければ問い合わせの言葉） */
  async subscribeFound(feed: FoundFeed, query: string): Promise<boolean> {
    const group = this.groupForQuery(query);
    this.settings.dismissedFeeds = this.settings.dismissedFeeds.filter((u) => u !== feed.url);
    return this.addFeed(feed.url, group);
  }

  /** ノートの列にできるノートか（Markdown のノートで、記事のノートではない） */
  canBeNoteColumn(file: TFile): boolean {
    return file.extension === "md" && !this.store.inFolder(file.path);
  }

  openColumns(): void {
    new ColumnModal(this.app, this).open();
  }

  /** 列を足す（すでにあれば何もしない）。足した列は、並びの先頭の方（足した順）に出る */
  async addColumn(key: string): Promise<void> {
    if (!key || this.settings.customColumns.includes(key)) return;
    this.settings.customColumns.push(key);
    this.settings.freeColumn = false;
    await this.saveAll();
    this.rerender();
  }

  /** 初めての人に、最初の列を用意する（言語と国・地域の最初の画面を閉じたとき。保存せずに閉じても、推定した言語で始める） */
  async startWithColumns(): Promise<void> {
    if (!offerStarter(this.settings, this.uiContentLang)) return;
    await this.saveAll();
    await this.autoRegister(true);
  }

  /** 右端の空の列を外す */
  async closeFreeColumn(): Promise<void> {
    this.settings.freeColumn = false;
    await this.saveAll();
    this.rerender();
  }

  /** 列の並び（全部の列の鍵）を保存する */
  async setColumnOrder(keys: string[]): Promise<void> {
    this.settings.columnOrder = keys;
    await this.saveAll();
    this.rerender();
  }

  /**
   * 購読から出来た列を外す：確かめてから、その列のフィードの購読をやめる。
   * カタログのフィードは「要らない」と記録するので、関心のタグから自動で購読し直すことはない。
   */
  confirmRemoveFeedColumn(key: string, label: string, onDone: () => void): void {
    // ほかの列にも入っているフィードは、この列から外すだけで、購読は続ける
    const here = this.settings.subscriptions.filter((s) => columnsOf(s).includes(key));
    const subs = here.filter((s) => columnsOf(s).length === 1);
    const remove = async () => {
      const urls = new Set(subs.map((s) => s.url));
      const s = this.settings;
      s.subscriptions = s.subscriptions.filter((x) => !urls.has(x.url));
      for (const x of here) if (!urls.has(x.url)) removeFeedFrom(x, key);
      const catalogUrls = new Set(this.catalog().feeds.map((f) => f.url));
      for (const u of urls) if (catalogUrls.has(u) && !s.dismissedFeeds.includes(u)) s.dismissedFeeds.push(u);
      s.columnOrder = s.columnOrder.filter((k) => k !== key);
      onDone();
      await this.saveAll();
      this.rerender();
    };
    // 購読をやめるフィードが無ければ、失うものは無いので確かめない
    if (!subs.length) return void remove();
    new ConfirmModal(this.app, {
      title: this.i18n.t("columns.removeTitle", { name: label }),
      body: this.i18n.t("columns.removeDesc", { count: subs.length }),
      confirm: this.i18n.t("columns.removeConfirm"),
      cancel: this.i18n.t("locale.cancel"),
      onConfirm: remove,
    }).open();
  }

  /** フィードを列 from から別の列へ移す。label は移す先の列の表示名 */
  async moveFeed(id: string, from: string, key: string, label: string): Promise<void> {
    const sub = this.settings.subscriptions.find((s) => s.id === id);
    if (!sub || !moveFeedTo(sub, from, key)) return;
    await this.saveAll();
    this.rerender();
    new Notice(this.i18n.t("notice.feedMoved", { feed: this.feedName(sub), column: label }));
  }

  /** フィードを別の列にも入れる（購読は一つのまま） */
  async copyFeed(id: string, key: string, label: string): Promise<void> {
    const sub = this.settings.subscriptions.find((s) => s.id === id);
    if (!sub || !copyFeedTo(sub, key)) return;
    await this.saveAll();
    this.rerender();
    new Notice(this.i18n.t("notice.feedPasted", { feed: this.feedName(sub), column: label }));
  }

  /** 複数の列に入っているフィードを、一つの列からだけ外す */
  async takeFeedOut(id: string, key: string): Promise<void> {
    const sub = this.settings.subscriptions.find((s) => s.id === id);
    if (!sub || !removeFeedFrom(sub, key)) return;
    await this.saveAll();
    this.rerender();
  }

  async removeColumn(key: string): Promise<void> {
    const s = this.settings;
    s.customColumns = s.customColumns.filter((k) => k !== key);
    returnFeedsFrom(s.subscriptions, key);
    s.columnOrder = s.columnOrder.filter((k) => k !== key);
    delete s.columnNames[key];
    await this.saveAll();
    this.rerender();
  }

  /** フィードのタグ（カタログにあればその概念 id、なければ購読の列） */
  feedTags(sub: Subscription): string[] {
    const cat = this.catalogTagsByUrl();
    return cat.get(sub.url) ?? (sub.group ? [sub.group] : []);
  }

  private tagsByUrl: { catalog: Catalog; searchOnly: Catalog; map: Map<string, string[]> } | null = null;
  private catalogTagsByUrl(): Map<string, string[]> {
    const catalog = this.catalog();
    const searchOnly = this.searchOnly();
    if (this.tagsByUrl?.catalog !== catalog || this.tagsByUrl.searchOnly !== searchOnly)
      this.tagsByUrl = { catalog, searchOnly, map: new Map([...searchOnly.feeds, ...catalog.feeds].map((f) => [f.url, f.tags])) };
    return this.tagsByUrl.map;
  }

  private closedOf: { catalog: Catalog; searchOnly: Catalog; pages: ClosedPages } | null = null;
  /** カタログで「ページを読まない」としたフィードとサイト */
  private closedPages(): ClosedPages {
    const catalog = this.catalog();
    const searchOnly = this.searchOnly();
    if (this.closedOf?.catalog !== catalog || this.closedOf.searchOnly !== searchOnly)
      this.closedOf = { catalog, searchOnly, pages: new ClosedPages([...catalog.feeds, ...searchOnly.feeds]) };
    return this.closedOf.pages;
  }

  private subscribedUrls(): Set<string> {
    return new Set(this.settings.subscriptions.map((s) => s.url));
  }

  isSubscribed(url: string): boolean {
    return this.settings.subscriptions.some((s) => s.url === url);
  }

  /** フィードを追加する画面の検索：読む言語と国のものを上にして、カタログから探す */
  searchCatalog(query: string): SearchHit[] {
    const s = this.settings;
    const catalog = this.catalog();
    return searchCatalog({ ...catalog, feeds: [...catalog.feeds, ...this.searchOnly().feeds] }, query, { languages: s.languages, languageLead: s.languageLead, regions: s.regions, limit: 40 });
  }

  /** フィードを追加する画面で、何も入れていないときのおすすめ（関心のタグに合うもの） */
  suggestForSearch(): SearchHit[] {
    const s = this.settings;
    return suggestFeeds(this.catalog(), s.interestTags, {
      languages: s.languages,
      languageLead: s.languageLead,
      regions: s.regions,
      limit: 20,
      exclude: new Set(s.dismissedFeeds),
    }).map((x) => ({ feed: x.feed, score: x.score, concept: x.concept }));
  }

  /** 検索から購読する。自分で選んだフィードなので、言語や国を変えても自動では外さない */
  async subscribeFromSearch(feed: CatalogFeed, concept: string): Promise<void> {
    if (this.isSubscribed(feed.url)) return;
    const sub = this.subFromCatalog(feed, "", concept);
    delete sub.fromTag;
    this.settings.subscriptions.push(sub);
    this.settings.dismissedFeeds = this.settings.dismissedFeeds.filter((u) => u !== feed.url);
    await this.saveAll();
    this.rerender();
    void this.refreshSubs([sub], false);
  }

  async unsubscribeUrl(url: string): Promise<void> {
    const sub = this.settings.subscriptions.find((s) => s.url === url);
    if (sub) await this.unsubscribe(sub.id);
  }

  openSuggestions(): void {
    const s = this.settings;
    const list = suggestFeeds(this.catalog(), s.interestTags, {
      languages: s.languages,
      languageLead: s.languageLead,
      regions: s.regions,
      limit: Math.max(6, s.interestTags.length * s.feedsPerTag * 2),
      exclude: new Set([...this.subscribedUrls(), ...s.dismissedFeeds]),
    });
    new SuggestModal(this.app, this, list).open();
  }

  private currentArticle(v: ReaderView): ArticleMeta | undefined {
    const m = v.articleModal;
    return m ? this.store.get(m.path) : v.selected();
  }

  /** 元の記事を、設定で選んだ先（Web ビューアか既定のブラウザ）で開く */
  openOriginal(a: ArticleMeta | undefined): void {
    if (!a?.url) return;
    this.rank.log(a.path, "original");
    const want = isExternalSite(a.url, this.settings.externalSites) ? "external" : this.settings.openOriginalIn;
    if (want !== "external" && webViewerOn(this.app)) this.web.expect(a.url);
    const opened = openUrl(this.app, a.url, want, (leaf) => this.web.opened(leaf));
    if (opened === "internal") {
      // 新しいタブが記事のポップアップに隠れないように閉じる
      for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE)) if (leaf.view instanceof ReaderView) leaf.view.articleModal?.close();
    } else if (want === "internal") new Notice(this.i18n.t("notice.viewerOff", { plugin: webViewerName(this.app) }), 8000);
  }

  /**
   * 元の記事をそのまま埋め込んだノートを、記事のノートの隣に作って開く（「題 (元の記事).md」）。
   * もう作ってあれば、それを開く。埋め込みを断るサイトもあるので、ノートには元の記事へのリンクも置く
   */
  async makeOriginalNote(a: ArticleMeta | undefined): Promise<void> {
    if (!a?.url || !/^https?:\/\//i.test(a.url)) return;
    const { t } = this.i18n;
    const slash = a.path.lastIndexOf("/");
    const dir = slash < 0 ? "" : a.path.slice(0, slash);
    const base = a.path.slice(slash + 1).replace(/\.md$/, "");
    const path = normalizePath(`${dir ? dir + "/" : ""}${base} (${safeName(t("original.suffix"), 40)}).md`);
    let file = this.app.vault.getFileByPath(path);
    const made = !file;
    if (!file) file = await this.app.vault.create(path, originalNote({ url: a.url, title: a.title, path: a.path }, t("popup.original")));
    this.rank.log(a.path, "original");
    // 新しいタブが記事のポップアップに隠れないように閉じる
    for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE)) if (leaf.view instanceof ReaderView) leaf.view.articleModal?.close();
    await this.app.workspace.getLeaf("tab").openFile(file);
    if (made) new Notice(t("notice.originalNote", { name: file.basename }));
  }

  /** Web ビューアでは認証を通らないサイトを、外部ブラウザで開くよう勧める。押したら、そのサイトは次からも外部ブラウザで開く */
  offerExternal(url: string, sites: string[], done: () => void): Notice {
    const { t } = this.i18n;
    const notice = new Notice(
      createFragment((f) => {
        f.createDiv({ text: t("web.blocked", { site: sites.join(", "), plugin: webViewerName(this.app) }) });
        f.createEl("button", { cls: "mod-cta feedian-notice-btn", text: t("web.blockedOpen") }).addEventListener("click", () => {
          this.settings.externalSites = [...new Set([...this.settings.externalSites, ...sites])];
          void this.saveAll();
          openUrl(this.app, url, "external");
          done();
        });
      }),
      0,
    );
    return notice;
  }

  private webConsent: Promise<boolean> | null = null;

  /**
   * 元の記事を自動で訳してよいか。最初の1回だけ確認し、答えを覚える（「自動では訳さない」なら設定もオフにする）。
   * 答えずに閉じたときは、今回は訳さず、次に開いたときにもう一度確認する
   */
  confirmWebTranslate(): Promise<boolean> {
    if (this.data.webTranslateOk) return Promise.resolve(true);
    const { t } = this.i18n;
    return (this.webConsent ??= new Promise<boolean>((resolve) => {
      new WebTranslateModal(this.app, {
        title: t("web.askTitle"),
        body: t("web.askBody", { setting: t("settings.autoOriginal") }),
        yes: t("web.askYes"),
        no: t("web.askNo"),
        onAnswer: (answer) => {
          this.webConsent = null;
          if (answer === true) this.data.webTranslateOk = true;
          if (answer === false) this.settings.translation.autoOriginal = false;
          if (answer !== null) void this.saveAll();
          resolve(answer === true);
        },
      }).open();
    }));
  }

  async toggleSaved(a: ArticleMeta | undefined): Promise<void> {
    if (!a) return;
    this.rank.log(a.path, a.saved ? "unsave" : "save");
    await this.store.setFlag(a.path, "saved", !a.saved);
    new Notice(this.i18n.t(a.saved ? "notice.savedOn" : "notice.savedOff"), 1500);
  }

  /** 評価を付ける。同じ評価をもう一度付けると取り消す */
  async rate(a: ArticleMeta | undefined, value: Rating): Promise<void> {
    if (!a) return;
    const next = a.rating === value ? undefined : value;
    this.rank.log(a.path, next ?? "unrate");
    await this.store.setRating(a.path, next);
    // 評価が何に使われるかの説明は、最初の1回だけ出す。あとはカードとボタンの表示で分かる
    if (next && !this.data.ratingHintShown) {
      this.data.ratingHintShown = true;
      new Notice(this.i18n.t(next === "good" ? "notice.goodOn" : "notice.badOn"), 4000);
      await this.saveAll();
    }
  }

  async toggleRead(a: ArticleMeta | undefined): Promise<void> {
    if (!a) return;
    await this.store.setFlag(a.path, "read", !a.read);
    new Notice(this.i18n.t(a.read ? "notice.readOn" : "notice.readOff"), 1500);
  }

  /** 並んでいる記事をすべて既読にする（Feedly の Shift+A）。間違えて押しても戻せるよう、知らせに「元に戻す」を付ける */
  async markAllRead(list: ArticleMeta[]): Promise<void> {
    const { t } = this.i18n;
    const paths = [...new Set(list.filter((a) => !a.read).map((a) => a.path))];
    if (!paths.length) {
      new Notice(t("notice.noneUnread"), 2000);
      return;
    }
    await this.store.setFlags(paths, "read", true);
    this.undoNotice(t("notice.allRead", { count: String(paths.length) }), () => this.store.setFlags(paths, "read", false));
  }

  /** 記事を既読にして、列から外す（Feedly の X）。元に戻せる */
  async hideArticle(a: ArticleMeta | undefined): Promise<void> {
    if (!a) return;
    const wasRead = a.read;
    if (!wasRead) await this.store.setFlag(a.path, "read", true);
    await this.store.setFlag(a.path, "hidden", true);
    this.undoNotice(this.i18n.t("notice.hidden"), async () => {
      await this.store.setFlag(a.path, "hidden", false);
      if (!wasRead) await this.store.setFlag(a.path, "read", false);
    });
  }

  // ---- 記事について AI に聞く ----

  /** 記事について聞くのに使える AI（この端末で動くもの・設定が済んだもの）。順は auto で選ぶ順 */
  askEngines(): AskEngineId[] {
    const tr = this.settings.translation;
    const list: AskEngineId[] = [];
    if (aiAvailable() && findClaude(tr.claudePath)) list.push("claude");
    if (aiAvailable() && findCodex(tr.codexPath)) list.push("codex");
    if (gatewayReady({ url: tr.gatewayUrl, model: this.askModel("gateway") })) list.push("gateway");
    if (localReady({ url: tr.localUrl, model: this.askModel("local") })) list.push("local");
    return list;
  }

  /** いま使う AI（設定の AI が使えなければ、使えるものの最初）。使えるものが無ければ null */
  askEngine(): AskEngineId | null {
    const list = this.askEngines();
    const want = this.settings.ask.engine;
    return want !== "auto" && list.includes(want) ? want : (list[0] ?? null);
  }

  /** その AI のモデル。空ならその AI の既定（ゲートウェイとローカルは翻訳の設定のモデル） */
  askModel(e: AskEngineId): string {
    const m = this.settings.ask.models[e]?.trim() ?? "";
    if (m) return m;
    if (e === "gateway") return this.settings.translation.gatewayModel.trim();
    if (e === "local") return this.settings.translation.localModel.trim();
    return "";
  }

  /** AI の名前（設定と、ノートに残す「答えた AI」に使う） */
  askEngineName(e: AskEngineId): string {
    const { t } = this.i18n;
    return e === "claude" ? "Claude Code" : e === "codex" ? "Codex" : e === "gateway" ? t("settings.providerGateway") : t("ask.local");
  }

  /** ポップアップの欄で変えたものも、設定として残す */
  async setAsk(change: { engine?: AskEngineId; model?: string; effort?: string }): Promise<void> {
    const a = this.settings.ask;
    if (change.engine) a.engine = change.engine;
    const e = change.engine ?? this.askEngine();
    if (e && change.model !== undefined) a.models[e] = change.model;
    if (e && change.effort !== undefined) a.efforts[e] = change.effort;
    await this.saveAll();
  }

  /**
   * 記事について一度聞く。history はこの記事についての前のやりとり。答え（Markdown）と、答えた AI の名前（モデルつき）を返す。
   * 本文は原文（訳文ではない）。要約しかない記事でも、ポップアップが取った全文がノートにあればそれを使う
   */
  async askArticle(path: string, history: AskTurn[], question: string, webSearch: boolean, signal?: AbortSignal): Promise<{ answer: string; label: string }> {
    const engine = this.askEngine();
    if (!engine) throw new Error(this.i18n.t("ask.noEngine"));
    const meta = this.store.get(path);
    if (!meta) throw new Error("Feedian: article not found");
    const { body } = await this.store.readBody(path);
    const tr = this.settings.translation;
    const model = this.askModel(engine);
    const effort = this.settings.ask.efforts[engine] ?? "";
    const web = webSearch && engine !== "local";
    const answer = await askAI(engine, {
      system: askSystemPrompt(this.translateTarget(), web),
      input: askInput({ title: meta.title, feed: this.feedNameOf(meta), url: meta.url, published: meta.published, body: body || meta.summary }, history, question),
      webSearch: web,
      signal,
      claude: { path: tr.claudePath, model, effort },
      codex: { path: tr.codexPath, model, effort },
      gateway: { url: tr.gatewayUrl, key: tr.gatewayKey, model, effort },
      local: { url: tr.localUrl, key: tr.localKey, model, urgent: true },
    });
    if (!answer) throw new Error(this.i18n.t("ask.empty"));
    return { answer, label: [this.askEngineName(engine), model].filter(Boolean).join(" · ") };
  }

  /** 質問と答えを、記事のノートの「AI に聞いたこと」の欄に書き足す */
  async saveAsk(path: string, turn: AskTurn, label: string): Promise<boolean> {
    const { locale, dateStyle, t } = this.i18n;
    return this.store.appendAsk(path, askNoteEntry(turn, label, formatDateTime(Date.now(), locale, dateStyle)), t("ask.noteHeading"));
  }

  /** 「元に戻す」ボタンの付いた知らせ（押すまで数秒残す） */
  private undoNotice(text: string, undo: () => Promise<void>): void {
    let btn!: HTMLButtonElement;
    const frag = createFragment((f) => {
      f.createSpan({ text });
      btn = f.createEl("button", { cls: "feedian-undo", text: this.i18n.t("notice.undo") });
    });
    const notice = new Notice(frag, 8000);
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      notice.hide();
      void undo();
    });
  }

  // ---- 購読 ----

  private async fetchText(url: string, sub?: Subscription, timeout = FETCH_TIMEOUT): Promise<{ status: number; text: string; etag?: string; lastModified?: string }> {
    const headers: Record<string, string> = {};
    if (sub?.etag) headers["If-None-Match"] = sub.etag;
    if (sub?.lastModified) headers["If-Modified-Since"] = sub.lastModified;
    const res = await withTimeout(requestUrl({ url, headers, throw: false }), timeout);
    const h = Object.fromEntries(Object.entries(res.headers).map(([k, v]) => [k.toLowerCase(), v]));
    return { status: res.status, text: res.status === 200 ? responseText(res) : "", etag: h["etag"], lastModified: h["last-modified"] };
  }

  /** キーワードのニュースの、言語と市場（検索語の文字と、読む言語・国から） */
  newsTarget(query: string): { lang: string; market: string } {
    const lang = newsLanguage(query, detectLanguage(query), this.settings.languages, this.uiContentLang);
    return { lang, market: newsMarket(lang, this.settings.regions) };
  }

  /**
   * キーワードのニュースを購読する（Bing ニュースの検索結果の RSS）。
   * 列は group（なければ、検索語が語彙にあればその分野、なければ検索語）
   */
  async subscribeNews(query: string, group?: string, opts: AddOptions = {}): Promise<boolean> {
    const q = query.trim();
    if (!q) return false;
    const { market } = this.newsTarget(q);
    return this.addFeed(newsFeedUrl(q, market), group ?? this.groupForQuery(q), this.i18n.t("news.feedTitle", { query: q }), opts);
  }

  async addFeed(input: string, group: string, title?: string, opts: AddOptions = {}): Promise<boolean> {
    const { t } = this.i18n;
    const fail = (text: string) => {
      if (!opts.quiet) new Notice(text);
      return false;
    };
    const xs = parseXSource(input);
    if (xs) return this.addX(xs, group);
    let url = youtubeFeedUrl(input) ?? input;
    try {
      let res = await this.fetchText(url);
      // ショートを除いた再生リストが無いチャンネルは、チャンネルの通常のフィードに戻す
      const uploads = /playlist_id=UULF([\w-]{22})$/.exec(url);
      if (res.status >= 400 && uploads) {
        url = `https://www.youtube.com/feeds/videos.xml?channel_id=UC${uploads[1]}`;
        res = await this.fetchText(url);
      }
      // サイトが自動の読み込みを断ったとき：ニュースの検索で、そのサイトの新しい記事を購読する
      if (res.status >= 400 && url === input && BLOCKED_STATUS.has(res.status)) return this.addSite(url, group, true, opts);
      if (res.status >= 400) throw new Error(`HTTP ${res.status}`);
      let parsed: ParsedFeed | null = null;
      try {
        parsed = parseFeed(res.text, url);
      } catch {
        // ページが示すフィード。無ければ（記事のページなど）、サイトのトップページとよくある場所を探す
        const found = discoverFeeds(res.text, url);
        if (!found.length) found.push(...(await this.guessFeeds(url)));
        // フィードの無いサイト：サイトマップ・ページのリンク・ニュースの検索で、更新を記事として購読する
        if (!found.length) return this.addSite(url, group, false, opts);
        url = found[0] ?? url;
        res = await this.fetchText(url);
        parsed = parseFeed(res.text, url);
      }
      // YouTube のチャンネル（@ハンドルのページから見つけたものなど）は、ショートとライブを除いた再生リストにする
      const noShorts = youtubeNoShorts(url);
      if (noShorts) {
        const alt = await this.fetchText(noShorts).catch(() => null);
        if (alt && alt.status === 200) {
          try {
            parsed = parseFeed(alt.text, noShorts);
            url = noShorts;
          } catch {
            // 再生リストが読めなければ、チャンネルのフィードのまま
          }
        }
      }
      if (this.subscribedUrls().has(url)) {
        this.reportExisting(url, opts);
        new Notice(t("notice.alreadySubscribed", { title: parsed.title || new URL(url).hostname }));
        return true;
      }
      const avg = parsed.items.reduce((n, it) => n + htmlToText(it.html).length, 0) / Math.max(1, parsed.items.length);
      const sub: Subscription = {
        id: newId(),
        url,
        title: title || parsed.title || new URL(url).hostname,
        siteUrl: parsed.siteUrl ?? undefined,
        lang: normalizeLang(parsed.language),
        kind: parsed.items.some((i) => i.videoId) ? "video" : "article",
        group,
        fulltext: avg >= 1200 || parsed.items.some((i) => i.videoId) ? "feed" : "page",
      };
      this.settings.subscriptions.push(sub);
      this.settings.dismissedFeeds = this.settings.dismissedFeeds.filter((u) => u !== url);
      await this.saveAll();
      new Notice(t("notice.feedAdded", { title: sub.title }));
      await this.ingest(sub, parsed);
      await this.saveAll();
      this.rerender();
      opts.onAdded?.(sub);
      return true;
    } catch (e) {
      return fail(t("notice.feedFailed", { error: e instanceof Error ? e.message : String(e) }));
    }
  }

  /**
   * フィードの無いサイトの更新を購読する。順に：サイトマップ → ページの記事のリンク → ニュースの検索（Google と Bing の site: 検索）。
   * blocked：サイトが自動の読み込みを断った（ニュースの検索だけを試す。断られたページを読みに行かない）
   */
  private async addSite(pageUrl: string, group: string, blocked: boolean, opts: AddOptions = {}): Promise<boolean> {
    const { t } = this.i18n;
    const fail = (text: string) => {
      if (!opts.quiet) new Notice(text);
      return false;
    };
    let origin = "";
    let host = "";
    // 別の名前のドメインから転送されるサイトは、本来のドメインで探す（ニュースの検索は本来のドメインでしか見つからない）
    pageUrl = await finalUrl(pageUrl);
    try {
      const u = new URL(pageUrl);
      origin = u.origin;
      host = u.hostname.replace(/^www\./, "");
    } catch {
      return fail(t("notice.noFeedFound"));
    }
    let found: { url: string; watch: WatchMode; title: string } | null = null;
    if (!blocked) {
      const home = await this.fetchText(origin + "/").catch(() => null);
      if (home && BLOCKED_STATUS.has(home.status)) blocked = true;
      const homeHtml = home?.status === 200 ? home.text : "";
      const name = homeHtml ? pageMeta(homeHtml, origin + "/").siteName || (/<title[^>]*>([^<]*)/i.exec(homeHtml)?.[1] ?? "").trim() : "";
      if (!blocked) {
        const sitemap = await this.findSitemap(origin);
        if (sitemap) found = { url: sitemap, watch: "sitemap", title: name };
      }
      // サイトマップが無ければ：貼ったページ（無ければトップページ）に並ぶ記事のリンク。3件のうち2件以上が記事のページなら使う
      for (const page of blocked || found ? [] : [...new Set([pageUrl, origin + "/"])]) {
        const html = page === origin + "/" ? homeHtml : await this.pageHtml(page);
        const links = html ? articleLinks(html, page) : [];
        if (links.length < 3) continue;
        const checks = await Promise.all(links.slice(0, 3).map(async (l) => pageMeta(await this.pageHtml(l), l).isArticle));
        if (checks.filter(Boolean).length >= 2) {
          found = { url: page, watch: "page", title: name };
          break;
        }
      }
    }
    if (!found) {
      // 読む言語の市場で順に探し、記事がいちばん多く見つかったものにする（英語のサイトは英語の市場でないと出ないことがある）
      let best = { url: "", n: 0, source: "" };
      for (const lang of [...new Set([...this.settings.languages, "en"])].slice(0, 4)) {
        const url = googleNewsSiteUrl(host, newsMarket(lang, this.settings.regions));
        if (url === best.url) continue;
        const res = await this.fetchText(url, undefined, LOOKUP_TIMEOUT * 2).catch(() => null);
        if (!res) break; // Google につながらない
        if (res.status !== 200) continue;
        try {
          const n = parseFeed(res.text, url).items.length;
          if (n > best.n) best = { url, n, source: googleSourceName(res.text) };
        } catch {
          // 次の市場を試す
        }
        if (best.n >= 50) break;
      }
      if (best.n) found = { url: best.url, watch: "news", title: best.source };
    }
    if (!found) {
      return fail(t("notice.noFeedFound"));
    }
    if (this.subscribedUrls().has(found.url)) {
      this.reportExisting(found.url, opts);
      new Notice(t("notice.alreadySubscribed", { title: found.title || host }));
      return true;
    }
    const sub: Subscription = {
      id: newId(),
      url: found.url,
      title: found.title || host,
      siteUrl: origin,
      kind: "article",
      group,
      // 自動の読み込みを断るサイトは、全文も読めない
      fulltext: blocked ? "none" : "page",
      watch: found.watch,
    };
    let parsed: ParsedFeed;
    try {
      parsed = await this.fetchWatched(sub);
    } catch (e) {
      return fail(t("notice.feedFailed", { error: e instanceof Error ? e.message : String(e) }));
    }
    this.settings.subscriptions.push(sub);
    this.settings.dismissedFeeds = this.settings.dismissedFeeds.filter((u) => u !== sub.url);
    await this.saveAll();
    const how = found.watch === "sitemap" ? "notice.siteViaSitemap" : found.watch === "page" ? "notice.siteViaPage" : "notice.siteViaNews";
    new Notice(t(how, { site: sub.title }), 10000);
    await this.ingest(sub, parsed);
    await this.saveAll();
    this.rerender();
    opts.onAdded?.(sub);
    return true;
  }

  private reportExisting(url: string, opts: AddOptions): void {
    const sub = this.settings.subscriptions.find((s) => s.url === url);
    if (sub) opts.onAdded?.(sub);
  }

  /** サイトマップを探す：日付の付いた記事のページが3件以上あり、いちばん新しいものが90日以内のもの。無ければ "" */
  private async findSitemap(origin: string): Promise<string> {
    const host = new URL(origin).hostname;
    const robots = await this.fetchText(origin + "/robots.txt").catch(() => null);
    for (const url of sitemapCandidates(origin, robots?.status === 200 ? robots.text : "").slice(0, 6)) {
      const entries = await this.readSitemap(url).catch(() => [] as SitemapEntry[]);
      const dates = entries.filter((e) => e.date && articleLikeUrl(e.loc, host)).map((e) => Date.parse(e.date ?? ""));
      const newest = Math.max(...dates.filter((d) => !Number.isNaN(d)));
      if (dates.length >= 3 && Date.now() - newest < 90 * 86400000) return url;
    }
    return "";
  }

  /** サイトマップのページの一覧（索引なら、新しい記事がありそうな子のサイトマップを3つまで読む） */
  private async readSitemap(url: string, depth = 0): Promise<SitemapEntry[]> {
    const res = await this.fetchText(url);
    if (res.status !== 200) return [];
    const sm = parseSitemap(res.text);
    if (!sm) return [];
    if (sm.sitemaps.length && depth === 0) {
      const lists = await Promise.all(pickChildSitemaps(sm.sitemaps).map((u) => this.readSitemap(u, 1).catch(() => [] as SitemapEntry[])));
      return lists.flat();
    }
    return sm.urls;
  }

  /** フィードの無いサイトの、新しい記事（記事のページは、まだ取り込んでいないものだけを読みに行く） */
  private async fetchWatched(sub: Subscription): Promise<ParsedFeed> {
    const host = this.siteHost(sub).replace(/^www\./, "");
    const seen = (guid: string) => !!this.data.seen[`${sub.id}|${guid}`];
    const markSeen = (guid: string) => (this.data.seen[`${sub.id}|${guid}`] = Date.now());
    const feed = (items: ParsedItem[]): ParsedFeed => ({ title: sub.title, siteUrl: sub.siteUrl ?? null, language: null, items });
    if (sub.watch === "news") {
      const res = await this.fetchText(sub.url);
      if (res.status >= 400) throw new Error(`HTTP ${res.status}`);
      const google = parseFeed(res.text, sub.url);
      const [lang = "en", country = "US"] = googleNewsMarket(sub.url).split("-");
      const bingUrl = newsFeedUrl(`site:${host}`, newsMarket(lang, [country]));
      const bingRes = await this.fetchText(bingUrl).catch(() => null);
      let bing: ParsedFeed | null = null;
      try {
        bing = bingRes?.status === 200 ? parseFeed(bingRes.text, bingUrl) : null;
      } catch {
        bing = null;
      }
      // 同じ記事が、前に Google か Bing の片方からだけ届いていることがある（識別子が違う）：題で見分ける
      const key = (s: string) => normTitle(s).slice(0, 40);
      const have = new Set(this.store.all().filter((a) => a.subId === sub.id).map((a) => key(a.title)));
      const items = mergeNews(google, googleSourceName(res.text) || sub.title, bing, host).filter((it) => {
        if (seen(it.guid) || !have.has(key(it.title))) return true;
        markSeen(it.guid);
        return false;
      });
      return feed(items);
    }
    const first = !Object.keys(this.data.seen).some((k) => k.startsWith(sub.id + "|"));
    let candidates: { url: string; date: string | null; title: string | null }[];
    if (sub.watch === "sitemap") {
      const iso = (d: string | null) => (d && !Number.isNaN(Date.parse(d)) ? new Date(Date.parse(d)).toISOString() : null);
      candidates = (await this.readSitemap(sub.url))
        .filter((e) => articleLikeUrl(e.loc, host))
        .map((e) => ({ url: e.loc, date: iso(e.date), title: e.title }))
        .sort((a, b) => (b.date ?? "").localeCompare(a.date ?? ""));
      if (!candidates.length) throw new Error("No pages in the sitemap");
    } else {
      const res = await this.fetchText(sub.url);
      if (res.status >= 400) throw new Error(`HTTP ${res.status}`);
      candidates = articleLinks(res.text, sub.url).map((url) => ({ url, date: null, title: null }));
    }
    const fresh = candidates.filter((c) => !seen(c.url));
    const take = fresh.slice(0, first ? FIRST_FETCH_LIMIT : 15);
    // はじめての取得：読まなかった古いページも「見た」ことにする（次から新しいものだけを読む）
    if (first) for (const c of fresh.slice(take.length)) markSeen(c.url);
    const items: ParsedItem[] = [];
    const queue = [...take];
    await Promise.all(
      Array.from({ length: 3 }, async () => {
        for (let c = queue.shift(); c; c = queue.shift()) {
          const html = await this.pageHtml(c.url);
          const m = html ? pageMeta(html, c.url) : null;
          // ページのリンクは記事でないこともあるので、記事のページだけを取り込む
          if (sub.watch === "page" && (!m || !m.isArticle || !m.title)) {
            markSeen(c.url);
            continue;
          }
          const title = m?.title || c.title || titleFromUrl(c.url);
          items.push(pageItem(c.url, { title, description: m?.description ?? "", image: m?.image ?? null, published: m?.published ?? c.date }));
        }
      }),
    );
    return feed(items);
  }

  /** ページにフィードへのリンクが無いとき：サイトのトップページが示すフィード、無ければよくある場所でフィードとして読めるもの */
  private async guessFeeds(pageUrl: string): Promise<string[]> {
    for (const guess of feedGuesses(pageUrl)) {
      try {
        const res = await this.fetchText(guess);
        if (res.status >= 400) continue;
        try {
          parseFeed(res.text, guess);
          return [guess];
        } catch {
          const found = discoverFeeds(res.text, guess);
          if (found.length) return found;
        }
      } catch {
        // 次の場所を試す
      }
    }
    return [];
  }

  /** 貼ったアドレスを購読する（サイトや記事のアドレスなら、そこからフィードを探す）。アドレスでなければ false */
  subscribePasted(text: string): boolean {
    const url = pastedFeedAddress(text);
    if (!url) return false;
    let host = url;
    try {
      host = new URL(url).hostname;
    } catch {
      // そのまま出す
    }
    new Notice(this.i18n.t("notice.lookingForFeed", { site: host }), 3000);
    void this.addFeed(url, "");
    return true;
  }

  /** クリップボードのアドレスを購読する（コマンド） */
  async subscribeClipboard(): Promise<void> {
    let text = "";
    try {
      text = await navigator.clipboard.readText();
    } catch {
      text = "";
    }
    if (!this.subscribePasted(text)) new Notice(this.i18n.t("notice.clipboardNoUrl"));
  }

  private subFromCatalog(f: CatalogFeed, viaTag: string, concept: string): Subscription {
    return {
      id: newId(),
      url: f.url,
      title: f.title,
      siteUrl: f.siteUrl,
      lang: f.lang,
      kind: f.kind,
      group: topField(concept || mainTopic(f.tags)),
      fulltext: f.fulltext,
      fromTag: viaTag,
      ...(f.watch ? { watch: f.watch } : {}),
    };
  }

  /** 読み込むファイルを選ばせる（JSON・CSV・OPML） */
  pickImportFile(): void {
    const input = createEl("input", { type: "file", attr: { accept: ".json,.csv,.opml,.xml,application/json,text/csv,text/x-opml,application/xml,text/xml" } });
    input.addEventListener("change", () => {
      const file = input.files?.[0];
      if (file) void file.text().then((text) => this.importSubscriptions(text));
    });
    input.click();
  }

  /** 購読を JSON・CSV・OPML で書き出す（Vault の直下に日付付きのファイルを作る）。作ったファイルのパスを返す */
  async exportSubscriptions(format: "json" | "csv" | "opml"): Promise<string | null> {
    const { t } = this.i18n;
    const subs = this.settings.subscriptions;
    if (!subs.length) {
      new Notice(t("io.nothing"));
      return null;
    }
    const d = new Date();
    const date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    const base = `Feedian subscriptions ${date}`;
    let path = normalizePath(`${base}.${format}`);
    for (let n = 2; this.app.vault.getAbstractFileByPath(path); n++) path = normalizePath(`${base} ${n}.${format}`);
    // OPML のフォルダ名は、列の表示名にする（ほかのリーダーで読みやすいように）
    const ui = this.uiContentLang;
    const label = (k: string) => this.columnName(k, groupLabel(k, ui, { other: "", video: t("columns.video") }));
    const text = format === "json" ? exportJson(subs, d) : format === "csv" ? exportCsv(subs) : exportOpml(subs, label, d);
    await this.app.vault.create(path, text);
    // OPML には X の購読を入れない
    const count = format === "opml" ? subs.filter((x) => !isXUrl(x.url) && (!x.watch || x.watch === "news")).length : subs.length;
    new Notice(t("io.exported", { count, path }), 6000);
    return path;
  }

  /** いまある列（画面に出る順。ノートとタグの列も含む）。並べ替えていなければ、記事の多い順 */
  private currentColumns(): ColumnName[] {
    const { t } = this.i18n;
    const s = this.settings;
    const ui = this.uiContentLang;
    const groups = new Map(s.subscriptions.map((x) => [x.id, x.group]));
    const count = new Map<string, number>();
    for (const k of [...s.customColumns, ...s.subscriptions.flatMap(columnsOf)]) count.set(k, 0);
    for (const a of this.store.all()) {
      const g = groups.get(a.subId);
      if (g !== undefined && !a.hidden) count.set(g, (count.get(g) ?? 0) + 1);
    }
    const at = (list: string[], k: string) => (list.includes(k) ? list.indexOf(k) : list.length);
    return [...count.keys()]
      .sort((a, b) => at(s.columnOrder, a) - at(s.columnOrder, b) || at(s.customColumns, a) - at(s.customColumns, b) || Number(!a) - Number(!b) || count.get(b)! - count.get(a)!)
      .map((key) => ({ key, label: this.columnName(key, groupLabel(key, ui, { other: t("view.otherGroup"), video: t("columns.video") })) }));
  }

  /**
   * ほかのリーダーのフォルダを列にするか、話題の列に振り分けるかを尋ね、列にするなら list に書き込む。
   * どちらでも同じ結果になるときは尋ねない。答えずに閉じたら false
   */
  private async placeFolders(list: ImportedSub[], order: string[], topicOf: (it: ImportedSub) => string): Promise<boolean> {
    const used = new Set(list.flatMap((it) => it.folders ?? []));
    const folders = order.filter((f) => used.has(f));
    if (!folders.length) return true;
    const columns = this.currentColumns();
    const plan = planFolders(folders, columns.filter((c) => canHoldFeeds(c.key)));
    const keysOf = (it: ImportedSub) => [...new Set((it.folders ?? []).map((f) => plan.keys.get(f) ?? f))];
    const same = (it: ImportedSub) => !it.folders?.length || keysOf(it).join("\n") === [it.group, ...(it.also ?? [])].join("\n");
    if (list.every(same)) return true;
    const answer = await new Promise<"keep" | "sort" | null>((done) => new FoldersModal(this.app, this, folders.length, plan.added.map((c) => c.label), done).open());
    if (!answer) return false;
    if (answer === "sort") return true;
    for (const it of list) {
      const [first, ...rest] = keysOf(it);
      if (first === undefined) continue;
      // 利用者の分け方なので、足した話題の列に記事を取らせない
      it.movedFrom = topicOf(it);
      it.group = first;
      if (rest.length) it.also = rest;
      else delete it.also;
    }
    // 新しい列は、今ある列の後ろに、フォルダの順で並べる
    const now = columns.map((c) => c.key);
    this.settings.columnOrder = [...new Set([...this.settings.columnOrder, ...now.filter((k) => k), ...plan.added.map((c) => c.key)])];
    return true;
  }

  /** 購読を JSON・CSV・OPML から読み込む。購読済みの URL は飛ばす。追加した分は、すぐに取得する */
  async importSubscriptions(text: string): Promise<{ added: number; skipped: number }> {
    const { t } = this.i18n;
    let list: ImportedSub[];
    let folders: string[];
    try {
      ({ subs: list, folders } = parseImportFile(text));
    } catch (e) {
      new Notice(t("io.failed", { error: e instanceof Error ? e.message : String(e) }));
      return { added: 0, skipped: 0 };
    }
    const have = this.subscribedUrls();
    const added: Subscription[] = [];
    // 列が分からなければ、カタログにあるフィードはその分野の列にする
    const topicOf = (it: ImportedSub) => it.group || topField(mainTopic(this.catalogTagsByUrl().get(it.url) ?? []));
    // 購読済みのフィードは、今ある列から動かさない
    if (!(await this.placeFolders(list.filter((it) => !have.has(it.url)), folders, topicOf))) return { added: 0, skipped: 0 };
    for (const it of list) {
      if (have.has(it.url)) continue;
      const lang = normalizeLang(it.lang);
      const sub: Subscription = {
        id: newId(),
        url: it.url,
        title: it.title || new URL(it.url).hostname,
        ...(it.siteUrl ? { siteUrl: it.siteUrl } : {}),
        ...(lang ? { lang } : {}),
        kind: it.kind,
        group: topicOf(it),
        ...(it.movedFrom !== undefined ? { movedFrom: it.movedFrom } : {}),
        ...(it.fulltext ? { fulltext: it.fulltext } : {}),
        ...(it.watch ? { watch: it.watch } : {}),
        ...(it.also ? { also: it.also } : {}),
      };
      this.settings.subscriptions.push(sub);
      this.settings.dismissedFeeds = this.settings.dismissedFeeds.filter((u) => u !== it.url);
      have.add(sub.url);
      added.push(sub);
    }
    const skipped = list.length - added.length;
    new Notice(list.length ? t("io.imported", { added: added.length, skipped }) : t("io.none"), 6000);
    if (added.length) {
      await this.saveAll();
      this.rerender();
      void this.refreshSubs(added, false);
    }
    return { added: added.length, skipped };
  }

  async subscribeCatalog(list: Suggestion[]): Promise<number> {
    const have = this.subscribedUrls();
    const added: Subscription[] = [];
    for (const s of list) {
      if (have.has(s.feed.url)) continue;
      const sub = this.subFromCatalog(s.feed, s.viaTag, s.concept);
      this.settings.subscriptions.push(sub);
      have.add(sub.url);
      added.push(sub);
    }
    if (!added.length) return 0;
    await this.saveAll();
    this.rerender();
    void this.refreshSubs(added, false);
    return added.length;
  }

  /**
   * 関心のタグに合わせて、カタログから自動で購読する。件数は平均で feedsPerTag 件で、前のタグほど多く配る（tagQuotas）。
   * 前のタグから順に選ぶので、同じフィードが複数のタグに合うときも前のタグのものになる。
   */
  async autoRegister(notify: boolean): Promise<void> {
    const s = this.settings;
    if (!s.autoRegister || !s.interestTags.length) return;
    const picks: Suggestion[] = [];
    const exclude = new Set([...this.subscribedUrls(), ...s.dismissedFeeds]);
    const quotas = tagQuotas(s.interestTags.length, s.feedsPerTag);
    for (const [rank, tag] of s.interestTags.entries()) {
      // 1文字のラテン文字（"A" など）は、どの話題にも当たらず、無関係なフィードを拾うだけなので使わない
      if (/^[\p{Script=Latin}\d]$/u.test(normalizeTerm(tag))) continue;
      const have = s.subscriptions.filter((x) => x.fromTag === tag).length;
      const need = (quotas[rank] ?? s.feedsPerTag) - have;
      if (need <= 0) continue;
      const list = suggestFeeds(this.catalog(), [tag], { languages: s.languages, languageLead: s.languageLead, regions: s.regions, limit: need, exclude });
      for (const p of list) {
        exclude.add(p.feed.url);
        picks.push(p);
      }
    }
    const n = await this.subscribeCatalog(picks);
    if (n) new Notice(this.i18n.t("notice.autoRegistered", { count: n }));
    else if (notify) this.rerender();
  }

  /**
   * 関心のタグを変える（リーダーの上の欄から）。カンマ・読点・改行で区切り、空白は区切らない（classical music は 1 つ）。
   * 大文字小文字・空白・ハイフンだけが違うものは同じタグとみなし、先に入れた方を残す。変わったら購読に反映する
   */
  async setInterestTags(text: string): Promise<void> {
    const seen = new Set<string>();
    const tags: string[] = [];
    for (const raw of text.split(/[,、，\n]/)) {
      const tag = raw.trim().replace(/\s+/g, " ");
      const key = normalizeTerm(tag);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      tags.push(tag);
    }
    const s = this.settings;
    if (tags.join("\n") === s.interestTags.join("\n")) return;
    s.interestTags = tags;
    await this.saveAll();
    await this.applyLocalePrefs();
  }

  /** 言語と国・地域を変える（言語と国・地域の画面から） */
  async setLocalePrefs(languages: string[], languageLead: number, regions: string[]): Promise<void> {
    this.settings.languages = [...new Set(languages)];
    this.settings.languageLead = clampLead(languageLead);
    this.settings.regions = [...new Set(regions)];
    this.settings.localeConfirmed = true;
    await this.saveAll();
    await this.applyLocalePrefs();
  }

  /**
   * 言語・国・地域・タグの変更を購読に反映する。
   * カタログから自動で購読したフィードのうち、もう選んでいない言語のもの、
   * 国ごとに違う分野で選んでいない国のものを外し（利用者が自分で足したフィードは触らない）、足りない分を購読し直す。
   */
  async applyLocalePrefs(): Promise<void> {
    const s = this.settings;
    const langs = new Set(s.languages);
    const byUrl = new Map(this.catalog().feeds.map((f) => [f.url, f]));
    // 消したタグから自動で購読したフィードは、やめる（タグを消せば、その列も消える）。「要らない」とは記録しない
    const tagKeys = new Set(s.interestTags.map(normalizeTerm));
    const beforeTags = s.subscriptions.length;
    s.subscriptions = s.subscriptions.filter((sub) => !sub.fromTag || tagKeys.has(normalizeTerm(sub.fromTag)));
    const tagRemoved = beforeTags - s.subscriptions.length;
    if (tagRemoved) new Notice(this.i18n.t("notice.tagRemoved", { count: tagRemoved }));
    const before = s.subscriptions.length;
    s.subscriptions = s.subscriptions.filter((sub) => {
      if (!sub.fromTag) return true;
      const f = byUrl.get(sub.url);
      if (!f) return true;
      if (!langs.has(f.lang)) return false;
      const regional = f.tags.some((t) => REGIONAL_FIELDS.has(topField(t)));
      return !(regional && f.region && s.regions.length && !s.regions.includes(f.region));
    });
    const removed = before - s.subscriptions.length;
    if (removed) new Notice(this.i18n.t("notice.localeRemoved", { count: removed }));
    if (removed || tagRemoved) await this.saveAll();
    await this.autoRegister(true);
    this.rerender();
    this.scheduleRank();
  }

  /** Obsidian の設定画面を、Feedian のページで開く */
  openSettings(): void {
    // app.setting は公開の型にないが、プラグインの設定を開く定番の方法（なければ何もしない）
    const setting = (this.app as unknown as { setting?: { open: () => void; openTabById: (id: string) => void } }).setting;
    if (!setting) return;
    setting.open();
    setting.openTabById(this.manifest.id);
  }

  /** 設定の「購読」の欄を開く（Feedly の G O「フィードの整理」） */
  openSubscriptionSettings(): void {
    this.openSettings();
    const heading = this.i18n.t("settings.subscriptions");
    // 設定の画面は開いたあとで描かれるので、次の描画を待って見出しを探す
    window.setTimeout(() => {
      const names = activeDocument.querySelectorAll<HTMLElement>(".modal.mod-settings .setting-item-heading .setting-item-name, .modal.mod-settings .setting-group-heading, .modal.mod-settings .setting-item-heading");
      const el = [...names].find((n) => n.textContent?.trim() === heading);
      el?.scrollIntoView({ block: "start" });
    }, 100);
  }

  /** コマンドのいまのホットキー（無ければ ""）。id は "feedian:" を除いたもの */
  hotkeyOf(id: string): string {
    const hm = (this.app as unknown as { hotkeyManager?: { printHotkeyForCommand?: (id: string) => string } }).hotkeyManager;
    return hm?.printHotkeyForCommand?.(`${this.manifest.id}:${id}`) ?? "";
  }

  /** Feedian のコマンド（id は "feedian:" を除いたもの）と、いまのホットキー（無ければ ""） */
  commandList(): { id: string; name: string; hotkey: string }[] {
    // app.commands と app.hotkeyManager は公開の型にない（無ければ空の一覧）
    const app = this.app as unknown as { commands?: { commands: Record<string, { id: string; name: string }> } };
    const prefix = this.manifest.id + ":";
    return Object.values(app.commands?.commands ?? {})
      .filter((c) => c.id.startsWith(prefix))
      .map((c) => ({
        id: c.id.slice(prefix.length),
        name: c.name.replace(/^Feedian: /, ""),
        hotkey: this.hotkeyOf(c.id.slice(prefix.length)),
      }));
  }

  /** Obsidian の「ホットキー」を、Feedian のコマンドだけ（query があればその名前）に絞って開く */
  openHotkeys(query = "Feedian"): void {
    // app.setting とホットキーの画面の検索欄は公開の型にない（無ければ、ホットキーの画面を開くだけにする）
    type HotkeysTab = { searchComponent?: { setValue: (v: string) => void; inputEl?: HTMLInputElement }; updateHotkeyVisibility?: () => void };
    const setting = (this.app as unknown as { setting?: { open: () => void; openTabById: (id: string) => HotkeysTab | undefined; activeTab?: HotkeysTab } }).setting;
    if (!setting) return;
    setting.open();
    const tab = setting.openTabById("hotkeys") ?? setting.activeTab;
    const search = tab?.searchComponent;
    if (!search) return;
    search.setValue(query);
    if (tab.updateHotkeyVisibility) tab.updateHotkeyVisibility();
    else search.inputEl?.dispatchEvent(new Event("input"));
  }

  /** 言語と国・地域の画面を開く */
  openLocale(first = false): void {
    new LocaleModal(this, first).open();
  }

  async unsubscribe(id: string): Promise<void> {
    const sub = this.settings.subscriptions.find((s) => s.id === id);
    if (!sub) return;
    this.settings.subscriptions = this.settings.subscriptions.filter((s) => s.id !== id);
    if (this.catalog().feeds.some((f) => f.url === sub.url) && !this.settings.dismissedFeeds.includes(sub.url)) {
      this.settings.dismissedFeeds.push(sub.url);
    }
    await this.saveAll();
    this.rerender();
  }

  // ---- 取得 ----

  async refreshAll(manual: boolean): Promise<void> {
    const now = Date.now();
    // X はリアルタイム性が大事なので、ふつうのフィードとは別の（短い）間隔にする。ホームとアカウントは新しい投稿だけを読むので、短くしても費用はほぼ増えない。リストは読み直すので、下限がある
    const every = (s: Subscription) => (manual ? 0 : isXUrl(s.url) ? xMinutes(s.url, this.settings.x.refreshMinutes) : this.settings.refreshMinutes);
    // 月の費用の上限に達したら、手動の更新でも X は読まない
    const over = this.xOverLimit();
    if (over && manual && this.settings.subscriptions.some((s) => isXUrl(s.url))) new Notice(this.xLimitText(), 15_000);
    const waiting = (s: Subscription) => isXUrl(s.url) && (over || (!manual && now < (this.xRefusals.get(s.id)?.until ?? 0)));
    const due = this.settings.subscriptions.filter((s) => isDue(s.lastFetched, every(s), now) && !waiting(s));
    if (!due.length) return;
    await this.updateCatalog();
    await this.refreshSubs(due, manual, now);
  }

  /** started：取得を始めた時刻。次の取得までの間隔はここから数える（終わった時刻から数えると、通信の時間のぶん次の見回りに間に合わず、1回飛ぶ） */
  private async refreshSubs(subs: Subscription[], manual: boolean, started = Date.now()): Promise<void> {
    if (this.refreshing) return;
    this.refreshing = true;
    let total = 0;
    // X は短い間隔で確かめるので、新しい投稿が無ければ data.json（大きい）を書かない。lastFetched は次に保存するときに一緒に残る
    let changed = manual;
    // X は1分ごとに届くので、自動の取得で X の分だけなら通知を出さない
    let xTotal = 0;
    try {
      const queue = [...subs];
      await Promise.all(
        Array.from({ length: 4 }, async () => {
          while (queue.length) {
            const sub = queue.shift();
            if (!sub) break;
            try {
              if (isXUrl(sub.url)) {
                const before = sub.sinceId;
                const parsed = await this.fetchX(sub);
                sub.lastFetched = started;
                this.xRefusals.delete(sub.id);
                if (parsed.items.length || sub.sinceId !== before || sub.lastError) changed = true;
                const n = await this.ingest(sub, parsed);
                total += n;
                xTotal += n;
                sub.lastError = undefined;
                continue;
              }
              changed = true;
              if (sub.watch) {
                const parsed = await this.fetchWatched(sub);
                sub.lastFetched = started;
                total += await this.ingest(sub, parsed);
                sub.lastError = undefined;
                continue;
              }
              const res = await this.fetchText(sub.url, sub);
              sub.lastFetched = started;
              if (res.status === 304) continue;
              if (res.status >= 400) throw new Error(`HTTP ${res.status}`);
              sub.etag = res.etag;
              sub.lastModified = res.lastModified;
              const parsed = parseFeed(res.text, sub.url);
              if (!sub.lang && parsed.language) sub.lang = normalizeLang(parsed.language);
              total += await this.ingest(sub, parsed);
              sub.lastError = undefined;
            } catch (e) {
              const error = e instanceof Error ? e.message : String(e);
              if (sub.lastError !== error) changed = true;
              sub.lastError = error;
              if (e instanceof XError) {
                const count = (this.xRefusals.get(sub.id)?.count ?? 0) + 1;
                this.xRefusals.set(sub.id, { count, until: waitUntil(count, Date.now(), e.retryAt) });
              }
              console.warn(`Feedian: ${sub.url}`, e);
            }
          }
        }),
      );
      if (this.xMeter().shouldTell(this.settings.x.monthlyLimit, Date.now())) {
        changed = true;
        new Notice(this.xLimitText(), 15_000);
      }
      if (changed) {
        await this.store.prune(this.settings.maxArticles);
        this.trimSeen();
        await this.saveAll();
      }
    } finally {
      this.refreshing = false;
    }
    if (manual || total > xTotal) new Notice(this.i18n.t("notice.refreshed", { count: total }), 2500);
    if (manual || total > 0) this.scheduleRank();
    if (total > 0) void this.fillFromPages();
  }

  // ---- サムネイル ----

  private fillingThumbs = false;
  /** この起動のあいだに、ページを取りに行った記事（失敗しても同じ記事を何度も取りに行かない） */
  private thumbTried = new Set<string>();
  /** サイトのロゴ（ホスト名ごと。"" は見つからなかった） */
  private logoCache = new Map<string, string>();

  /**
   * 画像を実際に読み込んで、表示できるか確かめる（カードと同じく Referer を送らない）。
   * minWidth より小さいもの（アイコンや計測用）は、表示できないものとして扱う
   */
  private canDisplay(url: string, minWidth: number): Promise<boolean> {
    return new Promise((resolve) => {
      const img = new Image();
      img.referrerPolicy = "no-referrer";
      const timer = window.setTimeout(() => done(false), 10_000);
      const done = (ok: boolean) => {
        window.clearTimeout(timer);
        img.onload = img.onerror = null;
        resolve(ok);
      };
      img.onload = () => done(img.naturalWidth >= minWidth);
      img.onerror = () => done(false);
      img.src = url;
    });
  }

  private async pageHtml(url: string): Promise<string> {
    return (await this.fetchPage(url)).html;
  }

  /** 記事のページの HTML（取れなければ ""）。later：つながらない、混んでいるなど、あとで試せば読めるかもしれない */
  private async fetchPage(url: string): Promise<{ html: string; later: boolean }> {
    try {
      const res = await requestUrl({ url, throw: false });
      const type = res.headers["content-type"] ?? res.headers["Content-Type"] ?? "";
      return { html: res.status < 400 && (!type || /html/i.test(type)) ? responseText(res) : "", later: res.status === 429 || res.status >= 500 };
    } catch (e) {
      console.warn(`Feedian: article page ${url}`, e);
      return { html: "", later: true };
    }
  }

  /** ページから画像を探せる記事か（動画と X の投稿は除く。動画はフィードの画像があり、X はページを読めない） */
  private canSearchPage(a: ArticleMeta): boolean {
    return !!a.url && !a.video && !this.thumbTried.has(a.path) && !isXPost(a.url);
  }

  /** サイトのロゴ：ページが示すロゴ・アイコン、フィードのファビコン、/favicon.ico の順に、表示できる最初のもの */
  private async siteLogo(a: ArticleMeta, html: string, bad: Set<string>): Promise<string> {
    const sub = this.settings.subscriptions.find((x) => x.id === a.subId);
    // Google ニュースを経由するリンクの記事は、購読したサイトのロゴにする
    const base = isGoogleNewsLink(a.url) && sub?.siteUrl ? sub.siteUrl : a.url;
    let host = "";
    try {
      host = new URL(base).hostname;
    } catch {
      return "";
    }
    const cached = this.logoCache.get(host);
    if (cached !== undefined && !bad.has(cached)) return cached;
    const candidates = siteLogos(html, base);
    let favicon = sub ? this.knownFavicon(this.siteHost(sub)) : undefined;
    if (favicon === undefined && sub?.watch) favicon = await this.findFavicon(sub);
    if (favicon && !candidates.includes(favicon)) candidates.push(favicon);
    let logo = "";
    for (const u of candidates.filter((u) => !bad.has(u)).slice(0, 6)) {
      if (await this.canDisplay(u, 16)) {
        logo = u;
        break;
      }
    }
    this.logoCache.set(host, logo);
    return logo;
  }

  /**
   * 記事のサムネイルを決め直して記録する。順に：記事のページの代表の画像と記事の中の意味のある画像
   * （表示できるものだけ）→ サイトのロゴ → 頭文字。failed は表示できなかった今の画像
   */
  private async resolveThumbnail(a: ArticleMeta, failed = ""): Promise<void> {
    this.thumbTried.add(a.path);
    const bad = new Set(failed ? [failed] : []);
    // Google ニュースを経由するリンクは、ページとしては読めない（転送の画面）
    const html = isGoogleNewsLink(a.url) || !this.mayReadPage(a) ? "" : await this.pageHtml(a.url);
    // 読んだページは、概要文の無い記事の概要文にも使う（同じページを二度読まない）
    if (html && this.lacksSummary(a)) {
      this.summaryTried.add(a.path);
      await this.saveExcerpt(a, fullTextOf(html, a.url) ?? "");
    }
    // ロゴが表示できなかったときは、写真はもう探してある
    if (a.thumbPage !== "logo") {
      for (const u of pageImageCandidates(html, a.url).filter((u) => !bad.has(u)).slice(0, 6)) {
        if (await this.canDisplay(u, 100)) return this.store.setFields(a.path, { thumbnail: u, thumbnail_page: "found" });
      }
    }
    const logo = await this.siteLogo(a, html, bad);
    await this.store.setFields(a.path, logo ? { thumbnail: logo, thumbnail_page: "logo" } : { thumbnail: "", thumbnail_page: "letter" });
  }

  /**
   * サムネイルの無い記事に、記事のページの画像（無ければサイトのロゴ）を補う。新しい記事から、一度に 60 件まで。
   * ページを取りに行くのは1記事につき一度（結果を記事のノートの thumbnail_page に記録する。
   * 0.18.0 の "none" はロゴを探していないので、もう一度探す）
   */
  async fillThumbnails(): Promise<void> {
    if (this.fillingThumbs || !this.settings.pageThumbnails) return;
    this.fillingThumbs = true;
    try {
      const queue = this.store
        .all()
        .filter((a) => !a.thumbnail && (!a.thumbPage || a.thumbPage === "none") && this.canSearchPage(a))
        .sort((x, y) => y.published - x.published)
        .slice(0, 60);
      await Promise.all(
        Array.from({ length: 3 }, async () => {
          for (let a = queue.shift(); a; a = queue.shift()) await this.resolveThumbnail(a);
        }),
      );
    } finally {
      this.fillingThumbs = false;
    }
  }

  // ---- 概要文の無い記事 ----

  private fillingSummaries = false;
  /** この起動のあいだに、本文の冒頭を探した記事 */
  private summaryTried = new Set<string>();
  /** つながらないか混んでいて、しばらくページを読みに行かないサイト（ホスト名と、その期限） */
  private pageRest = new Map<string, number>();

  /** フィードに要約が無く、本文の冒頭もまだ探していない記事か */
  private lacksSummary(a: ArticleMeta): boolean {
    return !a.summary.trim() && !a.summaryPage && !this.summaryTried.has(a.path);
  }

  /** 本文の冒頭を、概要文として記録する。無ければ、無かったことを記録する（何度も読みに行かない） */
  private async saveExcerpt(a: ArticleMeta, markdown: string): Promise<boolean> {
    const text = excerptOf(markdown);
    // 同じフィードの別の記事とまったく同じ文は、記事の本文ではなくサイトの決まり文句
    const found = !!text && !this.store.all().some((x) => x.subId === a.subId && x.path !== a.path && x.summary === text);
    await this.store.setFields(a.path, found ? { summary: text, summary_page: "found" } : { summary_page: "none" });
    return found;
  }

  /** 概要文の無い記事に、本文の冒頭を補う。ノートに本文があればそこから、無ければ記事のページから。補えたかを返す */
  private async findSummary(a: ArticleMeta): Promise<boolean> {
    if (!this.lacksSummary(a)) return false;
    let host = "";
    try {
      host = new URL(a.url).hostname;
    } catch {
      // URL の無い記事
    }
    if ((this.pageRest.get(host) ?? 0) > Date.now()) return false;
    this.summaryTried.add(a.path);
    const { body } = await this.store.readBody(a.path);
    if (excerptOf(body)) return this.saveExcerpt(a, body);
    // 動画と X の投稿、Google ニュースを経由するリンク、ページを読まないことにしているサイトは、これ以上探せない
    if (!host || a.video || isXPost(a.url) || isGoogleNewsLink(a.url) || !this.mayReadPage(a)) return false;
    const { html, later } = await this.fetchPage(a.url);
    if (later) {
      this.pageRest.set(host, Date.now() + PAGE_REST_MS);
      this.summaryTried.delete(a.path);
      return false;
    }
    return this.saveExcerpt(a, html ? (fullTextOf(html, a.url) ?? "") : "");
  }

  /** カードの吹き出しを出したとき：概要文が無ければ取りに行き、必要なら訳す */
  async ensureSummary(path: string): Promise<void> {
    const a = this.store.get(path);
    if (!a) return;
    try {
      if (await this.findSummary(a)) this.translateSoon();
    } catch (e) {
      console.warn("Feedian: summary from the article", e);
    }
  }

  /** 概要文の無い記事に、本文の冒頭を補う。新しい記事から、一度に 60 件まで */
  private async fillSummaries(): Promise<void> {
    if (this.fillingSummaries) return;
    this.fillingSummaries = true;
    let found = false;
    try {
      const queue = this.store
        .all()
        .filter((a) => this.lacksSummary(a))
        .sort((x, y) => y.published - x.published)
        .slice(0, 60);
      await Promise.all(
        Array.from({ length: 3 }, async () => {
          for (let a = queue.shift(); a; a = queue.shift()) {
            try {
              if (await this.findSummary(a)) found = true;
            } catch (e) {
              console.warn("Feedian: summary from the article", e);
            }
          }
        }),
      );
    } finally {
      this.fillingSummaries = false;
    }
    if (found) this.translateSoon();
  }

  /** 補った概要文を訳す（ノートへの書き込みが索引に届くのを少し待つ） */
  private translateSoon = debounce(() => {
    if (this.translateHealth.mayTry(Date.now())) void this.translatePending();
  }, 500);

  /** 記事のページから、サムネイルと概要文を補う。ページのサムネイルを使わない設定なら、概要文はカードを指したときにだけ取る */
  private async fillFromPages(): Promise<void> {
    if (!this.settings.pageThumbnails) return;
    await this.fillThumbnails();
    await this.fillSummaries();
  }

  /** カードの画像が表示できなかったとき：記事のページの別の画像、無ければサイトのロゴに替える（1記事につき一度） */
  thumbnailBroken(path: string): void {
    const a = this.store.get(path);
    if (!a || !a.thumbnail) return;
    if (this.settings.pageThumbnails && this.canSearchPage(a)) void this.resolveThumbnail(a, a.thumbnail);
    else if (!this.thumbTried.has(path)) {
      this.thumbTried.add(path);
      void this.store.setFields(path, { thumbnail: "", thumbnail_page: "letter" });
    }
  }

  private trimSeen(): void {
    const entries = Object.entries(this.data.seen);
    if (entries.length <= SEEN_LIMIT) return;
    entries.sort((a, b) => b[1] - a[1]);
    this.data.seen = Object.fromEntries(entries.slice(0, SEEN_LIMIT));
  }

  /** 訳す先の言語：設定で選んだ言語、選んでいなければ Obsidian の表示言語 */
  translateTarget(): string {
    return this.settings.translation.target || this.uiTarget();
  }

  /** 訳す先を選んでいないときの言語：Obsidian の表示言語（一覧に無いか、翻訳サービスが対応していなければ、画面の文言の言語） */
  uiTarget(): string {
    const lang = targetForUi(getLanguage(), navigator.language);
    return lang && supportsTarget(this.settings.translation.provider, lang) ? lang : targetForUi(this.uiContentLang, navigator.language);
  }

  /** 翻訳を始められない理由（始められるなら ""）：サービスを選んでいない、または訳す先の言語に対応していない */
  translateProblem(): string {
    const tr = this.settings.translation;
    if (!translationReady(tr)) return this.i18n.t("notice.translateNoKey");
    const target = this.translateTarget();
    if (supportsTarget(tr.provider, target)) return "";
    return this.i18n.t("notice.targetUnsupported", { service: serviceName(tr.provider), lang: LANG_NAMES[target] ?? target });
  }

  /** 訳す先の言語を変える（"" で Obsidian の表示言語に戻す） */
  async setTranslateTarget(lang: string): Promise<void> {
    this.settings.translation.target = lang === this.uiTarget() ? "" : lang;
    this.translateTries.clear();
    await this.saveAll();
    this.rerender();
    void this.translatePending();
  }

  private translatingPending = false;
  private translateHealth = new TranslateHealth();
  /** 返事の形が違って訳せなかった回数（記事ごと）。TRANSLATE_TRIES 回で、自動では試さなくなる */
  private translateTries = new Map<string, number>();

  /** 翻訳サービスやキーを変えたら、前の失敗による待ち時間を引き継がない */
  resetTranslateHealth(): void {
    this.translateHealth.ok();
    this.translateTries.clear();
  }

  /** 自動翻訳の失敗を記録し、動かなくなっていれば一度だけ知らせる */
  private translateBroke(e: unknown): void {
    if (isBadReply(e)) return;
    // モバイルでは Claude Code も Codex も使えないので、知らせても直しようがない
    if (this.translateHealth.failed(e, Date.now()) && !Platform.isMobile) new Notice(this.i18n.t("notice.translateStopped", { error: this.translateError(e) }), 20_000);
  }

  /** 翻訳の失敗の理由を、利用者に見せる文にする */
  translateError(e: unknown): string {
    if (e instanceof ToolMissing) return this.i18n.t("notice.toolMissing", { tool: e.tool });
    return e instanceof Error ? e.message : String(e);
  }

  /**
   * 取り込み済みで、まだ訳していない他の言語の記事のタイトルと要約を訳す（新しい記事から、最大 300 件）。
   * 翻訳を使えるようにしたときや訳す先を変えたときに、もう並んでいる記事にも訳が付くように。
   */
  async translatePending(): Promise<void> {
    const tr = this.settings.translation;
    if (this.translatingPending || !tr.autoTitles || !autoTranslationReady(tr)) return;
    this.translatingPending = true;
    try {
      const target = this.translateTarget();
      const titled = (m: ArticleMeta) => !!m.titleTr && this.translationCurrent(m);
      // 題は訳してあり、あとから本文の冒頭で補った概要文だけがまだの記事
      const summaryOnly = (m: ArticleMeta) => titled(m) && m.summaryPage === "found" && !m.summaryTr;
      const todo = this.store
        .all()
        .filter((m) => (!titled(m) || summaryOnly(m)) && (this.translateTries.get(m.path) ?? 0) < TRANSLATE_TRIES)
        .filter((m) => {
          const lang = this.articleLang(m);
          return !!lang && !sameLanguage(lang, target);
        })
        .sort((a, b) => b.published - a.published)
        .slice(0, 300);
      // 返事の形が違った記事は、少しずつ試し直す（1件のせいで、ほかの記事まで訳せないことがないように）
      const batches: ArticleMeta[][] = [];
      for (const [list, size] of [[todo.filter((m) => !this.translateTries.has(m.path)), 20], [todo.filter((m) => this.translateTries.has(m.path)), 5]] as const)
        for (let i = 0; i < list.length; i += size) batches.push(list.slice(i, i + size));
      for (const batch of batches) {
        // 途中で設定が変わったら、そこでやめる（変えたときに改めて呼ばれる）
        if (!autoTranslationReady(tr) || !tr.autoTitles || this.translateTarget() !== target) break;
        let out: string[];
        try {
          out = await translateTexts(batch.flatMap((m) => [summaryOnly(m) ? " " : m.title || " ", m.summary || " "]), target, tr);
        } catch (e) {
          if (!isBadReply(e)) throw e;
          console.warn("Feedian: translate pending titles", e);
          for (const m of batch) this.translateTries.set(m.path, (this.translateTries.get(m.path) ?? 0) + 1);
          continue;
        }
        this.translateHealth.ok();
        for (const [k, m] of batch.entries()) {
          const title = out[k * 2]?.trim() ?? "";
          const summary = out[k * 2 + 1]?.trim() ?? "";
          const only = summaryOnly(m);
          // 訳が空なら、訳していない記事に見え続けるので、もう試さない
          if (only ? summary : title) this.translateTries.delete(m.path);
          else this.translateTries.set(m.path, TRANSLATE_TRIES);
          if (!this.store.get(m.path)) continue;
          await this.store.setFields(m.path, only ? { summary_tr: summary } : { title_tr: title, summary_tr: summary, tr_lang: target });
        }
      }
    } catch (e) {
      console.warn("Feedian: translate pending titles", e);
      this.translateBroke(e);
    } finally {
      this.translatingPending = false;
    }
  }

  /** 記事の言語：本文から推定し、わからなければフィードの言語 */
  articleLang(meta: ArticleMeta, body = ""): string {
    return pickLang(detectLanguage(`${meta.title}\n${meta.summary}\n${body.slice(0, 2000)}`), meta.lang);
  }

  /** 保存してある訳文が、今の訳す先の言語のものか（言語を記録していない古い訳文は、そのまま使う） */
  translationCurrent(meta: ArticleMeta): boolean {
    return !meta.trLang || sameTarget(meta.trLang, this.translateTarget());
  }

  /** カードやポップアップに出すタイトル（訳す先の言語の訳があればそれ） */
  displayTitle(meta: ArticleMeta): string {
    return meta.titleTr && this.translationCurrent(meta) ? meta.titleTr : meta.title;
  }
  displaySummary(meta: ArticleMeta): string {
    return meta.summaryTr && this.translationCurrent(meta) ? meta.summaryTr : meta.summary;
  }

  /** 新しい記事をノートにする。初めて取得するフィードは最新の数件だけ。 */
  private async ingest(sub: Subscription, parsed: ParsedFeed): Promise<number> {
    const first = !Object.keys(this.data.seen).some((k) => k.startsWith(sub.id + "|"));
    let items = parsed.items.filter((it) => !this.data.seen[`${sub.id}|${it.guid}`]);
    // 別のフィード（キーワードのニュースと、その記事を出したサイトのフィードなど）で取り込み済みの記事は、取り込まない
    const byUrl = new Map(this.store.all().flatMap((a) => (a.url ? [[a.url, a] as const] : [])));
    const have = new Set(byUrl.keys());
    // 0.47.0 までに取り込んだ記事：題がファイル名の長さで切れていれば、フィードにまだあるうちに全文を補う
    for (const it of parsed.items) {
      const a = it.link ? byUrl.get(it.link) : undefined;
      if (a?.subId === sub.id && titleIsCut(it.title) && a.title !== it.title.trim() && articleTitle(a.title, it.title) !== a.title) await this.store.setFields(a.path, { full_title: it.title.trim() });
    }
    for (const it of items) if (it.link && have.has(it.link)) this.data.seen[`${sub.id}|${it.guid}`] = Date.now();
    items = items.filter((it) => !it.link || !have.has(it.link));
    if (first) {
      items = items.sort((a, b) => (b.published ?? "").localeCompare(a.published ?? "")).slice(0, FIRST_FETCH_LIMIT);
      // 取り込まなかった古いものも「見た」ことにする
      for (const it of parsed.items) this.data.seen[`${sub.id}|${it.guid}`] = Date.now();
    }
    if (!items.length) return 0;

    // 記事ごとに言語を推定し（フィードの言語は当てにしない）、他の言語の記事はタイトルと要約を自動で訳す
    const tr = this.settings.translation;
    const target = this.translateTarget();
    const langs = items.map((it) => pickLang(detectLanguage(`${it.title}\n${it.summary}`), sub.lang));
    const need = items.map((_, i) => !!langs[i] && !sameLanguage(langs[i] ?? "", target));
    const translated = new Map<number, [string, string]>();
    if (tr.autoTitles && autoTranslationReady(tr) && need.some(Boolean)) {
      const idx = items.flatMap((_, i) => (need[i] ? [i] : []));
      try {
        const out = await translateTexts(idx.flatMap((i) => [items[i]?.title || " ", items[i]?.summary || " "]), target, tr);
        this.translateHealth.ok();
        idx.forEach((i, k) => translated.set(i, [out[k * 2]?.trim() ?? "", out[k * 2 + 1]?.trim() ?? ""]));
      } catch (e) {
        console.warn("Feedian: translate titles", e);
        this.translateBroke(e);
      }
    }
    let n = 0;
    for (const [i, it] of items.entries()) {
      try {
        const tt = translated.get(i);
        await this.store.create(sub, it, { lang: langs[i], ...(tt ? { titleTr: tt[0], summaryTr: tt[1], trLang: target } : {}) });
        this.data.seen[`${sub.id}|${it.guid}`] = Date.now();
        n++;
      } catch (e) {
        console.warn("Feedian: create note", e);
      }
    }
    return n;
  }

  // ---- 全文と翻訳 ----

  /**
   * 記事のページを読みに行ってよいか。「全文は取らない」購読（自動の読み込みを断るサイトや、規約で禁じるサイト）の記事は、
   * フィードが届けた分だけを見せ、全文・画像・ロゴを探しにページを読まない。前からの購読にも効くように、カタログの今の印も見る
   */
  private mayReadPage(a: ArticleMeta): boolean {
    const sub = this.settings.subscriptions.find((s) => s.id === a.subId);
    return a.fulltext !== "none" && sub?.fulltext !== "none" && !this.closedPages().has(sub?.url, a.url);
  }

  /** 記事を開いたとき、ページから全文を取るか：要約しか無いか、以前の版で文字化けしたまま保存した記事 */
  needsFullText(a: ArticleMeta, body: string): boolean {
    if (!a.url || !this.mayReadPage(a)) return false;
    return a.fulltext === "page" || (!a.video && ((a.fulltext === "feed" && looksPartial(body)) || looksGarbled(body)));
  }

  async loadFullText(path: string): Promise<boolean> {
    const meta = this.store.get(path);
    if (!meta?.url || !this.mayReadPage(meta)) return false;
    try {
      const md = await extractFullText(meta.url);
      const { body } = await this.store.readBody(path);
      // 文字化けした本文（0.21.0 までは Shift_JIS などのページを UTF-8 として読んでいた）は、長さによらず置き換える
      if (md && (md.length > body.length * 1.2 || (looksGarbled(body) && !looksGarbled(md)))) {
        await this.store.replaceBody(path, md);
        await this.store.setFields(path, { fulltext: "done" });
        return true;
      }
      await this.store.setFields(path, { fulltext: md ? "done" : "failed" });
      return !!md;
    } catch (e) {
      console.warn("Feedian: full text", e);
      await this.store.setFields(path, { fulltext: "failed" });
      return false;
    }
  }

  /** 記事を開いたとき、本文を自動で翻訳するか（他の言語の記事で、設定がオンのとき） */
  shouldAutoTranslate(path: string): boolean {
    const tr = this.settings.translation;
    const meta = this.store.get(path);
    if (!meta || !tr.autoFullText || !autoTranslationReady(tr)) return false;
    const lang = this.articleLang(meta);
    return !!lang && !sameLanguage(lang, this.translateTarget());
  }

  /** 1件の記事のタイトルと概要を訳す（カードの右クリックから）。訳せたかを返す */
  async translateTitle(path: string): Promise<boolean> {
    const { t } = this.i18n;
    const problem = this.translateProblem();
    if (problem) {
      new Notice(problem);
      return false;
    }
    const meta = this.store.get(path);
    if (!meta) return false;
    // AI の翻訳は数秒かかるので、始まったことを知らせる
    const busy = new Notice(t("popup.translating"), 0);
    try {
      const target = this.translateTarget();
      const [title, summary] = await translateTexts([meta.title || " ", meta.summary || " "], target, this.settings.translation, true);
      this.translateHealth.ok();
      if (!this.store.get(path)) return false;
      await this.store.setFields(path, { title_tr: title?.trim() ?? "", summary_tr: summary?.trim() ?? "", tr_lang: target });
      this.rank.log(path, "translate");
      this.rerender();
      return true;
    } catch (e) {
      new Notice(t("notice.translateFailed", { error: this.translateError(e) }));
      return false;
    } finally {
      busy.hide();
    }
  }

  async ensureTranslation(path: string): Promise<boolean> {
    const { t } = this.i18n;
    const tr = this.settings.translation;
    const { body, translation } = await this.store.readBody(path);
    const before = this.store.get(path);
    if (translation && before && this.translationCurrent(before)) return true;
    const problem = this.translateProblem();
    if (problem) {
      new Notice(problem);
      return false;
    }
    try {
      const target = this.translateTarget();
      const out = await translateMarkdown(body, target, tr, true);
      this.translateHealth.ok();
      await this.store.writeTranslation(path, out);
      const meta = this.store.get(path);
      if (meta && (!meta.titleTr || !this.translationCurrent(meta))) {
        const [title, summary] = await translateTexts([meta.title, meta.summary || " "], target, tr, true);
        await this.store.setFields(path, { title_tr: title?.trim() ?? "", summary_tr: summary?.trim() ?? "", tr_lang: target });
      } else {
        await this.store.setFields(path, { tr_lang: target });
      }
      return true;
    } catch (e) {
      new Notice(t("notice.translateFailed", { error: this.translateError(e) }));
      return false;
    }
  }
}

