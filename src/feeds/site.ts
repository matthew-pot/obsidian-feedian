// フィードの無いサイトの更新を、記事として購読する。Obsidian に依存しない（DOMParser を使う）。
//
// 順に試す（どれも、サイトが自動の読み込みを許している範囲だけを読む。断られたら回避しない）：
//   sitemap：サイトマップ（robots.txt が示すもの・よくある場所）の、日付の新しいページ
//   page   ：トップページなどに並ぶ、記事らしいリンク。前回からの差分を新しい記事にする
//   news   ：サイトが自動の読み込みを断るとき。Google ニュースの site: 検索（漏れが少ない）を一覧にし、
//            同じ題の記事が Bing ニュースの site: 検索にあれば、要約・元の記事の URL・画像をそこから足す

import { absolutize, clip, htmlToText, type ParsedFeed, type ParsedItem } from "./parse";

export type WatchMode = "sitemap" | "page" | "news";

// ---- Google ニュース ----

const GOOGLE_NEWS = "https://news.google.com/rss/search";

/** Google ニュースの言語と国の指定（hl・gl・ceid）。市場は Bing と同じ「言語-国」の形 */
export function googleNewsParams(market: string): { hl: string; gl: string; ceid: string } {
  const [l = "en", c = "US"] = market.split("-");
  const lang = l.toLowerCase();
  const gl = c.toUpperCase();
  if (lang === "zh") {
    const hant = gl === "TW" || gl === "HK";
    return { hl: `zh-${hant ? "TW" : "CN"}`, gl, ceid: `${gl}:zh-${hant ? "Hant" : "Hans"}` };
  }
  // ラテンアメリカのスペイン語とブラジルのポルトガル語は、地域の言語の id を使う
  if (lang === "pt") return { hl: `pt-${gl === "PT" ? "PT" : "BR"}`, gl, ceid: `${gl}:${gl === "PT" ? "pt-150" : "pt-419"}` };
  if (lang === "es" && gl !== "ES") return { hl: "es-419", gl, ceid: `${gl}:es-419` };
  if (lang === "en") return { hl: `en-${gl}`, gl, ceid: `${gl}:en` };
  return { hl: lang, gl, ceid: `${gl}:${lang}` };
}

/** サイトの新しい記事の、Google ニュースの検索の RSS */
export function googleNewsSiteUrl(host: string, market: string): string {
  const p = googleNewsParams(market);
  return `${GOOGLE_NEWS}?q=${encodeURIComponent(`site:${host}`)}&hl=${p.hl}&gl=${p.gl}&ceid=${encodeURIComponent(p.ceid)}`;
}

/** Google ニュースの検索の RSS の、Bing と同じ形の市場（言語-国） */
export function googleNewsMarket(url: string): string {
  try {
    const u = new URL(url);
    const lang = (u.searchParams.get("hl") ?? "en").split("-")[0] ?? "en";
    return `${lang}-${(u.searchParams.get("gl") ?? "US").toUpperCase()}`;
  } catch {
    return "en-US";
  }
}

/** Google ニュースを経由するリンク（開くと元の記事へ転送される。ページとしては読めない） */
export function isGoogleNewsLink(url: string): boolean {
  try {
    return new URL(url).hostname === "news.google.com";
  } catch {
    return false;
  }
}

/** Google ニュースの RSS の、記事の配信元の名前（<source>） */
export function googleSourceName(xml: string): string {
  const doc = new DOMParser().parseFromString(xml, "application/xml");
  return doc.getElementsByTagName("source")[0]?.textContent?.trim() ?? "";
}

/** 題を比べるための形（大文字小文字・記号・空白を無視する） */
export function normTitle(s: string): string {
  return s.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
}

/** Google ニュースの題の末尾の「 - 配信元」を外す */
export function stripSource(title: string, source: string): string {
  if (!source) return title;
  for (const sep of [" - ", " – ", " | "]) {
    if (title.endsWith(sep + source)) return title.slice(0, -(sep + source).length).trim();
  }
  return title;
}

