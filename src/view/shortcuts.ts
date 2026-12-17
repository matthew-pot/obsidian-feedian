// Feedly と同じキー操作の一覧（? で出す画面）と、移動先を名前で選ぶ画面（Ctrl/Cmd+K、Feedly の Go To）。
// 一覧の説明はコマンドの名前を使う（同じ操作に同じ言葉。訳もコマンドと共通）。

import { App, FuzzySuggestModal, Modal, Platform, type FuzzyMatch } from "obsidian";
import type FeedianPlugin from "../main";
import type { I18n } from "../i18n";
import { shortcutSections } from "../shortcut-list";

/** キーの一覧（Feedly の ? と同じ） */
export class ShortcutsModal extends Modal {
  constructor(private plugin: FeedianPlugin) {
    super(plugin.app);
    this.modalEl.addClass("feedian-shortcuts");
  }

  onOpen(): void {
    const { t } = this.plugin.i18n;
    this.setTitle(t("shortcuts.title"));
    const el = this.contentEl;
    el.createEl("p", { cls: "feedian-shortcuts-note", text: t("shortcuts.note") });
    const grid = el.createDiv("feedian-shortcuts-grid");
    for (const sec of shortcutSections(Platform.isMacOS)) {
      const box = grid.createDiv("feedian-shortcuts-section");
      box.createEl("h3", { text: t(sec.heading) });
      const table = box.createEl("table");
      for (const row of sec.rows) {
        const tr = table.createEl("tr");
        const keys = tr.createEl("td", { cls: "feedian-shortcuts-keys" });
        row.keys.forEach((seq, n) => {
          if (n) keys.createSpan({ cls: "feedian-shortcuts-or", text: " / " });
          seq.forEach((k, m) => {
            if (m) keys.createSpan({ cls: "feedian-shortcuts-then", text: ` ${t("shortcuts.then")} ` });
            keys.createEl("kbd", { text: k });
          });
        });
        tr.createEl("td", { text: t(row.label) });
      }
    }
  }

  onClose(): void {
    this.contentEl.empty();
  }
}

/** 移動先：列・フィード・保存した記事 */
export interface GoToItem {
  kind: "column" | "feed" | "saved";
  label: string;
  go: () => void;
}

/** 列やフィードを名前で選んで移る（Feedly の Go To） */
export class GoToModal extends FuzzySuggestModal<GoToItem> {
  constructor(
    app: App,
    private i18n: I18n,
    private items: GoToItem[],
  ) {
    super(app);
    this.setPlaceholder(i18n.t("goto.placeholder"));
  }

  getItems(): GoToItem[] {
    return this.items;
  }

  getItemText(item: GoToItem): string {
    return item.label;
  }

  renderSuggestion(match: FuzzyMatch<GoToItem>, el: HTMLElement): void {
    super.renderSuggestion(match, el);
    const kind = match.item.kind;
    if (kind !== "saved") el.createSpan({ cls: "feedian-goto-kind", text: this.i18n.t(kind === "column" ? "goto.column" : "goto.feed") });
  }

  onChooseItem(item: GoToItem): void {
    item.go();
  }
}
