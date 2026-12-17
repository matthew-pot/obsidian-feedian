// Feedly と同じキー操作の一覧（? で出す画面の中身）。説明はコマンドの名前を使う（同じ操作に同じ言葉。訳もコマンドと共通）。

import type { MessageKey } from "./i18n";

/** 一覧の1行：押すキー（いくつかの別のキー。各要素は続けて押すキーの並び）と、その操作のコマンド名 */
export interface ShortcutRow {
  keys: string[][];
  label: MessageKey;
}

export interface ShortcutSection {
  heading: MessageKey;
  rows: ShortcutRow[];
}

/** Feedly のヘルプの3つの区分（移動・記事の一覧・選んだ記事）に合わせた一覧。Feedian だけのキーも同じ区分に入れる */
export function shortcutSections(mac: boolean): ShortcutSection[] {
  return [
    {
      heading: "shortcuts.navigation",
      rows: [
        { keys: [[mac ? "⌘K" : "Ctrl+K"]], label: "cmd.goTo" },
        { keys: [["G", "T"]], label: "cmd.goHome" },
        { keys: [["G", "A"]], label: "cmd.goAll" },
        { keys: [["G", "L"]], label: "cmd.goSaved" },
        { keys: [["G", "O"]], label: "cmd.goFeeds" },
        { keys: [["G", "P"]], label: "cmd.settings" },
        { keys: [["Shift+J"]], label: "cmd.nextColumn" },
        { keys: [["Shift+K"]], label: "cmd.prevColumn" },
        { keys: [["]"], ["Shift+→"]], label: "cmd.slideNext" },
        { keys: [["["], ["Shift+←"]], label: "cmd.slidePrev" },
        { keys: [["#"]], label: "cmd.focusTags" },
        { keys: [["R"]], label: "cmd.refresh" },
        { keys: [["?"]], label: "cmd.shortcuts" },
      ],
    },
    {
      heading: "shortcuts.lists",
      rows: [
        { keys: [["J"]], label: "cmd.next" },
        { keys: [["K"]], label: "cmd.prev" },
        { keys: [["N"], ["↓"]], label: "cmd.selectNext" },
        { keys: [["P"], ["↑"]], label: "cmd.selectPrev" },
        { keys: [["→"]], label: "cmd.selectNextColumn" },
        { keys: [["←"]], label: "cmd.selectPrevColumn" },
        { keys: [["Home"]], label: "cmd.selectFirst" },
        { keys: [["End"]], label: "cmd.selectLast" },
        { keys: [["Shift+A"]], label: "cmd.markAllRead" },
      ],
    },
    {
      heading: "shortcuts.article",
      rows: [
        { keys: [["O"], ["Enter"]], label: "cmd.openArticle" },
        { keys: [["O"], ["Esc"]], label: "cmd.closeArticle" },
        { keys: [["V"]], label: "cmd.viewOriginal" },
        { keys: [["M"]], label: "cmd.read" },
        { keys: [["X"]], label: "cmd.hide" },
        { keys: [["S"]], label: "cmd.save" },
        { keys: [["T"]], label: "cmd.translate" },
        { keys: [["/"]], label: "cmd.ask" },
        { keys: [["+"]], label: "cmd.good" },
        { keys: [["-"]], label: "cmd.bad" },
      ],
    },
  ];
}