/** そのサイトの URL か（www. の有無を問わない。下の階層のサブドメインも含める） */
export function sameSite(url: string, host: string): boolean {
  try {
    const h = new URL(url).hostname.replace(/^www\./, "");
    const want = host.replace(/^www\./, "");
    return h === want || h.endsWith("." + want);
  } catch {
    return false;
  }
}

/**
 * Google ニュースの一覧に、Bing ニュースの同じ題の記事の要約・元の URL・画像を足す。
 * Google に無く Bing にだけある記事も加える。Google の記事の識別子（guid）は変えない（取り込み済みかを確かめるのに使う）
 */
export function mergeNews(google: ParsedFeed | null, source: string, bing: ParsedFeed | null, host: string): ParsedItem[] {
  const bingItems = (bing?.items ?? []).filter((i) => sameSite(i.link, host));
  const byTitle = new Map(bingItems.map((i) => [normTitle(i.title), i]));
  const used = new Set<ParsedItem>();
  const out: ParsedItem[] = (google?.items ?? []).map((g) => {
    const title = stripSource(g.title, source);
    const b = byTitle.get(normTitle(title));
    if (b) used.add(b);
    // Google の説明は題へのリンクと配信元だけなので、使わない
    return { ...g, title, link: b?.link || g.link, html: b?.html ?? "", summary: b?.summary ?? "", thumbnail: b?.thumbnail ?? null, author: null };
  });
  for (const b of bingItems) if (!used.has(b)) out.push({ ...b, guid: b.link || b.guid, author: null });
  return out;
}

// ---- サイトマップ ----

export interface SitemapEntry {
  loc: string;
  /** 更新日（ニュースのサイトマップなら公開日） */
  date: string | null;
  /** ニュースのサイトマップの題 */
  title: string | null;
}

