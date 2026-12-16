// ウェブで見つけた情報源から、購読できるフィードを探して確かめる。
// AI はサイトを挙げるだけで、フィードの有無はここで実際に取得して決める（推測に頼らない）。
// 順に試す：AI が挙げたフィード → YouTube のチャンネル（ショートを除いた一覧）→ ページの <link rel="alternate"> → よくある場所。

import { parseFeed, discoverFeeds, youtubeUploadsFeed, type ParsedFeed } from "./parse";
import type { WebSource } from "../ai";

export interface FoundFeed {
  url: string;
  title: string;
  siteUrl: string;
  /** フィードが示す言語（無ければ空） */
  language: string;
  kind: "article" | "video";
  /** 1日あたりの記事数の目安 */
  perDay: number;
  why: string;
}

export type Fetcher = (url: string) => Promise<{ status: number; text: string }>;

/** フィードが無いと言われがちなサイトでも、ここにあることが多い */
const COMMON_PATHS = ["/feed", "/rss", "/feed/", "/rss.xml", "/index.xml", "/feed.xml", "/atom.xml", "/index.rdf"];
/** 最新の記事がこれより古いフィードは、止まっているとみなす */
const STALE_DAYS = 90;
/** これより多いと、一つのフィードで列が埋まる */
const MAX_PER_DAY = 40;

function abs(u: string, base?: string): string | null {
  try {
    return new URL(u, base).href;
  } catch {
    return null;
  }
}

/** YouTube のチャンネル（@ハンドル・/channel/・/c/ の URL）なら、そのページからチャンネル id を読む */
async function youtubeFeeds(src: WebSource, get: Fetcher): Promise<string[]> {
  const raw = src.youtube || (/youtube\.com\//.test(src.site) ? src.site : "");
  if (!raw) return [];
  const direct = /(?:channel_id=|\/channel\/)(UC[\w-]{22})/.exec(raw)?.[1];
  let id = direct;
  if (!id) {
    const page = raw.startsWith("@") ? `https://www.youtube.com/${raw}` : abs(raw);
    if (!page) return [];
    const res = await get(page).catch(() => null);
    id = res && res.status === 200 ? (/channel_id=(UC[\w-]{22})/.exec(res.text)?.[1] ?? /"externalId":"(UC[\w-]{22})"/.exec(res.text)?.[1]) : undefined;
  }
  return id ? [youtubeUploadsFeed(id), `https://www.youtube.com/feeds/videos.xml?channel_id=${id}`] : [];
}

function checkFeed(parsed: ParsedFeed): { ok: boolean; perDay: number } {
  const dates = parsed.items.map((i) => (i.published ? Date.parse(i.published) : NaN)).filter((d) => !Number.isNaN(d));
  if (!parsed.items.length) return { ok: false, perDay: 0 };
  if (dates.length && Date.now() - Math.max(...dates) > STALE_DAYS * 86400000) return { ok: false, perDay: 0 };
  const span = dates.length >= 2 ? Math.max((Math.max(...dates) - Math.min(...dates)) / 86400000, 1) : 1;
  const perDay = dates.length >= 2 ? Math.round(((dates.length - 1) / span) * 10) / 10 : 0;
  return { ok: perDay <= MAX_PER_DAY, perDay };
}

/** 一つの情報源から、確かめたフィードを一つ返す。見つからなければ null */
export async function resolveSource(src: WebSource, fetcher: Fetcher): Promise<FoundFeed | null> {
  const cache = new Map<string, Promise<{ status: number; text: string }>>();
  const get: Fetcher = (u) => {
    if (!cache.has(u)) cache.set(u, fetcher(u));
    return cache.get(u)!;
  };
  const tried = new Set<string>();
  const queue: string[] = [];
  const push = (u: string | null) => {
    if (u && !tried.has(u)) {
      tried.add(u);
      queue.push(u);
    }
  };
  push(src.feed ? abs(src.feed) : null);
  for (const u of await youtubeFeeds(src, get)) push(u);
  const site = abs(src.site);
  let pageHtml = "";
  if (site && !/youtube\.com\//.test(site)) {
    const res = await get(site).catch(() => null);
    if (res && res.status === 200) {
      pageHtml = res.text;
      push(site); // サイトの URL 自体がフィードのこともある
      for (const u of discoverFeeds(pageHtml, site)) push(u);
    }
    const origin = new URL(site).origin;
    for (const p of COMMON_PATHS) push(origin + p);
  }
  for (const url of queue.slice(0, 12)) {
    const res = await get(url).catch(() => null);
    if (!res || res.status !== 200 || !res.text) continue;
    let parsed: ParsedFeed;
    try {
      parsed = parseFeed(res.text, url);
    } catch {
      continue;
    }
    const check = checkFeed(parsed);
    if (!check.ok) continue;
    const video = parsed.items.some((i) => i.videoId);
    return {
      url,
      title: (video ? src.name || parsed.title : parsed.title || src.name) || new URL(url).hostname,
      siteUrl: parsed.siteUrl || site || "",
      language: parsed.language ?? "",
      kind: video ? "video" : "article",
      perDay: check.perDay,
      why: src.why,
    };
  }
  return null;
}

/** 話題で探したフィードを、購読する順に：検索語の言語の記事 → ほかの言語の記事 → 動画。同じなら AI が挙げた順 */
export function rankFound(found: readonly FoundFeed[], sameLang: (language: string) => boolean): FoundFeed[] {
  const rank = (f: FoundFeed) => (f.kind === "video" ? 2 : 0) + (f.language && sameLang(f.language) ? 0 : 1);
  return [...found].sort((a, b) => rank(a) - rank(b));
}
