import { Notice, Plugin, TFile, debounce, getLanguage, requestUrl } from "obsidian";
import bundledCatalog from "../catalog/feeds.json";
import type { ArticleMeta, FeedianData, FeedianSettings, Subscription } from "./types";
import { defaultSettings, FeedianSettingTab } from "./settings";
import { I18n, contentLangFor } from "./i18n";
import { ArticleStore } from "./store";
import { parseFeed, discoverFeeds, youtubeFeedUrl, htmlToText, type ParsedFeed } from "./feeds/parse";
import { suggestFeeds, type Catalog, type CatalogFeed, type Suggestion } from "./catalog/catalog";
import { topField, CONTENT_LANGS } from "./catalog/vocab";
import { RelatedService } from "./related/service";
import { RankService } from "./rank/service";
import { ReaderView, VIEW_TYPE } from "./view/reader-view";
import { AddFeedModal, SuggestModal } from "./view/modals";
import { extractFullText } from "./fulltext";
import { sameLanguage, translateMarkdown, translateTexts } from "./translate";

const CATALOG_URL = "https://raw.githubusercontent.com/matthew-pot/obsidian-feedian/main/catalog/feeds.json";
const FIRST_FETCH_LIMIT = 20;
const SEEN_LIMIT = 30000;

function newId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

/** フィードが示す言語を、カタログの言語コードに合わせる */
function normalizeLang(l: string | null | undefined): string | undefined {
  if (!l) return undefined;
  const x = l.trim();
  if (!x) return undefined;
  const lower = x.toLowerCase();
  if (lower.startsWith("zh")) return /hant|tw|hk|mo/.test(lower) ? "zh-Hant" : "zh-Hans";
  if (lower.startsWith("pt")) return "pt-BR";
  const base = lower.split(/[-_]/)[0]!;
  return (CONTENT_LANGS as readonly string[]).includes(base) ? base : undefined;
}

export default class FeedianPlugin extends Plugin {
  settings!: FeedianSettings;
  data!: FeedianData;
  i18n!: I18n;
  uiContentLang = "en";
  store!: ArticleStore;
  related!: RelatedService;
  rank!: RankService;
  private refreshing = false;
  private lastCatalogCheck = 0;

