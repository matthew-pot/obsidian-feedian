// 記事の題と、ノートのファイル名。

const cleanName = (s: string) =>
  s
    .replace(/[\\/:*?"<>|#^[\]]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^\.+/, "");

export function safeName(s: string, max = 80): string {
  return (cleanName(s) || "Untitled").slice(0, max).trim();
}

/** 題が長くて、ファイル名では途中で切れるか（切れるものだけ、全文をプロパティ full_title に残す） */
export function titleIsCut(title: string): boolean {
  return cleanName(title).length > safeName(title).length;
}

/** 記事の題：ファイル名が full_title を切ったもの（同じ名前を避ける番号つきも）なら全文、利用者が名前を変えていればファイル名 */
export function articleTitle(basename: string, full: string): string {
  if (!full) return basename;
  const cut = safeName(full);
  return basename === cut || basename.replace(/ \d+$/, "") === cut ? full : basename;
}
