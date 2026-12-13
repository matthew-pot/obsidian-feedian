// 記事の日時の表示

/**
 * 日付の書き方。
 *  - locale：その言語の書き方（English は Feb 3, 2026、English (GB) は 3 Feb 2026）
 *  - iso：2026-02-03（日本語・中国語（簡体字・繁体字）・粵語・台湾語・モンゴル語）
 *  - ko：2026. 02. 03.（韓国語の慣習）
 *  - dmy：03/02/2026（Feedian が訳していない言語の設定で、表示が英語になるとき）
 */
export type DateStyle = "locale" | "iso" | "ko" | "dmy";

/** 経過時間（1か月を過ぎたら日付）。locale は Obsidian の言語設定から決めたロケール */
export function timeAgo(ts: number, locale: string, style: DateStyle = "locale"): string {
  const s = Math.max(0, (Date.now() - ts) / 1000);
  const rtf = new Intl.RelativeTimeFormat(locale, { numeric: "auto", style: "short" });
  if (s < 3600) return rtf.format(-Math.max(1, Math.round(s / 60)), "minute");
  if (s < 86400) return rtf.format(-Math.round(s / 3600), "hour");
  if (s < 86400 * 30) return rtf.format(-Math.round(s / 86400), "day");
  return formatDate(ts, locale, style);
}

export function formatDate(ts: number, locale: string, style: DateStyle): string {
  const d = new Date(ts);
  const p = (n: number) => String(n).padStart(2, "0");
  const [y, m, day] = [d.getFullYear(), p(d.getMonth() + 1), p(d.getDate())];
  if (style === "iso") return `${y}-${m}-${day}`;
  if (style === "ko") return `${y}. ${m}. ${day}.`;
  if (style === "dmy") return `${day}/${m}/${y}`;
  return d.toLocaleDateString(locale, { year: "numeric", month: "short", day: "numeric" });
}

/** 時刻は、どの言語でも 24 時間制の HH:MM（午前・午後や AM/PM を使わない） */
export function formatTime(ts: number): string {
  const d = new Date(ts);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getHours())}:${p(d.getMinutes())}`;
}

/** 日付と時刻（記事の正確な日時。例：2026-12-13 14:05、Dec 13, 2026 14:05） */
export function formatDateTime(ts: number, locale: string, style: DateStyle): string {
  return `${formatDate(ts, locale, style)} ${formatTime(ts)}`;
}