  async onload(): Promise<void> {
    const obsidianLang = getLanguage();
    this.i18n = new I18n(obsidianLang);
    this.uiContentLang = contentLangFor(obsidianLang);
    await this.loadAll();
    const { t } = this.i18n;

    this.store = new ArticleStore(this.app, () => this.settings.folder);
    this.related = new RelatedService(this.app, (p) => this.store.inFolder(p));
    this.rank = new RankService(this);

    this.registerView(VIEW_TYPE, (leaf) => new ReaderView(leaf, this));
    this.addRibbonIcon("rss", "Feedian", () => void this.activateView());
    this.addSettingTab(new FeedianSettingTab(this.app, this));

    this.addCommand({ id: "open-reader", name: t("cmd.open"), callback: () => void this.activateView() });
    this.addCommand({ id: "refresh", name: t("cmd.refresh"), callback: () => void this.refreshAll(true) });
    this.addCommand({ id: "add-feed", name: t("cmd.add"), callback: () => this.openAddFeed() });
    this.addCommand({ id: "suggest-feeds", name: t("cmd.suggest"), callback: () => this.openSuggestions() });
    // 記事の操作（Feedly・Inoreader と同じキーを、リーダーの画面の中で受け付ける。ここではコマンドとしても出す）
    const viewCmd = (id: string, name: string, fn: (v: ReaderView) => void) =>
      this.addCommand({
        id,
        name,
        checkCallback: (checking) => {
          const v = this.app.workspace.getActiveViewOfType(ReaderView);
          if (!v) return false;
          if (!checking) fn(v);
          return true;
        },
      });
    viewCmd("open-article", t("cmd.openArticle"), (v) => v.openSelected());
    this.addCommand({ id: "toggle-sort-order", name: t("cmd.toggleSort"), callback: () => void this.setSortOrder(this.settings.sortOrder === "personal" ? "time" : "personal") });
    this.addCommand({ id: "toggle-card-style", name: t("cmd.toggleCardStyle"), callback: () => void this.toggleCardStyle() });
    viewCmd("close-article", t("cmd.closeArticle"), (v) => v.articleModal?.close());
    viewCmd("view-original", t("cmd.viewOriginal"), (v) => this.openOriginal(this.currentArticle(v)));
    viewCmd("save-article", t("cmd.save"), (v) => void this.toggleSaved(this.currentArticle(v)));
    viewCmd("read-article", t("cmd.read"), (v) => void this.toggleRead(this.currentArticle(v)));
    viewCmd("translate-article", t("cmd.translate"), (v) => {
      const a = this.currentArticle(v);
      if (a) void this.ensureTranslation(a.path);
    });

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
      }),
    );

    // ノートを開いた時刻を、関心の強さの計算に使う
    this.registerEvent(
      this.app.workspace.on("file-open", (f) => {
        if (f && f.extension === "md" && !this.store.inFolder(f.path)) this.rank.noteOpened(f.path);
      }),
    );

    this.app.workspace.onLayoutReady(() => {
      this.store.rebuild();
      this.scheduleRank();
      window.setTimeout(() => void this.startup(), 3000);
      this.registerInterval(window.setInterval(() => void this.refreshAll(false), 60_000));
    });
  }

  private async startup(): Promise<void> {
    await this.updateCatalog();
    await this.autoRegister(false);
    await this.refreshAll(false);
  }

  // ---- 設定と保存 ----

  async loadAll(): Promise<void> {
    const raw = ((await this.loadData()) ?? {}) as Partial<FeedianData>;
    const defaults = defaultSettings(this.uiContentLang);
    this.settings = { ...defaults, ...(raw.settings ?? {}), translation: { ...defaults.translation, ...(raw.settings?.translation ?? {}) } };
    // 行動の記録など、設定以外の項目もそのまま引き継ぐ
    this.data = { ...raw, settings: this.settings, seen: raw.seen ?? {} };
  }

  async saveAll(): Promise<void> {
    this.data.settings = this.settings;
    await this.saveData(this.data);
  }

  catalog(): Catalog {
    const bundled = bundledCatalog as Catalog;
    const remote = this.data.remoteCatalog as Catalog | undefined;
    if (remote && Array.isArray(remote.feeds) && remote.version > bundled.version) return remote;
    return bundled;
  }

  private async updateCatalog(): Promise<void> {
    if (!this.settings.catalogAutoUpdate || Date.now() - this.lastCatalogCheck < 86400_000) return;
    this.lastCatalogCheck = Date.now();
    try {
      const res = await requestUrl({ url: CATALOG_URL, throw: false });
      if (res.status !== 200) return;
      const c = res.json as Catalog;
      if (typeof c?.version === "string" && Array.isArray(c.feeds) && c.feeds.every((f) => typeof f.url === "string" && Array.isArray(f.tags))) {
        this.data.remoteCatalog = c;
        await this.saveAll();
      }
    } catch (e) {
      console.warn("Feedian: catalog update failed", e);
    }
  }

  // ---- 画面 ----

  async activateView(): Promise<void> {
    const existing = this.app.workspace.getLeavesOfType(VIEW_TYPE)[0];
    const leaf = existing ?? this.app.workspace.getLeaf("tab");
    if (!existing) await leaf.setViewState({ type: VIEW_TYPE, active: true });
    await this.app.workspace.revealLeaf(leaf);
    (leaf.view as ReaderView).contentEl.focus();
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

  /** 大きいカードと細長いカードを切り替える */
  async toggleCardStyle(): Promise<void> {
    this.settings.cardStyle = this.settings.cardStyle === "compact" ? "large" : "compact";
    await this.saveAll();
    this.rerender();
  }

  rerender(): void {
    for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE)) (leaf.view as ReaderView).render();
  }

  openAddFeed(): void {
    new AddFeedModal(this.app, this).open();
  }

  private subscribedUrls(): Set<string> {
    return new Set(this.settings.subscriptions.map((s) => s.url));
  }

  openSuggestions(): void {
    const s = this.settings;
    const list = suggestFeeds(this.catalog(), s.interestTags, {
      languages: s.languages,
      limit: Math.max(6, s.interestTags.length * s.feedsPerTag * 2),
      exclude: new Set([...this.subscribedUrls(), ...s.dismissedFeeds]),
    });
    new SuggestModal(this.app, this, list).open();
  }

  private currentArticle(v: ReaderView): ArticleMeta | undefined {
    const m = v.articleModal;
    return m ? this.store.get(m.path) : v.selected();
  }

  openOriginal(a: ArticleMeta | undefined): void {
    if (!a?.url) return;
    this.rank.log(a.path, "original");
    window.open(a.url);
  }

  async toggleSaved(a: ArticleMeta | undefined): Promise<void> {
    if (!a) return;
    this.rank.log(a.path, a.saved ? "unsave" : "save");
    await this.store.setFlag(a.path, "saved", !a.saved);
    new Notice(this.i18n.t(a.saved ? "notice.savedOn" : "notice.savedOff"), 1500);
  }

  async toggleRead(a: ArticleMeta | undefined): Promise<void> {
    if (!a) return;
    await this.store.setFlag(a.path, "read", !a.read);
    new Notice(this.i18n.t(a.read ? "notice.readOn" : "notice.readOff"), 1500);
  }

  // ---- 購読 ----

  private async fetchText(url: string, sub?: Subscription): Promise<{ status: number; text: string; etag?: string; lastModified?: string }> {
    const headers: Record<string, string> = {};
    if (sub?.etag) headers["If-None-Match"] = sub.etag;
    if (sub?.lastModified) headers["If-Modified-Since"] = sub.lastModified;
    const res = await requestUrl({ url, headers, throw: false });
    const h = Object.fromEntries(Object.entries(res.headers).map(([k, v]) => [k.toLowerCase(), v]));
    return { status: res.status, text: res.status === 200 ? res.text : "", etag: h["etag"], lastModified: h["last-modified"] };
  }

  async addFeed(input: string, group: string): Promise<boolean> {
    const { t } = this.i18n;
    let url = youtubeFeedUrl(input) ?? input;
    try {
      let res = await this.fetchText(url);
      if (res.status >= 400) throw new Error(`HTTP ${res.status}`);
      let parsed: ParsedFeed | null = null;
      try {
        parsed = parseFeed(res.text, url);
      } catch {
        const found = discoverFeeds(res.text, url);
        if (!found.length) {
          new Notice(t("notice.noFeedFound"));
          return false;
        }
        url = found[0]!;
        res = await this.fetchText(url);
        parsed = parseFeed(res.text, url);
      }
      if (this.subscribedUrls().has(url)) return true;
      const avg = parsed.items.reduce((n, it) => n + htmlToText(it.html).length, 0) / Math.max(1, parsed.items.length);
      const sub: Subscription = {
        id: newId(),
        url,
        title: parsed.title || new URL(url).hostname,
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
      return true;
    } catch (e) {
      new Notice(t("notice.feedFailed", { error: e instanceof Error ? e.message : String(e) }));
      return false;
    }
  }

  private subFromCatalog(f: CatalogFeed, viaTag: string, concept: string): Subscription {
    return {
      id: newId(),
      url: f.url,
      title: f.title,
      siteUrl: f.siteUrl,
      lang: f.lang,
      kind: f.kind,
      group: topField(concept || f.tags[0] || ""),
      fulltext: f.fulltext,
      fromTag: viaTag,
    };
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

  /** 関心のタグに合わせて、カタログから自動で購読する。タグごとに feedsPerTag 件まで。 */
  async autoRegister(notify: boolean): Promise<void> {
    const s = this.settings;
    if (!s.autoRegister || !s.interestTags.length) return;
    const picks: Suggestion[] = [];
    const exclude = new Set([...this.subscribedUrls(), ...s.dismissedFeeds]);
    for (const tag of s.interestTags) {
      const have = s.subscriptions.filter((x) => x.fromTag === tag).length;
      const need = s.feedsPerTag - have;
      if (need <= 0) continue;
      const list = suggestFeeds(this.catalog(), [tag], { languages: s.languages, limit: need, exclude });
      for (const p of list) {
        exclude.add(p.feed.url);
        picks.push(p);
      }
    }
    const n = await this.subscribeCatalog(picks);
    if (n) new Notice(this.i18n.t("notice.autoRegistered", { count: n }));
    else if (notify) this.rerender();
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
    const due = this.settings.subscriptions.filter((s) => manual || !s.lastFetched || now - s.lastFetched >= this.settings.refreshMinutes * 60_000);
    if (!due.length) return;
    await this.updateCatalog();
    await this.refreshSubs(due, manual);
  }

  private async refreshSubs(subs: Subscription[], manual: boolean): Promise<void> {
    if (this.refreshing) return;
    this.refreshing = true;
    let total = 0;
    try {
      const queue = [...subs];
      await Promise.all(
        Array.from({ length: 4 }, async () => {
          while (queue.length) {
            const sub = queue.shift()!;
            try {
              const res = await this.fetchText(sub.url, sub);
              sub.lastFetched = Date.now();
              if (res.status === 304) continue;
              if (res.status >= 400) throw new Error(`HTTP ${res.status}`);
              sub.etag = res.etag;
              sub.lastModified = res.lastModified;
              const parsed = parseFeed(res.text, sub.url);
              if (!sub.lang && parsed.language) sub.lang = normalizeLang(parsed.language);
              total += await this.ingest(sub, parsed);
              sub.lastError = undefined;
            } catch (e) {
              sub.lastError = e instanceof Error ? e.message : String(e);
              console.warn(`Feedian: ${sub.url}`, e);
            }
          }
        }),
      );
      await this.store.prune(this.settings.maxArticles);
      this.trimSeen();
      await this.saveAll();
    } finally {
      this.refreshing = false;
    }
    if (manual || total > 0) new Notice(this.i18n.t("notice.refreshed", { count: total }), 2500);
    if (manual || total > 0) this.scheduleRank();
  }

  private trimSeen(): void {
    const entries = Object.entries(this.data.seen);
    if (entries.length <= SEEN_LIMIT) return;
    entries.sort((a, b) => b[1] - a[1]);
    this.data.seen = Object.fromEntries(entries.slice(0, SEEN_LIMIT));
  }

  private translateTarget(): string {
    return this.settings.translation.target || this.uiContentLang;
  }

  /** 新しい記事をノートにする。初めて取得するフィードは最新の数件だけ。 */
  private async ingest(sub: Subscription, parsed: ParsedFeed): Promise<number> {
    const first = !Object.keys(this.data.seen).some((k) => k.startsWith(sub.id + "|"));
    let items = parsed.items.filter((it) => !this.data.seen[`${sub.id}|${it.guid}`]);
    if (first) {
      items = items.sort((a, b) => (b.published ?? "").localeCompare(a.published ?? "")).slice(0, FIRST_FETCH_LIMIT);
      // 取り込まなかった古いものも「見た」ことにする
      for (const it of parsed.items) this.data.seen[`${sub.id}|${it.guid}`] = Date.now();
    }
    if (!items.length) return 0;

    // 他の言語の記事は、タイトルと要約を自動で訳す
    const tr = this.settings.translation;
    const target = this.translateTarget();
    let translated: string[] | null = null;
    if (tr.autoTitles && tr.provider !== "none" && tr.apiKey && sub.lang && !sameLanguage(sub.lang, target)) {
      try {
        translated = await translateTexts(items.flatMap((it) => [it.title || " ", it.summary || " "]), target, tr);
      } catch (e) {
        console.warn("Feedian: translate titles", e);
      }
    }
    let n = 0;
    for (const [i, it] of items.entries()) {
      try {
        await this.store.create(sub, it, translated ? { titleTr: translated[i * 2]?.trim(), summaryTr: translated[i * 2 + 1]?.trim() } : {});
        this.data.seen[`${sub.id}|${it.guid}`] = Date.now();
        n++;
      } catch (e) {
        console.warn("Feedian: create note", e);
      }
    }
    return n;
  }

  // ---- 全文と翻訳 ----

  async loadFullText(path: string): Promise<boolean> {
    const meta = this.store.get(path);
    if (!meta?.url) return false;
    try {
      const md = await extractFullText(meta.url);
      const { body } = await this.store.readBody(path);
      if (md && md.length > body.length * 1.2) {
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

  async ensureTranslation(path: string): Promise<boolean> {
    const { t } = this.i18n;
    const tr = this.settings.translation;
    const { body, translation } = await this.store.readBody(path);
    if (translation) return true;
    if (tr.provider === "none" || !tr.apiKey) {
      new Notice(t("notice.translateNoKey"));
      return false;
    }
    try {
      const target = this.translateTarget();
      const out = await translateMarkdown(body, target, tr);
      await this.store.writeTranslation(path, out);
      const meta = this.store.get(path);
      if (meta && !meta.titleTr) {
        const [title] = await translateTexts([meta.title], target, tr);
        if (title) await this.store.setFields(path, { title_tr: title });
      }
      return true;
    } catch (e) {
      new Notice(t("notice.translateFailed", { error: e instanceof Error ? e.message : String(e) }));
      return false;
    }
  }
}
