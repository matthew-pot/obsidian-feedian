// キーワードのニュース：Bing ニュースの検索結果を RSS として購読する。Obsidian に依存しない。
//
// Bing ニュースは、検索結果を RSS で返す（format=rss）。公式の API ではないので、変わったり止まったりしうる。
// 記事のリンクは Bing を経由する形（apiclick.aspx?…&url=元の記事）で、経由のたびに変わる値を含むので、
// 読み取るときに元の記事の URL に戻す（parse.ts）。開いたことが Bing に伝わらず、記事の識別子も安定する。

/** 同じ言語か（zh は簡体字と繁体字を分け、ほかは地域を無視する） */
function sameLanguage(a: string, b: string): boolean {
  if (!a || !b) return false;
  const norm = (x: string) => {
    const l = x.toLowerCase();
    if (l.startsWith("zh")) return /hant|tw|hk/.test(l) ? "zh-hant" : "zh-hans";
    return l.split("-")[0];
  };
  return norm(a) === norm(b);
}

const BING_NEWS = "https://www.bing.com/news/search";

/**
 * Bing ニュースの市場（言語-国）。結果が返ることを確かめたものと、Bing が案内している市場。
 * 中国本土（zh-CN）は RSS が空なので含めない
 */
const MARKETS = new Set([
  "en-US", "en-GB", "en-CA", "en-AU", "en-IN", "en-NZ", "en-PH", "en-ZA", "en-MY", "en-ID",
  "ja-JP", "ko-KR", "zh-SG", "zh-TW", "zh-HK",
  "es-ES", "es-MX", "es-US", "es-AR", "es-CL", "pt-BR",
  "fr-FR", "fr-CA", "fr-BE", "fr-CH", "de-DE", "de-AT", "de-CH", "it-IT",
  "ar-SA", "hi-IN", "id-ID", "ru-RU", "tr-TR",
]);

/** 言語ごとの、国が合わないときの市場 */
const DEFAULT_MARKET: Record<string, string> = {
  en: "en-US",
  ja: "ja-JP",
  ko: "ko-KR",
  "zh-Hans": "zh-SG",
  "zh-Hant": "zh-TW",
  es: "es-ES",
  "pt-BR": "pt-BR",
  ar: "ar-SA",
  hi: "hi-IN",
  id: "id-ID",
  // マレー語の市場はないので、マレーシアの英語の市場
  ms: "en-MY",
  fr: "fr-FR",
  de: "de-DE",
  it: "it-IT",
  ru: "ru-RU",
  tr: "tr-TR",
};

/** Feedian の言語（en, zh-Hans, pt-BR…）と国コードから、Bing の市場。国が合わなければその言語の代表の市場 */
export function newsMarket(lang: string, regions: readonly string[]): string {
  const base = lang.startsWith("zh") ? "zh" : lang.split("-")[0] ?? "en";
  for (const r of regions) {
    const m = `${base}-${r.toUpperCase()}`;
    // 簡体字の利用者に繁体字の市場（香港・台湾）を選ばない
    if (lang === "zh-Hans" && m !== "zh-SG") continue;
    if (lang === "zh-Hant" && m === "zh-SG") continue;
    if (MARKETS.has(m)) return m;
  }
  return DEFAULT_MARKET[lang] ?? DEFAULT_MARKET[base] ?? "en-US";
}

/** ラテン文字で書く言語 */
const LATIN_LANGS = new Set(["en", "es", "pt", "fr", "de", "it", "id", "tr", "vi", "fil", "sw", "ms"]);

/**
 * 検索語の言語：読む言語のうち、検索語の文字から推定した言語に合うもの。
 * 推定と合わなければ（ラテン文字の短い語は言語を見分けにくい）、ラテン文字だけの検索語なら
 * 読む言語のうちラテン文字の言語の1番目、そうでなければ読む言語の1番目
 */
export function newsLanguage(query: string, detected: string, languages: readonly string[], fallback: string): string {
  const hit = languages.find((l) => sameLanguage(detected, l));
  if (hit) return hit;
  const latinOnly = /\p{Script=Latin}/u.test(query) && !/[^\p{Script=Latin}\p{N}\p{P}\p{Zs}\p{S}]/u.test(query);
  if (latinOnly) return languages.find((l) => LATIN_LANGS.has(l.split("-")[0] ?? "")) ?? (LATIN_LANGS.has(fallback.split("-")[0] ?? "") ? fallback : "en");
  return languages[0] ?? fallback;
}

/** キーワードのニュースのフィードの URL（新しい順） */
export function newsFeedUrl(query: string, market: string): string {
  return `${BING_NEWS}?q=${encodeURIComponent(query.trim())}&format=rss&mkt=${market}&qft=${encodeURIComponent('sortbydate="1"')}`;
}

/** キーワードのニュースのフィードか */
export function isNewsFeedUrl(url: string): boolean {
  try {
    const u = new URL(url);
    return /(^|\.)bing\.com$/.test(u.hostname) && u.pathname === "/news/search" && u.searchParams.get("format") === "rss";
  } catch {
    return false;
  }
}

/** キーワードのニュースのフィードの、検索語と市場 */
export function newsFeedQuery(url: string): { query: string; market: string } | null {
  if (!isNewsFeedUrl(url)) return null;
  const u = new URL(url);
  return { query: u.searchParams.get("q") ?? "", market: u.searchParams.get("mkt") ?? "" };
}

/** Bing を経由するリンクなら、元の記事の URL に戻す。そうでなければそのまま */
export function unwrapNewsLink(link: string): string {
  try {
    const u = new URL(link);
    if (!/(^|\.)bing\.com$/.test(u.hostname) || !u.pathname.toLowerCase().startsWith("/news/apiclick")) return link;
    const real = u.searchParams.get("url");
    return real && /^https?:\/\//i.test(real) ? real : link;
  } catch {
    return link;
  }
}