/** サイトマップを読む。urlset（ページ）と sitemapindex（子のサイトマップ）。サイトマップでなければ null */
export function parseSitemap(xml: string): { urls: SitemapEntry[]; sitemaps: SitemapEntry[] } | null {
  const doc = new DOMParser().parseFromString(xml.replace(/^\uFEFF/, "").trimStart(), "application/xml");
  if (doc.getElementsByTagName("parsererror").length) return null;
  const root = doc.documentElement?.localName;
  if (root !== "urlset" && root !== "sitemapindex") return null;
  // 大きなサイトマップ（数万件）でも遅くならないよう、一覧を作らずに順にたどる
  const find = (el: Element, name: string): Element | null => {
    for (let c = el.firstElementChild; c; c = c.nextElementSibling) {
      const hit = c.localName === name ? c : find(c, name);
      if (hit) return hit;
    }
    return null;
  };
  const child = (el: Element, name: string) => find(el, name)?.textContent?.trim() || null;
  const entries = (tag: string) => {
    const out: SitemapEntry[] = [];
    for (let e = doc.documentElement.firstElementChild; e; e = e.nextElementSibling) {
      if (e.localName !== tag) continue;
      const loc = child(e, "loc") ?? "";
      if (/^https?:\/\//i.test(loc)) out.push({ loc, date: child(e, "publication_date") ?? child(e, "lastmod"), title: child(e, "title") });
    }
    return out;
  };
  return root === "urlset" ? { urls: entries("url"), sitemaps: [] } : { urls: [], sitemaps: entries("sitemap") };
}

/** 子のサイトマップから、新しい記事がありそうなものを選ぶ（日付の新しいもの・記事やニュースの名前のもの） */
export function pickChildSitemaps(list: SitemapEntry[], max = 3): string[] {
  const skip = /(categor|tag|author|user|page-sitemap|wp-sitemap-(taxonomies|users)|product|image|video|attachment)/i;
  const wanted = list.filter((s) => !skip.test(s.loc));
  const prefer = (s: SitemapEntry) => (/(news|post|article|blog|stor(y|ies))/i.test(s.loc) ? 1 : 0);
  // 番号の付いたもの（post-sitemap3.xml・wp-sitemap-posts-post-2.xml）は、大きいほど新しい
  const num = (s: SitemapEntry) => Number(/(\d+)\.xml/i.exec(s.loc)?.[1] ?? 0);
  return wanted
    .sort((a, b) => (b.date ?? "").localeCompare(a.date ?? "") || prefer(b) - prefer(a) || num(b) - num(a))
    .slice(0, max)
    .map((s) => s.loc);
}

/** サイトマップの探し場所（robots.txt の Sitemap: が先） */
export function sitemapCandidates(origin: string, robots: string): string[] {
  const fromRobots = [...robots.matchAll(/^\s*sitemap:\s*(\S+)/gim)].map((m) => m[1] ?? "").filter((u) => /^https?:\/\//i.test(u));
  const common = ["/news-sitemap.xml", "/sitemap-news.xml", "/sitemap_index.xml", "/sitemap.xml", "/wp-sitemap.xml"].map((p) => origin + p);
  return [...new Set([...fromRobots, ...common])];
}

// ---- ページの記事のリンク ----

/** 記事ではないページ（一覧・案内・ログインなど） */
const NOT_ARTICLE =
  /\/(tags?|categor(y|ies)|authors?|page|search|login|log-in|signin|sign-in|signup|sign-up|register|subscribe|newsletter|about|contact|privacy|terms|legal|cookies?|feed|rss|wp-(admin|content|json|login)|cdn-cgi|account|cart|shop|store|donate|careers?|jobs|events?|team|staff|people|topics?|sections?|archives?|index)(\/|$|\.)/i;
const ASSET = /\.(jpe?g|png|gif|webp|svg|pdf|zip|mp[34]|css|js|xml|json|ico)$/i;

/** 記事らしい URL か：日付・長い数字・3語以上の名前（slug）を含む */
export function articleLikeUrl(url: string, host: string): boolean {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return false;
  }
  if (!/^https?:$/.test(u.protocol) || !sameSite(u.href, host)) return false;
  const path = decodeURIComponent(u.pathname);
  if (path === "/" || NOT_ARTICLE.test(path) || ASSET.test(path)) return false;
  const last = path.split("/").filter(Boolean).pop() ?? "";
  return /\/20\d\d[/-]\d\d/.test(path) || /\d{4,}/.test(last) || last.split(/[-_]/).filter(Boolean).length >= 3;
}

/** ページの中の、記事らしいリンク（ページの上から順、重複なし。リンクの文字が短すぎるものは除く） */
export function articleLinks(html: string, pageUrl: string): string[] {
  let host = "";
  try {
    host = new URL(pageUrl).hostname;
  } catch {
    return [];
  }
  const doc = new DOMParser().parseFromString(html, "text/html");
  doc.querySelectorAll("nav, header, footer, aside, [role=navigation]").forEach((e) => e.remove());
  const out: string[] = [];
  doc.querySelectorAll("a[href]").forEach((a) => {
    const abs = absolutize(a.getAttribute("href") ?? "", pageUrl);
    if (!abs) return;
    const u = new URL(abs);
    u.hash = "";
    const href = u.href;
    const text = (a.textContent ?? "").replace(/\s+/g, " ").trim();
    const label = text || a.querySelector("img")?.getAttribute("alt") || "";
    if (label.length < 8 || href === pageUrl || out.includes(href) || !articleLikeUrl(href, host)) return;
    out.push(href);
  });
  return out;
}

// ---- 記事のページ ----

export interface PageMeta {
  title: string;
  description: string;
  image: string | null;
  published: string | null;
  siteName: string;
  /** 記事のページか（og:type=article・公開日・JSON-LD の記事） */
  isArticle: boolean;
}

const ARTICLE_TYPES = /^(article|newsarticle|blogposting|reportagenewsarticle|analysisnewsarticle|scholarlyarticle|report|techarticle|liveblogposting)$/i;

function jsonLd(doc: Document): Record<string, unknown>[] {
  const out: Record<string, unknown>[] = [];
  const walk = (v: unknown) => {
    if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === "object") {
      out.push(v as Record<string, unknown>);
      const graph = (v as Record<string, unknown>)["@graph"];
      if (graph) walk(graph);
    }
  };
  doc.querySelectorAll('script[type="application/ld+json"]').forEach((s) => {
    try {
      walk(JSON.parse(s.textContent ?? ""));
    } catch {
      // 壊れた JSON-LD は無視する
    }
  });
  return out;
}

