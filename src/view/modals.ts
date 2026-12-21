import { isNewsFeedUrl } from "../feeds/news";
import { pastedFeedAddress } from "../feeds/paste";
import { parseXSource } from "../feeds/x";
import { App, Modal, Notice, Setting, debounce } from "obsidian";
import type FeedianPlugin from "../main";
import type { FindResult, FindStage } from "../main";
import type { CatalogFeed, Suggestion } from "../catalog/catalog";
import type { FoundFeed } from "../feeds/discover";
import { conceptLabel, CONCEPTS, VOCAB, normalizeTerm, topField } from "../catalog/vocab";
import { columnKeyFor, columnLabel, NOTE_PREFIX, noteName, TAG_PREFIX, VIDEO_COLUMN, WORD_PREFIX } from "./columns";
import { regionName } from "../catalog/regions";
import { runBusy } from "./busy";

/**
 * フィードを追加する画面。検索欄に話題・サイト名・アドレスを入れると、カタログから候補を出し、その場で購読できる。
 * 何も入れていないときは関心のタグに合うおすすめを出す。カタログに合うものが無ければ、Enter で合うサイトを探して購読する。
 */
export class AddFeedModal extends Modal {
  private query = "";
  private rows: { act: () => void; el: HTMLElement }[] = [];
  private sel = 0;
  private listEl!: HTMLElement;
  private headEl!: HTMLElement;

  constructor(
    app: App,
    private plugin: FeedianPlugin,
    initialQuery = "",
  ) {
    super(app);
    this.query = initialQuery;
  }

