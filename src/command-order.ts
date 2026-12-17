// 設定の「コマンドとホットキー」に並べる順：重要な（よく使う）ものから。id は "feedian:" を除いたもの。
// コマンドを足したら、ここにも足す（tests/command-order.test.ts が確かめる）。
export const COMMAND_ORDER = [
  // 読む：開く・次へ・記事への操作
  "open-reader",
  "refresh",
  "open-article",
  "next-article",
  "previous-article",
  "article-below",
  "article-above",
  "article-right",
  "article-left",
  "save-article",
  "read-article",
  "hide-article",
  "mark-all-read",
  "translate-article",
  "ask-ai",
  "view-original",
  "original-note",
  "translate-web-page",
  "close-article",
  // 移す（Feedly の G に続くキー・Ctrl/Cmd+K・Shift+J/K）
  "go-to",
  "next-column",
  "previous-column",
  "go-home",
  "go-all",
  "go-saved",
  "go-subscriptions",
  "show-shortcuts",
  // 選択を動かす
  "select-next-article",
  "select-previous-article",
  "select-next-column",
  "select-previous-column",
  // 評価
  "rate-good",
  "rate-bad",
  // 購読と関心
  "add-feed",
  "subscribe-clipboard-url",
  "focus-tags",
  "suggest-feeds",
  // 列の表示
  "slide-columns-forward",
  "slide-columns-back",
  "toggle-expand-column",
  "select-first-article",
  "select-last-article",
  "toggle-sort-order",
  "toggle-card-style",
  "cycle-media-filter",
  "toggle-stream",
  "toggle-stream-scope",
  "toggle-card-scope",
  // 列の構成
  "add-column",
  "add-note-column",
  "open-column-note",
  "clear-feed-filter",
  "remove-column",
  "rename-column",
  "rename-feed",
  // 設定
  "choose-locale",
  "open-settings",
  // 購読のエクスポートとインポート
  "import-subscriptions",
  "export-subscriptions-json",
  "export-subscriptions-opml",
  "export-subscriptions-csv",
];

/** 並べる順の比較。一覧に無い id は最後に、名前の順で */
export function compareCommands(a: { id: string; name: string }, b: { id: string; name: string }): number {
  const rank = (id: string) => {
    const i = COMMAND_ORDER.indexOf(id);
    return i < 0 ? COMMAND_ORDER.length : i;
  };
  return rank(a.id) - rank(b.id) || a.name.localeCompare(b.name);
}
