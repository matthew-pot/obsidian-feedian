// 検索語が特定のサイトの名前かどうかを、Google ニュースの検索の RSS で見分ける。Obsidian に依存しない。
// 結果の記事にはどれも配信元の名前と URL が付く。サイトの名前で探すと、結果はそのサイトの記事でほぼ埋まる。
// 話題で探したときは、いろいろな配信元に散らばる（2026-12 に約70語で確認。話題では最大でも43%）。

import { googleNewsParams } from "./site";

export interface NewsSource {
  name: string;
  url: string;
}

/** 記事がこれより少ないときは、割合では決めない */
const MIN_ARTICLES = 30;
const MIN_SHARE = 0.5;

/** ほかの媒体の記事を載せる配信元と、SNS。結果の多くを占めても、探しているサイトとは言えない（名前が合えば別） */
const AGGREGATORS =
  /(^|\.)(news\.yahoo\.co\.jp|finance\.yahoo\.(co\.jp|com)|yahoo\.com|msn\.com|prtimes\.jp|smt\.docomo\.ne\.jp|auone\.jp|news\.livedoor\.com|nicovideo\.jp|smartnews\.com|newsbreak\.com|prnewswire\.com|businesswire\.com|globenewswire\.com|youtube\.com|youtu\.be|facebook\.com|instagram\.com|x\.com|legacy\.com|naver\.com|daum\.net|sohu\.com|163\.com|qq\.com)$/;

/** ことばの Google ニュースの検索の RSS */
export function googleNewsSearchUrl(query: string, market: string): string {
  const p = googleNewsParams(market);
  return `https://news.google.com/rss/search?q=${encodeURIComponent(query.trim())}&hl=${p.hl}&gl=${p.gl}&ceid=${encodeURIComponent(p.ceid)}`;
}

/** 検索の RSS にある記事の配信元（記事の数だけ） */
export function newsSources(xml: string): NewsSource[] {
  const doc = new DOMParser().parseFromString(xml, "application/xml");
  return [...Array.from(doc.getElementsByTagName("source"))]
    .map((s) => ({ name: s.textContent?.trim() ?? "", url: s.getAttribute("url") ?? "" }))
    .filter((s) => /^https?:\/\//i.test(s.url));
}

/** 比べるための名前：「国立天文台(NAOJ)」「4Gamer.net」「The Verge」のかっこ・ドメインの末尾・冠詞・記号を除く */
function nameKey(s: string): string {
  return s
    .normalize("NFKC")
    .toLowerCase()
    .replace(/\s*\([^)]*\)\s*$/, "")
    .replace(/\.(com|net|org|jp|co\.jp|io|dev)$/, "")
    .replace(/^the\s+/, "")
    .replace(/[\p{P}\p{S}\s]/gu, "");
}

/** 検索語が指しているサイト。配信元の名前が検索語と同じか、記事の半分以上が同じサイトのもの。無ければ null */
export function siteNamedBy(query: string, sources: NewsSource[]): NewsSource | null {
  const groups = new Map<string, { n: number; source: NewsSource }>();
  for (const source of sources) {
    let host: string;
    try {
      host = new URL(source.url).hostname.replace(/^www\./, "");
    } catch {
      continue;
    }
    const g = groups.get(host) ?? { n: 0, source };
    g.n++;
    groups.set(host, g);
  }
  const ranked = [...groups].sort((a, b) => b[1].n - a[1].n);
  const q = nameKey(query);
  const named = q ? ranked.find(([, g]) => nameKey(g.source.name) === q) : undefined;
  if (named) return named[1].source;
  const top = ranked[0];
  if (!top || AGGREGATORS.test(top[0]) || sources.length < MIN_ARTICLES || top[1].n / sources.length < MIN_SHARE) return null;
  return top[1].source;
}