  onOpen(): void {
    const { t } = this.plugin.i18n;
    this.setTitle(t("modal.add.title"));
    this.modalEl.addClass("feedian-search-modal");
    const input = this.contentEl.createEl("input", {
      type: "search",
      cls: "feedian-search-input",
      attr: { placeholder: t("search.placeholder"), "aria-label": t("search.placeholder"), spellcheck: "false" },
    });
    input.value = this.query;
    this.headEl = this.contentEl.createDiv("feedian-search-head");
    this.listEl = this.contentEl.createDiv({ cls: "feedian-search-list", attr: { role: "listbox" } });
    const foot = this.contentEl.createDiv("feedian-search-foot");
    foot.setText(t("search.hint"));
    const update = debounce(() => this.renderList(), 120, true);
    input.addEventListener("input", () => {
      this.query = input.value.trim();
      this.sel = 0;
      update();
    });
    // アドレスを貼ったら（欄が空か、全体を選んでいるとき）、Enter を待たずに購読する
    input.addEventListener("paste", (e) => {
      const text = e.clipboardData?.getData("text/plain") ?? "";
      const whole = !input.value || (input.selectionStart === 0 && input.selectionEnd === input.value.length);
      if (!whole || !pastedFeedAddress(text)) return;
      e.preventDefault();
      input.value = text.trim();
      this.query = input.value;
      this.sel = 0;
      this.renderList();
      this.rows[0]?.act();
    });
    input.addEventListener("keydown", (e) => {
      if (e.isComposing) return;
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        this.select(this.sel + (e.key === "ArrowDown" ? 1 : -1));
      } else if (e.key === "Enter") {
        e.preventDefault();
        this.rows[this.sel]?.act();
      }
    });
    this.renderList();
    window.setTimeout(() => input.focus(), 0);
  }

  onClose(): void {
    this.contentEl.empty();
  }

  private select(i: number): void {
    if (!this.rows.length) return;
    this.sel = Math.max(0, Math.min(this.rows.length - 1, i));
    this.rows.forEach((r, k) => {
      r.el.toggleClass("is-selected", k === this.sel);
      r.el.setAttr("aria-selected", String(k === this.sel));
    });
    this.rows[this.sel]?.el.scrollIntoView({ block: "nearest" });
  }

  private renderList(): void {
    const { t } = this.plugin.i18n;
    const q = this.query;
    this.listEl.empty();
    this.rows = [];
    // X のホーム・リスト・アカウント（x.com の URL か @ハンドル）なら、X として購読できるようにする
    const xs = parseXSource(q);
    if (xs && !q.startsWith("x:")) {
      const row = this.listEl.createDiv({ cls: "feedian-search-row feedian-search-url", attr: { role: "option" } });
      const info = row.createDiv("feedian-search-info");
      info.createDiv({
        cls: "feedian-search-title",
        text: xs.kind === "home" ? t("search.xHome") : xs.kind === "list" ? t("search.xList", { id: xs.id }) : t("search.xUser", { name: xs.username ?? xs.id ?? "" }),
      });
      info.createDiv({ cls: "feedian-search-meta", text: this.plugin.xReady() ? t("search.xDesc") : t("search.xNoKeys") });
      const btn = row.createEl("button", { cls: "mod-cta feedian-search-btn", text: t("search.subscribe") });
      const act = () => {
        void runBusy(btn, t("search.adding"), () => this.plugin.addX(xs, "").then((ok) => ok && this.close()));
      };
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        act();
      });
      this.addRow(row, act);
    }
    // アドレスらしい入力なら、カタログにないサイトとして追加できるようにする
    const url = xs ? "" : /^https?:\/\/\S+$/i.test(q) ? q : /^[\w-]+(\.[\w-]+)+(\/\S*)?$/.test(q) ? `https://${q}` : "";
    if (url) {
      const row = this.listEl.createDiv({ cls: "feedian-search-row feedian-search-url", attr: { role: "option" } });
      const info = row.createDiv("feedian-search-info");
      info.createDiv({ cls: "feedian-search-title", text: t("search.addUrl") });
      info.createDiv({ cls: "feedian-search-meta", text: url });
      const btn = row.createEl("button", { cls: "mod-cta feedian-search-btn", text: t("search.subscribe") });
      const act = () => {
        void runBusy(btn, t("search.adding"), () => this.plugin.addFeed(url, "").then((ok) => ok && this.close()));
      };
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        act();
      });
      this.addRow(row, act);
    }
    const hits = q ? this.plugin.searchCatalog(q) : this.plugin.suggestForSearch();
    // 話題の一部だけが合う候補しか無いときも、カタログに無いとみなす
    const missing = !!q && !url && !xs && !hits.some((h) => !h.loose);
    if (!q) this.headEl.setText(hits.length ? t("search.suggested") : t("search.empty"));
    else if (hits.length && !missing) this.headEl.setText(t("search.count", { count: hits.length }));
    // 探し始めたあとは、下の行が状態を伝える（「Enter で探す」の案内を残さない）
    else this.headEl.setText(url || this.autos.has(q) ? "" : t("search.none", { query: q }));
    // ウェブで探す（Claude）。カタログの候補より上に置くが、Enter で勝手に動かないよう、選択はカタログの候補に置く
    const webStart = this.rows.length;
    if (missing) this.renderAuto(q);
    else if (q && !url && !xs && this.plugin.canSearchWeb()) this.renderWeb(q);
    // キーワードのニュース（Bing ニュースの検索結果）を購読する
    if (q && !url && !xs) this.renderNews(q);
    if (missing && hits.length) this.listEl.createDiv({ cls: "feedian-search-sub", text: t("search.near") });
    const firstHit = this.rows.length;
    for (const h of missing ? hits.slice(0, 5) : hits) this.renderHit(h.feed, h.concept);
    this.select(hits.length && !missing ? firstHit : webStart);
  }

  /** キーワードのニュースを購読する行 */
  private renderNews(q: string): void {
    const { t, locale } = this.plugin.i18n;
    const { market } = this.plugin.newsTarget(q);
    let where = market;
    try {
      where = new Intl.DisplayNames([locale], { type: "language" }).of(market) ?? market;
    } catch {
      // 表示名が分からなければ市場のコードのまま
    }
    const row = this.listEl.createDiv({ cls: "feedian-search-row feedian-search-news", attr: { role: "option" } });
    const info = row.createDiv("feedian-search-info");
    info.createDiv({ cls: "feedian-search-title", text: t("news.row", { query: q }) });
    info.createDiv({ cls: "feedian-search-meta", text: t("news.rowMeta", { market: where }) });
    const btn = row.createEl("button", { cls: "feedian-search-btn", text: t("search.subscribe") });
    const act = () => {
      void runBusy(btn, t("search.adding"), () => this.plugin.subscribeNews(q).then((ok) => ok && this.close()));
    };
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      act();
    });
    this.addRow(row, act);
  }

  /** 検索語ごとの、探して購読する流れの状態 */
  private autos = new Map<string, { stage: FindStage | null; result: FindResult | null }>();

  /** カタログに無いとき：合うサイトを探して、そのまま購読する行 */
  private renderAuto(q: string): void {
    const { t } = this.plugin.i18n;
    const engine = this.plugin.searchEngineName();
    const state = this.autos.get(q);
    const result = state?.result ?? null;
    const row = this.listEl.createDiv({ cls: "feedian-search-row feedian-search-auto", attr: { role: "option" } });
    const info = row.createDiv("feedian-search-info");
    const title = info.createDiv({ cls: "feedian-search-title" });
    const meta = info.createDiv({ cls: "feedian-search-meta", attr: { "aria-live": "polite" } });
    const stageText = (s: FindStage | null) =>
      s?.step === "ai" ? t("search.autoAi", { engine }) : s?.step === "check" ? (s.site ? t("search.autoCheck", { site: s.site }) : t("search.autoCheckMany")) : t("search.autoNews");
    if (result?.added.length) {
      // 終わったあとの Enter は、画面を閉じる
      const [first] = result.added;
      const name = first ? first.sub.name || first.sub.title : "";
      title.setText(
        result.news
          ? t("search.autoDoneNews", { query: q })
          : result.added.length > 1
            ? t("search.autoDoneMany", { query: q, count: result.added.length })
            : t(result.existing ? "search.autoAlready" : "search.autoDone", { title: name }),
      );
      meta.setText(result.error ? t("search.webFailed", { error: result.error }) : t("search.autoClose"));
      this.addRow(row, () => this.close());
      for (const { sub, site } of result.added) {
        const found: FoundFeed = {
          url: sub.url,
          title: sub.name || sub.title,
          siteUrl: sub.siteUrl ?? "",
          language: sub.lang ?? "",
          kind: sub.kind === "video" ? "video" : "article",
          perDay: 0,
          why: sub.watch ? t(sub.watch === "sitemap" ? "settings.watchSitemap" : sub.watch === "page" ? "settings.watchPage" : "settings.watchNews") : "",
        };
        this.renderFound(found, q, () => (result.news ? this.plugin.subscribeNews(q) : this.plugin.addFeed(site, sub.group)));
      }
    } else {
      title.setText(t("search.auto", { query: q }));
      const busy = !!state && !result;
      const none = result ? [t("search.autoNone"), result.unreachable ? t("search.autoUnreachable") : "", result.error ? t("search.webFailed", { error: result.error }) : ""].filter(Boolean).join(" ") : "";
      meta.setText(busy ? stageText(state.stage) : none || (engine ? t("search.autoDesc", { engine }) : t("search.autoDescNoAi")));
      const btn = row.createEl("button", { cls: "feedian-search-btn", text: result ? t("search.webAgain") : t("search.autoButton") });
      btn.toggleClass("mod-cta", !result);
      if (busy) btn.setAttr("aria-busy", "true");
      const act = () => {
        const now = this.autos.get(q);
        if (now && !now.result) return;
        this.autos.set(q, { stage: null, result: null });
        this.renderList();
        const show = (next: { stage: FindStage | null; result: FindResult | null }) => {
          this.autos.set(q, next);
          if (this.query === q && this.listEl.isConnected) this.renderList();
        };
        void this.plugin
          .findAndSubscribe(q, (stage) => show({ stage, result: null }))
          .catch((e: unknown): FindResult => ({ added: [], news: false, existing: false, unreachable: false, others: [], error: e instanceof Error ? e.message : String(e) }))
          .then((r) => {
            show({ stage: null, result: r });
            // 途中で画面を閉じたときは、見つからなかったことをここで知らせる（購読できたときは addFeed が知らせる）
            if (!r.added.length && !this.listEl.isConnected) new Notice(`${t("search.auto", { query: q })}: ${t("search.autoNone")}`);
          });
      };
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        act();
      });
      this.addRow(row, act);
    }
    if (result?.others.length) {
      this.listEl.createDiv({ cls: "feedian-search-sub", text: t("search.autoOthers") });
      for (const f of result.others) this.renderFound(f, q);
    }
  }

  /** ウェブ検索の状態（問い合わせが変わったら最初から） */
  private web: { query: string; state: "idle" | "busy" | "done" | "error"; found: FoundFeed[]; error: string } = {
    query: "",
    state: "idle",
    found: [],
    error: "",
  };

  private renderWeb(q: string): void {
    const { t } = this.plugin.i18n;
    if (this.web.query !== q) this.web = { query: q, state: "idle", found: [], error: "" };
    const w = this.web;
    const row = this.listEl.createDiv({ cls: "feedian-search-row feedian-search-web", attr: { role: "option" } });
    const info = row.createDiv("feedian-search-info");
    info.createDiv({ cls: "feedian-search-title", text: t("search.web", { query: q }) });
    const meta = info.createDiv({ cls: "feedian-search-meta" });
    const btn = row.createEl("button", { cls: "feedian-search-btn" });
    if (w.state === "busy") {
      meta.setText(t("search.webSearching"));
      btn.setText(t("search.webButton"));
      btn.setAttr("aria-busy", "true");
    } else {
      meta.setText(
        w.state === "done"
          ? w.found.length
            ? t("search.webCount", { count: w.found.length })
            : t("search.webNone")
          : w.state === "error"
            ? t("search.webFailed", { error: w.error })
            : t("search.webDesc", { engine: this.plugin.searchEngineName() }),
      );
      btn.setText(w.state === "idle" ? t("search.webButton") : t("search.webAgain"));
      btn.toggleClass("mod-cta", w.state === "idle");
    }
    const act = () => {
      if (this.web.state === "busy") return;
      const query = q;
      this.web = { query, state: "busy", found: [], error: "" };
      this.renderList();
      void this.plugin
        .searchWeb(query)
        .then((found) => {
          if (this.web.query === query) this.web = { query, state: "done", found, error: "" };
        })
        .catch((e: unknown) => {
          if (this.web.query === query) this.web = { query, state: "error", found: [], error: e instanceof Error ? e.message : String(e) };
        })
        .finally(() => {
          if (this.query === query) this.renderList();
        });
    };
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      act();
    });
    this.addRow(row, act);
    for (const f of w.found) this.renderFound(f, q);
  }

  /** ウェブで見つけて確かめたフィード */
  private renderFound(feed: FoundFeed, query: string, subscribe = () => this.plugin.subscribeFound(feed, query)): void {
    const { t } = this.plugin.i18n;
    const row = this.listEl.createDiv({ cls: "feedian-search-row is-sub", attr: { role: "option" } });
    const info = row.createDiv("feedian-search-info");
    info.createDiv({ cls: "feedian-search-title", text: (feed.kind === "video" ? "▶️ " : "") + feed.title });
    let host = "";
    try {
      host = new URL(feed.siteUrl || feed.url).hostname.replace(/^www\./, "");
    } catch {
      // URL でない
    }
    const parts = [host, feed.language.toUpperCase(), feed.kind === "video" ? t("card.video") : "", feed.perDay ? t("search.perDay", { count: feed.perDay }) : "", feed.why];
    info.createDiv({ cls: "feedian-search-meta", text: parts.filter(Boolean).join(" · ") });
    const btn = row.createEl("button", { cls: "feedian-search-btn" });
    const paint = () => {
      const on = this.plugin.isSubscribed(feed.url);
      btn.setText(on ? t("search.subscribed") : t("search.subscribe"));
      btn.toggleClass("mod-cta", !on);
      row.toggleClass("is-subscribed", on);
    };
    paint();
    const act = () => {
      const on = this.plugin.isSubscribed(feed.url);
      void runBusy(btn, on ? "" : t("search.adding"), () => (on ? this.plugin.unsubscribeUrl(feed.url) : subscribe())).finally(paint);
    };
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      act();
    });
    this.addRow(row, act);
  }

  private renderHit(feed: CatalogFeed, concept: string): void {
    const { t } = this.plugin.i18n;
    const ui = this.plugin.uiContentLang;
    const row = this.listEl.createDiv({ cls: "feedian-search-row", attr: { role: "option" } });
    const info = row.createDiv("feedian-search-info");
    info.createDiv({ cls: "feedian-search-title", text: (feed.kind === "video" ? "▶️ " : "") + feed.title });
    const meta = info.createDiv("feedian-search-meta");
    const host = (() => {
      try {
        return new URL(feed.siteUrl || feed.url).hostname.replace(/^www\./, "");
      } catch {
        return "";
      }
    })();
    const parts = [host, feed.lang.toUpperCase(), feed.region ? regionName(feed.region, ui) : "", concept ? conceptLabel(concept, ui) : ""];
    if (feed.kind === "video") parts.push(t("card.video"));
    // フィードの無いサイトは、更新の受け取り方を示す
    if (feed.watch) parts.push(t(feed.watch === "sitemap" ? "settings.watchSitemap" : "settings.watchPage"));
    else if (isNewsFeedUrl(feed.url)) parts.push(t("settings.watchNews"));
    // 国営か公共メディアかを示す（読む人が情報源の性格を知るため）
    if (feed.ownership === "state") parts.push(t("search.state"));
    else if (feed.ownership === "public") parts.push(t("search.public"));
    meta.setText(parts.filter(Boolean).join(" · "));
    const btn = row.createEl("button", { cls: "feedian-search-btn" });
    const paint = () => {
      const on = this.plugin.isSubscribed(feed.url);
      btn.setText(on ? t("search.subscribed") : t("search.subscribe"));
      btn.toggleClass("mod-cta", !on);
      btn.setAttr("aria-label", on ? t("search.unsubscribe") : t("search.subscribe"));
      row.toggleClass("is-subscribed", on);
    };
    paint();
    const act = () => {
      const done = this.plugin.isSubscribed(feed.url) ? this.plugin.unsubscribeUrl(feed.url) : this.plugin.subscribeFromSearch(feed, concept);
      void done.then(paint);
    };
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      act();
    });
    this.addRow(row, act);
  }

  private addRow(el: HTMLElement, act: () => void): void {
    const i = this.rows.length;
    this.rows.push({ el, act });
    el.addEventListener("click", () => this.select(i));
  }
}

