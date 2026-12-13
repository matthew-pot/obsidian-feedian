import { App, Modal, Setting, debounce } from "obsidian";
import type FeedianPlugin from "../main";
import type { CatalogFeed, Suggestion } from "../catalog/catalog";
import { conceptLabel } from "../catalog/vocab";
import { regionName } from "../catalog/regions";

/**
 * フィードを追加する画面。検索欄に話題・サイト名・アドレスを入れると、カタログから候補を出し、その場で購読できる。
 * 何も入れていないときは関心のタグに合うおすすめを出す。カタログにないサイトは、アドレスを貼れば今までどおり追加できる。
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
  ) {
    super(app);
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
    // アドレスらしい入力なら、カタログにないサイトとして追加できるようにする
    const url = /^https?:\/\/\S+$/i.test(q) ? q : /^[\w-]+(\.[\w-]+)+(\/\S*)?$/.test(q) ? `https://${q}` : "";
    if (url) {
      const row = this.listEl.createDiv({ cls: "feedian-search-row feedian-search-url", attr: { role: "option" } });
      const info = row.createDiv("feedian-search-info");
      info.createDiv({ cls: "feedian-search-title", text: t("search.addUrl") });
      info.createDiv({ cls: "feedian-search-meta", text: url });
      const btn = row.createEl("button", { cls: "mod-cta feedian-search-btn", text: t("search.subscribe") });
      const act = () => {
        btn.setAttr("disabled", "true");
        void this.plugin.addFeed(url, "").then((ok) => (ok ? this.close() : btn.removeAttribute("disabled")));
      };
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        act();
      });
      this.addRow(row, act);
    }
    const hits = q ? this.plugin.searchCatalog(q) : this.plugin.suggestForSearch();
    if (!q) this.headEl.setText(hits.length ? t("search.suggested") : t("search.empty"));
    else if (hits.length) this.headEl.setText(t("search.count", { count: hits.length }));
    else this.headEl.setText(url ? "" : t("search.none", { query: q }));
    for (const h of hits) this.renderHit(h.feed, h.concept);
    this.select(0);
  }

  private renderHit(feed: CatalogFeed, concept: string): void {
    const { t } = this.plugin.i18n;
    const ui = this.plugin.uiContentLang;
    const row = this.listEl.createDiv({ cls: "feedian-search-row", attr: { role: "option" } });
    const info = row.createDiv("feedian-search-info");
    info.createDiv({ cls: "feedian-search-title", text: feed.title });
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
