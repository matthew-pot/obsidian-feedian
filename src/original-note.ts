// 「元の記事をノートに作る」で作るノート。記事のノート（feedian: article）とは別で、Feedian の索引には入らない

/** 「元の記事」のノートの中身：元のページをそのまま埋め込む（iframe）。埋め込みを断るサイトのために、リンクも置く */
export function originalNote(a: { url: string; title: string; path: string }, label: string): string {
  // 属性と YAML を壊さないよう、引用符などはエスケープする
  const attr = a.url.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  // Markdown のリンクを途中で閉じる括弧なども %xx にする（encodeURIComponent は括弧を変えない）
  const md = a.url.replace(/[()<> ]/g, (c) => "%" + c.charCodeAt(0).toString(16).toUpperCase());
  const link = a.path.replace(/\.md$/, "");
  const title = a.title.replace(/[[\]|]/g, " ");
  return [
    "---",
    "feedian: original",
    `url: ${JSON.stringify(a.url)}`,
    `article: ${JSON.stringify(`[[${link}|${title}]]`)}`,
    "---",
    "",
    `[${label}](${md}) · [[${link}|${title}]]`,
    "",
    `<iframe src="${attr}" style="width: 100%; height: 80vh; border: 0;" allow="fullscreen" referrerpolicy="no-referrer-when-downgrade"></iframe>`,
    "",
  ].join("\n");
}