export class SuggestModal extends Modal {
  constructor(
    app: App,
    private plugin: FeedianPlugin,
    private suggestions: Suggestion[],
  ) {
    super(app);
  }

  onOpen(): void {
    const { t } = this.plugin.i18n;
    this.setTitle(t("modal.suggest.title"));
    this.contentEl.createEl("p", { cls: "feedian-muted", text: t("modal.suggest.desc") });
    if (!this.suggestions.length) {
      this.contentEl.createEl("p", { text: t("modal.suggest.none") });
      return;
    }
    const chosen = new Set(this.suggestions.map((s) => s.feed.url));
    for (const s of this.suggestions) {
      new Setting(this.contentEl)
        .setName(`${s.feed.title}  ·  ${s.feed.lang.toUpperCase()}`)
        .setDesc(t("modal.suggest.via", { tag: s.viaTag, concept: conceptLabel(s.concept, this.plugin.uiContentLang) }))
        .addToggle((tg) =>
          tg.setValue(true).onChange((v) => {
            if (v) chosen.add(s.feed.url);
            else chosen.delete(s.feed.url);
          }),
        );
    }
    new Setting(this.contentEl).addButton((b) =>
      b
        .setButtonText(t("modal.suggest.subscribe"))
        .setCta()
        .onClick(async () => {
          await this.plugin.subscribeCatalog(this.suggestions.filter((s) => chosen.has(s.feed.url)));
          this.close();
        }),
    );
  }

