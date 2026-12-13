// 記事の日時の表示

/** 経過時間（1か月を過ぎたら日付）。locale は Obsidian の言語設定（en-US と en-GB で日付の書き方が違う） */
export function timeAgo(ts: number, locale: string): string {
  const s = Math.max(0, (Date.now() - ts) / 1000);
  const rtf = new Intl.RelativeTimeFormat(locale, { numeric: "auto", style: "short" });
  if (s < 3600) return rtf.format(-Math.max(1, Math.round(s / 60)), "minute");
  if (s < 86400) return rtf.format(-Math.round(s / 3600), "hour");
  if (s < 86400 * 30) return rtf.format(-Math.round(s / 86400), "day");
  return new Date(ts).toLocaleDateString(locale, { year: "numeric", month: "short", day: "numeric" });
}
