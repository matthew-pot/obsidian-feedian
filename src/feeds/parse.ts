// RSS 2.0・RSS 1.0（RDF）・Atom・YouTube のフィードを読む。DOMParser を使う（Obsidian とテストの jsdom の両方にある）。

import { parseFeedDate } from "./dates";
import { unwrapNewsLink } from "./news";
import { firstImage, usableImage } from "../thumbnail";

export interface ParsedItem {
  guid: string;
  title: string;
  link: string;
  published: string | null;
  /** 本文の HTML（content:encoded / atom content / description のうち最も長いもの） */
  html: string;
  /** 要約の文字列（タグを除いたもの、最大 300 文字） */
  summary: string;
  thumbnail: string | null;
  author: string | null;
  /** YouTube の動画 id */
  videoId: string | null;
}

export interface ParsedFeed {
  title: string;
  siteUrl: string | null;
  /** フィードが示す言語（language / xml:lang）。なければ null */
  language: string | null;
  items: ParsedItem[];
}

const NS_MEDIA = "http://search.yahoo.com/mrss/";
const NS_YT = "http://www.youtube.com/xml/schemas/2015";

function byLocal(el: Element | Document, name: string): Element[] {
  return Array.from(el.getElementsByTagName("*")).filter((e) => e.localName === name);
}
function childByLocal(el: Element, name: string): Element | null {
  for (const c of Array.from(el.children)) if (c.localName === name) return c;
  return null;
}
function childText(el: Element, name: string): string {
  return childByLocal(el, name)?.textContent?.trim() ?? "";
}

export function htmlToText(html: string): string {
  if (!html) return "";
  const doc = new DOMParser().parseFromString(html, "text/html");
  doc.querySelectorAll("script, style, noscript").forEach((e) => e.remove());
  return (doc.body?.textContent ?? "").replace(/\s+/g, " ").trim();
}

export { firstImage };

/**
 * 記事の題を、ふつうの文字にする。題に HTML を入れるフィード（<i><em>作品名</em></i>、&amp; や &#8217; の二重の変換）がある。
 * 外すのは文字の飾りのタグだけ（「List<T>」のような、題そのものの記号は残す）
 */