  onClose(): void {
    this.contentEl.empty();
  }
}

/**
 * 列を足す画面。分野と下位の話題（カタログの語彙）、動画を選ぶか、自由な言葉を入れてその言葉を含む記事の列を作る。
 * 足した列は、選ぶともう一度押すと外せる。
 */
export class ColumnModal extends Modal {
  private query = "";
  private rows: { act: () => void; el: HTMLElement }[] = [];
  private sel = 0;
  private listEl!: HTMLElement;
  /** Vault を読み込み始めたか（タグの候補のため） */
  private loadingTags = false;
  /** 概念 id → カタログでその話題（とその下位）を扱うフィードの数 */
  private counts = new Map<string, number>();

  constructor(
    app: App,
    private plugin: FeedianPlugin,
  ) {
    super(app);
  }

  onOpen(): void {
    const { t } = this.plugin.i18n;
    this.setTitle(t("view.addColumn"));
    this.modalEl.addClass("feedian-search-modal");
    for (const f of this.plugin.catalog().feeds) {
      if (f.status === "stopped") continue;
      const ids = new Set<string>();
      for (const tag of f.tags) for (let c = CONCEPTS.get(tag); c; c = c.broader ? CONCEPTS.get(c.broader) : undefined) ids.add(c.id);
      for (const id of ids) this.counts.set(id, (this.counts.get(id) ?? 0) + 1);
    }
    const input = this.contentEl.createEl("input", {
      type: "search",
      cls: "feedian-search-input",
      attr: { placeholder: t("columns.placeholder"), "aria-label": t("columns.placeholder"), spellcheck: "false" },
    });
    this.listEl = this.contentEl.createDiv({ cls: "feedian-search-list", attr: { role: "listbox" } });
    this.contentEl.createDiv({ cls: "feedian-search-foot", text: t("columns.hint") });
    const update = debounce(() => this.renderList(), 120, true);
    input.addEventListener("input", () => {
      this.query = input.value.trim();
      this.sel = 0;
      update();
    });
    input.addEventListener("keydown", (e) => {
      if (e.isComposing) return;
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        this.select(this.sel + (e.key === "ArrowDown" ? 1 : -1));
      } else if (e.key === "Enter") {
        e.preventDefault();
        this.rows[this.sel]?.act();
      }
    });
    this.renderList();
    window.setTimeout(() => input.focus(), 0);
  }

  onClose(): void {
    this.contentEl.empty();
  }

  private select(i: number): void {
    if (!this.rows.length) return;
    this.sel = Math.max(0, Math.min(this.rows.length - 1, i));
    this.rows.forEach((r, k) => {
      r.el.toggleClass("is-selected", k === this.sel);
      r.el.setAttr("aria-selected", String(k === this.sel));
    });
    this.rows[this.sel]?.el.scrollIntoView({ block: "nearest" });
  }

  /** 候補の概念：検索語がなければ全部（分野のあとにその下位の話題）、あれば表記・別名に当たるもの */
  private candidates(): string[] {
    const ui = this.plugin.uiContentLang;
    const ordered: string[] = [VIDEO_COLUMN];
    for (const f of VOCAB.filter((c) => !c.broader)) {
      ordered.push(f.id);
      for (const c of VOCAB) if (c.broader && topField(c.id) === f.id) ordered.push(c.id);
    }
    const q = normalizeTerm(this.query);
    if (!q) return ordered;
    const score = (id: string): number => {
      const names =
        id === VIDEO_COLUMN
          ? [this.plugin.i18n.t("columns.video"), "video", "youtube"]
          : (() => {
              const c = CONCEPTS.get(id)!;
              return [conceptLabel(id, ui), ...Object.values(c.labels), ...(c.alt ?? [])].filter((x): x is string => !!x);
            })();
      let best = 0;
      for (const n of names.map(normalizeTerm)) {
        if (n === q) return 3;
        if (n.startsWith(q)) best = Math.max(best, 2);
        else if (n.includes(q) || (n.length >= 2 && q.includes(n))) best = Math.max(best, 1);
      }
      return best;
    };
    return ordered
      .map((id, i) => ({ id, i, s: score(id) }))
      .filter((x) => x.s > 0)
      .sort((a, b) => b.s - a.s || a.i - b.i)
      .map((x) => x.id);
  }

  private renderList(): void {
    const { t } = this.plugin.i18n;
    const ui = this.plugin.uiContentLang;
    this.listEl.empty();
    this.rows = [];
    const custom = this.plugin.settings.customColumns;
    // 足した列のうち、語彙にないもの（自由な言葉）は、検索語がないときに先頭に出して外せるようにする
    const words = this.query ? [] : custom.filter((k) => k.startsWith(WORD_PREFIX));
    for (const k of words) this.renderRow(k, columnLabel(k, ui, t("columns.video")), t("columns.wordMeta"));
    // ノートの列：足したものは検索語がないときに先頭に。検索語があれば、名前の合うノートを出す
    const notes = this.query ? this.noteMatches() : custom.filter((k) => k.startsWith(NOTE_PREFIX)).map((k) => k.slice(NOTE_PREFIX.length));
    for (const p of notes) this.renderRow(NOTE_PREFIX + p, t("columns.note", { name: noteName(p) }), t("columns.noteMeta", { folder: p.includes("/") ? p.slice(0, p.lastIndexOf("/")) : "/" }));
    // Vault のタグ：意味（話題）の分かるタグを、付いているノートの多い順に。検索語があれば名前の合うもの
    for (const x of this.tagMatches())
      this.renderRow(
        TAG_PREFIX + x.tag,
        `#${x.tag}`,
        t("columns.tagMeta", { topics: x.senses.map((s) => conceptLabel(s.concept, ui)).join(t("why.sep")), count: x.notes }),
      );
    for (const id of this.candidates()) {
      if (id === VIDEO_COLUMN) {
        this.renderRow(id, t("columns.video"), t("columns.videoMeta"));
        continue;
      }
      const c = CONCEPTS.get(id)!;
      const n = this.counts.get(id) ?? 0;
      const parts = [c.broader ? conceptLabel(c.broader, ui) : t("columns.field"), t("columns.feeds", { count: n })];
      this.renderRow(id, conceptLabel(id, ui), parts.join(" · "), !!c.broader);
    }
    // 語彙にない言葉は、その言葉を含む記事の列にする
    const wordKey = this.query ? columnKeyFor(this.query) : "";
    if (wordKey.startsWith(WORD_PREFIX)) this.renderRow(wordKey, t("columns.word", { text: this.query }), t("columns.wordMeta"));
    if (!this.rows.length) this.listEl.createDiv({ cls: "feedian-search-empty", text: t("search.none") });
    this.select(Math.min(this.sel, this.rows.length - 1));
  }

  /** 列の候補にする Vault のタグ。検索語がなければ、足したものと、ノートの多い順に 8 個。Vault の読み込みが済むまでは空 */
  private tagMatches(): { tag: string; notes: number; senses: { concept: string }[] }[] {
    const related = this.plugin.related;
    const all = related.meaningfulTags();
    if (!all) {
      if (!this.loadingTags) {
        this.loadingTags = true;
        void related.ensure().then(() => this.renderList());
      }
      return [];
    }
    const added = new Set(this.plugin.settings.customColumns.filter((k) => k.startsWith(TAG_PREFIX)).map((k) => normalizeTerm(k.slice(TAG_PREFIX.length))));
    const q = normalizeTerm(this.query);
    if (q) return all.filter((x) => normalizeTerm(x.tag).includes(q)).slice(0, 5);
    return [...all.filter((x) => added.has(normalizeTerm(x.tag))), ...all.filter((x) => !added.has(normalizeTerm(x.tag))).slice(0, 8)];
  }

  /** 検索語が名前に入っているノート（記事のノートは除く）。前方一致を先に、同じなら最近変えたものから5件 */
  private noteMatches(): string[] {
    const q = normalizeTerm(this.query);
    if (q.length < 2) return [];
    return this.app.vault
      .getMarkdownFiles()
      .filter((f) => this.plugin.canBeNoteColumn(f))
      .map((f) => ({ f, n: normalizeTerm(f.basename) }))
      .filter((x) => x.n.includes(q))
      .sort((a, b) => Number(b.n.startsWith(q)) - Number(a.n.startsWith(q)) || b.f.stat.mtime - a.f.stat.mtime)
      .slice(0, 5)
      .map((x) => x.f.path);
  }

  private renderRow(key: string, title: string, meta: string, indent = false): void {
    const { t } = this.plugin.i18n;
    const row = this.listEl.createDiv({ cls: "feedian-search-row" + (indent ? " is-sub" : ""), attr: { role: "option" } });
    const info = row.createDiv("feedian-search-info");
    info.createDiv({ cls: "feedian-search-title", text: title });
    info.createDiv({ cls: "feedian-search-meta", text: meta });
    const btn = row.createEl("button", { cls: "feedian-search-btn" });
    const paint = () => {
      const on = this.plugin.settings.customColumns.includes(key);
      btn.setText(on ? t("columns.added") : t("columns.add"));
      btn.toggleClass("mod-cta", !on);
      btn.setAttr("aria-label", on ? t("view.removeColumn") : t("columns.add"));
      row.toggleClass("is-subscribed", on);
    };
    const act = () => {
      const on = this.plugin.settings.customColumns.includes(key);
      void (on ? this.plugin.removeColumn(key) : this.plugin.addColumn(key)).then(paint);
    };
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      act();
    });
    paint();
    this.addRow(row, act);
  }

  private addRow(el: HTMLElement, act: () => void): void {
    const i = this.rows.length;
    this.rows.push({ el, act });
    el.addEventListener("click", () => this.select(i));
  }
}

