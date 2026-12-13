import { App, Modal, Setting } from "obsidian";
import type FeedianPlugin from "../main";
import type { Suggestion } from "../catalog/catalog";
import { VOCAB, conceptLabel } from "../catalog/vocab";

export class AddFeedModal extends Modal {
  constructor(
    app: App,
    private plugin: FeedianPlugin,
  ) {
    super(app);
  }

  onOpen(): void {
    const { t } = this.plugin.i18n;
    this.setTitle(t("modal.add.title"));
    let url = "";
    let group = "";
    new Setting(this.contentEl).setName(t("modal.add.url")).addText((tx) => {
      tx.setPlaceholder("https://").onChange((v) => (url = v.trim()));
      tx.inputEl.addClass("feedian-wide-input");
      window.setTimeout(() => tx.inputEl.focus(), 0);
    });
    new Setting(this.contentEl)
      .setName(t("modal.add.column"))
      .setDesc(t("modal.add.columnDesc"))
      .addDropdown((d) => {
        d.addOption("", t("view.otherGroup"));
        for (const c of VOCAB.filter((x) => !x.broader)) d.addOption(c.id, conceptLabel(c.id, this.plugin.uiContentLang));
        d.onChange((v) => (group = v));
      });
    new Setting(this.contentEl).addButton((b) =>
      b
        .setButtonText(t("modal.add.submit"))
        .setCta()
        .onClick(async () => {
          if (!url) return;
          b.setDisabled(true);
          const ok = await this.plugin.addFeed(url, group);
          b.setDisabled(false);
          if (ok) this.close();
        }),
    );
  }

  onClose(): void {
    this.contentEl.empty();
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