function toIso(s: string | null | undefined): string | null {
  if (!s) return null;
  const t = Date.parse(s);
  return Number.isNaN(t) ? null : new Date(t).toISOString();
}

/** 記事のページの題・説明・代表の画像・公開日 */
export function pageMeta(html: string, url: string): PageMeta {
  const doc = new DOMParser().parseFromString(html, "text/html");
  const meta = (sel: string) => doc.querySelector(sel)?.getAttribute("content")?.trim() || "";
  const ld = jsonLd(doc);
  const article = ld.find((o) => [o["@type"]].flat().some((t) => typeof t === "string" && ARTICLE_TYPES.test(t)));
  const ldStr = (k: string): string => {
    const v = article?.[k];
    return typeof v === "string" ? v : "";
  };
  const ldImage = ((): string => {
    const img: unknown = article?.["image"];
    const first: unknown = Array.isArray(img) ? (img as unknown[])[0] : img;
    if (typeof first === "string") return first;
    const url = first && typeof first === "object" ? (first as Record<string, unknown>)["url"] : undefined;
    return typeof url === "string" ? url : "";
  })();
  const published = toIso(
    meta('meta[property="article:published_time" i]') ||
      ldStr("datePublished") ||
      meta('meta[name="date" i]') ||
      meta('meta[itemprop="datePublished" i]') ||
      doc.querySelector("article time[datetime], time[datetime]")?.getAttribute("datetime"),
  );
  const title = (meta('meta[property="og:title" i]') || ldStr("headline") || doc.querySelector("title")?.textContent || "").replace(/\s+/g, " ").trim();
  const description = meta('meta[property="og:description" i]') || meta('meta[name="description" i]') || ldStr("description");
  const rawImage = meta('meta[property="og:image" i]') || meta('meta[name="twitter:image" i]') || ldImage;
  const ogType = meta('meta[property="og:type" i]');
  return {
    title,
    description: clip(htmlToText(description), 300),
    image: rawImage ? absolutize(rawImage, url) : null,
    published,
    siteName: meta('meta[property="og:site_name" i]'),
    isArticle: /article/i.test(ogType) || !!article || !!meta('meta[property="article:published_time" i]'),
  };
}

/** 記事のページの情報から、取り込む記事を作る */
export function pageItem(url: string, m: Pick<PageMeta, "title" | "description" | "image" | "published">): ParsedItem {
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  return {
    guid: url,
    title: m.title,
    link: url,
    published: m.published,
    html: m.description ? `<p>${esc(m.description)}</p>` : "",
    summary: m.description,
    thumbnail: m.image,
    author: null,
    videoId: null,
  };
}

/** URL の最後の部分から作る仮の題（ページが読めないときの、サイトマップの記事） */
export function titleFromUrl(url: string): string {
  try {
    const last = decodeURIComponent(new URL(url).pathname).split("/").filter(Boolean).pop() ?? "";
    const words = last.replace(/\.(html?|php|aspx?)$/i, "").split(/[-_]+/).filter(Boolean).join(" ");
    return words ? words.charAt(0).toUpperCase() + words.slice(1) : url;
  } catch {
    return url;
  }
}