/** 取り消せない操作の前に確かめる画面 */
export class ConfirmModal extends Modal {
  constructor(
    app: App,
    private opts: { title: string; body: string; confirm: string; cancel: string; onConfirm: () => Promise<void> | void },
  ) {
    super(app);
  }

  onOpen(): void {
    this.setTitle(this.opts.title);
    this.contentEl.createEl("p", { text: this.opts.body });
    new Setting(this.contentEl)
      .addButton((b) => b.setButtonText(this.opts.cancel).onClick(() => this.close()))
      .addButton((b) =>
        b
          .setButtonText(this.opts.confirm)
          .then((btn) => btn.buttonEl.addClass("mod-warning"))
          .onClick(() => {
            this.close();
            void this.opts.onConfirm();
          }),
      );
  }

  onClose(): void {
    this.contentEl.empty();
  }
}

/** 読み込むファイルのフォルダを、そのまま列にするか、話題の列に振り分けるか。null：答えずに閉じた（読み込まない） */
export class FoldersModal extends Modal {
  private answer: "keep" | "sort" | null = null;

  constructor(
    app: App,
    private plugin: FeedianPlugin,
    private folders: number,
    /** 新しくできる列の名前 */
    private added: string[],
    private onAnswer: (answer: "keep" | "sort" | null) => void,
  ) {
    super(app);
  }