export function titleText(raw: string): string {
  const s = raw.replace(/<\/?(?:i|em|b|strong|u|s|span|sup|sub|small|mark|cite|q|code|br|wbr|font)(?:\s[^<>]*)?\/?>/gi, "");
  return (/&(?:#\d+|#x[\da-f]+|[a-z][a-z\d]*);/i.test(s) ? htmlToText(s.replace(/</g, "&lt;")) : s).replace(/\s+/g, " ").trim();
}

export function absolutize(url: string, base: string): string | null {
  try {
    const u = new URL(url, base);
    return u.protocol === "http:" || u.protocol === "https:" ? u.href : null;
  } catch {
    return null;
  }
}

function toIso(s: string): string | null {
  if (!s) return null;
  const t = parseFeedDate(s);
  return Number.isNaN(t) ? null : new Date(t).toISOString();
}

function longest(...xs: string[]): string {
  return xs.reduce((a, b) => (b.length > a.length ? b : a), "");
}

/** フィードが示す画像の URL を、記事の URL から絶対にし、写真でないもの（アイコンなど）は除く */
function feedImage(url: string | null, base: string): string | null {
  const abs = url ? absolutize(url.trim(), base) : null;
  return abs && usableImage(abs) ? abs : null;
}

function mediaThumb(el: Element, base: string): string | null {
  for (const t of Array.from(el.getElementsByTagNameNS(NS_MEDIA, "thumbnail"))) {
    const u = feedImage(t.getAttribute("url"), base);
    if (u) return u;
  }
  for (const c of Array.from(el.getElementsByTagNameNS(NS_MEDIA, "content"))) {
    const medium = c.getAttribute("medium");
    const type = c.getAttribute("type") ?? "";
    // 拡張子で画像と分かる media:content も使う（medium・type を書かないフィードがある）
    const url = c.getAttribute("url");
    if (medium === "image" || type.startsWith("image/") || (!medium && !type && /\.(jpe?g|png|webp|gif|avif)(\?|$)/i.test(url ?? ""))) {
      const u = feedImage(url, base);
      if (u) return u;
    }
  }
  return null;
}

function enclosureImage(el: Element, base: string): string | null {
  for (const e of Array.from(el.children)) {
    if (e.localName === "enclosure" && (e.getAttribute("type") ?? "").startsWith("image/")) {
      const u = feedImage(e.getAttribute("url"), base);
      if (u) return u;
    }
  }
  return null;
}

export function parseFeed(xml: string, feedUrl: string): ParsedFeed {
  const doc = new DOMParser().parseFromString(xml, "application/xml");
  if (doc.getElementsByTagName("parsererror").length > 0) throw new Error("Not a valid feed (XML parse error)");
  const root = doc.documentElement;
  const kind = root.localName === "feed" ? "atom" : root.localName === "rss" ? "rss" : root.localName === "RDF" ? "rdf" : null;
  if (!kind) throw new Error("Not a feed");

  if (kind === "atom") {
    const title = childText(root, "title");
    let siteUrl: string | null = null;
    for (const l of Array.from(root.children)) {
      if (l.localName === "link" && (l.getAttribute("rel") ?? "alternate") === "alternate") siteUrl = l.getAttribute("href");
    }
    const items = byLocal(root, "entry").map((e): ParsedItem => {
      let link = "";
      for (const l of Array.from(e.children)) {
        if (l.localName === "link" && (l.getAttribute("rel") ?? "alternate") === "alternate") link = l.getAttribute("href") ?? "";
      }
      const videoId = e.getElementsByTagNameNS(NS_YT, "videoId")[0]?.textContent?.trim() ?? null;
      const mediaDesc = e.getElementsByTagNameNS(NS_MEDIA, "description")[0]?.textContent ?? "";
      const content = childText(e, "content");
      const summaryRaw = childText(e, "summary");
      // YouTube の説明文は素の文字列なので、段落の HTML にする
      const html = longest(content, summaryRaw) || (mediaDesc ? textToHtml(mediaDesc) : "");
      const base = link || feedUrl;
      return {
        guid: childText(e, "id") || link,
        title: titleText(childText(e, "title")),
        link: absolutize(link, feedUrl) ?? link,
        published: toIso(childText(e, "published") || childText(e, "updated")),
        html,
        summary: clip(htmlToText(summaryRaw) || htmlToText(mediaDesc || content) || htmlToText(content), 300),
        thumbnail: mediaThumb(e, base) ?? firstImage(html, base),
        author: ((a) => (a ? childText(a, "name") || null : null))(childByLocal(e, "author")),
        videoId,
      };
    });
    const language = root.getAttribute("xml:lang") || null;
    return { title, siteUrl: siteUrl ? absolutize(siteUrl, feedUrl) : null, language, items };
  }

  const channel = kind === "rss" ? childByLocal(root, "channel") : childByLocal(root, "channel");
  const title = channel ? childText(channel, "title") : "";
  const siteUrl = channel ? childText(channel, "link") || null : null;
  const itemEls = kind === "rss" && channel ? Array.from(channel.children).filter((c) => c.localName === "item") : byLocal(root, "item");
  const items = itemEls.map((e): ParsedItem => {
    // Bing ニュースの経由のリンクは、元の記事に戻す（経由のたびに変わる値を含むので、識別子にも元の URL を使う）
    const link = unwrapNewsLink(childText(e, "link") || e.getAttribute("rdf:about") || "");
    const encoded = childText(e, "encoded"); // content:encoded
    const description = childText(e, "description");
    const html = longest(encoded, description);
    const base = link || feedUrl;
    return {
      guid: childText(e, "guid") || link || childText(e, "title"),
      title: titleText(childText(e, "title")),
      link: absolutize(link, feedUrl) ?? link,
      published: toIso(childText(e, "pubDate") || childText(e, "date") || childText(e, "published") || childText(e, "updated")),
      html,
      // 説明が画像だけのフィードもあるので、文字が無ければ本文から取る
      summary: clip(htmlToText(description) || htmlToText(encoded), 300),
      // News:Image・News:Source は Bing ニュースの、記事の画像と配信元
      thumbnail: mediaThumb(e, base) ?? enclosureImage(e, base) ?? firstImage(html, base) ?? feedImage(childText(e, "Image").replace(/^http:\/\//, "https://"), base),
      author: childText(e, "creator") || childText(e, "author") || childText(e, "Source") || null,
      videoId: null,
    };
  });
  const language = (channel ? childText(channel, "language") : "") || null;
  return { title, siteUrl: siteUrl ? absolutize(siteUrl, feedUrl) : null, language, items };
}

export function clip(s: string, n: number): string {
  if (s.length <= n) return s;
  return s.slice(0, n - 1).trimEnd() + "…";
}

function textToHtml(text: string): string {
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  return text
    .split(/\n{2,}/)
    .map((p) => `<p>${esc(p).replace(/\n/g, "<br>")}</p>`)
    .join("");
}

/** HTML のページから、フィードの所在（rel="alternate"）を探す。 */
export function discoverFeeds(html: string, pageUrl: string): string[] {
  const doc = new DOMParser().parseFromString(html, "text/html");
  const out: string[] = [];
  doc.querySelectorAll('link[rel~="alternate"]').forEach((l) => {
    const type = (l.getAttribute("type") ?? "").toLowerCase();
    if (!/rss|atom|xml/.test(type)) return;
    const href = l.getAttribute("href");
    const abs = href ? absolutize(href, pageUrl) : null;
    if (abs && !out.includes(abs)) out.push(abs);
  });
  return out;
}

/** ページの <link rel="icon"> などから、ファビコンの URL を良い順に返す（小さな正方形の icon を先に、apple-touch-icon を後に） */
export function discoverIcons(html: string, pageUrl: string): string[] {
  const doc = new DOMParser().parseFromString(html, "text/html");
  const found: { url: string; score: number }[] = [];
  doc.querySelectorAll("link[rel][href]").forEach((l) => {
    const rel = (l.getAttribute("rel") ?? "").toLowerCase().split(/\s+/);
    const isIcon = rel.includes("icon");
    const isTouch = rel.includes("apple-touch-icon") || rel.includes("apple-touch-icon-precomposed");
    if (!isIcon && !isTouch) return;
    const abs = absolutize(l.getAttribute("href") ?? "", pageUrl);
    if (!abs || found.some((f) => f.url === abs)) return;
    const size = Number(/(\d+)x\d+/.exec(l.getAttribute("sizes") ?? "")?.[1] ?? 0);
    // 16〜64px の icon が一番よい。大きすぎるものや apple-touch-icon は後
    const score = (isIcon ? 0 : 100) + (size === 0 ? 10 : size < 16 ? 50 : size <= 64 ? 0 : 20 + size / 100);
    found.push({ url: abs, score });
  });
  return found.sort((a, b) => a.score - b.score).map((f) => f.url);
}

/** YouTube のチャンネル・再生リストの URL をフィードの URL に変える（分かる形のときだけ）。 */
export function youtubeFeedUrl(url: string): string | null {
  try {
    const u = new URL(url);
    if (!/(^|\.)youtube\.com$/.test(u.hostname)) return null;
    const list = u.searchParams.get("list");
    if (list) return `https://www.youtube.com/feeds/videos.xml?playlist_id=${encodeURIComponent(list)}`;
    const id = /^\/channel\/(UC[\w-]+)/.exec(u.pathname)?.[1];
    if (id) return youtubeUploadsFeed(id);
  } catch {
    // URL でない
  }
  return null;
}

/**
 * チャンネルの動画のフィード。チャンネルの通常のフィード（channel_id=UC…）にはショートとライブ配信の録画が混ざるので、
 * 通常の動画だけの再生リスト（UC… の UC を UULF に替えたもの）を使う。
 */
export function youtubeUploadsFeed(channelId: string): string {
  return `https://www.youtube.com/feeds/videos.xml?playlist_id=UULF${channelId.slice(2)}`;
}

/** チャンネルの通常のフィードの URL なら、ショートとライブを除いたものに替える。そうでなければ null */
export function youtubeNoShorts(feedUrl: string): string | null {
  const id = /^https:\/\/www\.youtube\.com\/feeds\/videos\.xml\?channel_id=(UC[\w-]{22})$/.exec(feedUrl)?.[1];
  return id ? youtubeUploadsFeed(id) : null;
}