  onOpen(): void {
    const { t } = this.plugin.i18n;
    const reply = (v: "keep" | "sort") => () => {
      this.answer = v;
      this.close();
    };
    this.setTitle(t("folders.title"));
    this.contentEl.createEl("p", { text: t("folders.count", { folders: this.folders, columns: this.added.length }) });
    new Setting(this.contentEl)
      .setName(t("folders.keep"))
      .setDesc(this.added.length ? t("folders.keepNew", { names: this.added.join(", ") }) : t("folders.keepNone"))
      .addButton((b) => b.setButtonText(t("folders.keepButton")).setCta().onClick(reply("keep")));
    new Setting(this.contentEl)
      .setName(t("folders.sort"))
      .setDesc(t("folders.sortDesc"))
      .addButton((b) => b.setButtonText(t("folders.sortButton")).onClick(reply("sort")));
  }

  onClose(): void {
    this.contentEl.empty();
    this.onAnswer(this.answer);
  }
}

/** 元の記事を初めて自動で訳す前の確認。true：訳す、false：自動では訳さない、null：答えずに閉じた */
export class WebTranslateModal extends Modal {
  private answer: boolean | null = null;

  constructor(
    app: App,
    private opts: { title: string; body: string; yes: string; no: string; onAnswer: (answer: boolean | null) => void },
  ) {
    super(app);
  }

  onOpen(): void {
    this.setTitle(this.opts.title);
    this.contentEl.createEl("p", { text: this.opts.body });
    const reply = (v: boolean) => () => {
      this.answer = v;
      this.close();
    };
    new Setting(this.contentEl)
      .addButton((b) => b.setButtonText(this.opts.no).onClick(reply(false)))
      .addButton((b) => b.setButtonText(this.opts.yes).setCta().onClick(reply(true)));
  }

  onClose(): void {
    this.contentEl.empty();
    this.opts.onAnswer(this.answer);
  }
}

/** 名前を変える画面（列・購読フィード）。空にして保存すると、もとの名前に戻る */
export class RenameModal extends Modal {
  constructor(
    app: App,
    private opts: { title: string; value: string; original: string; hint: string; save: string; cancel: string; onSave: (name: string) => Promise<void> | void },
  ) {
    super(app);
  }

  onOpen(): void {
    this.setTitle(this.opts.title);
    let value = this.opts.value;
    const submit = () => {
      this.close();
      void this.opts.onSave(value.trim());
    };
    new Setting(this.contentEl).setDesc(this.opts.hint).addText((tx) => {
      tx.setPlaceholder(this.opts.original).setValue(value).onChange((v) => (value = v));
      tx.inputEl.addClass("feedian-rename-input");
      tx.inputEl.addEventListener("keydown", (e) => {
        if (e.key === "Enter" && !e.isComposing) {
          e.preventDefault();
          submit();
        }
      });
      window.setTimeout(() => {
        tx.inputEl.focus();
        tx.inputEl.select();
      }, 0);
    });
    new Setting(this.contentEl)
      .addButton((b) => b.setButtonText(this.opts.cancel).onClick(() => this.close()))
      .addButton((b) => b.setButtonText(this.opts.save).setCta().onClick(submit));
  }

  onClose(): void {
    this.contentEl.empty();
  }
}
