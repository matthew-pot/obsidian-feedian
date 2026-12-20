// X（旧 Twitter）：利用者自身の X の API（v2）で、ホームのタイムライン・リスト・アカウントの投稿を取りに行く。
// 認証は OAuth 1.0a のユーザーの認証（開発者ポータルの「Keys and tokens」で発行する4つの鍵）。署名は Web Crypto で作るので、モバイルでも動く。
// X の API は、呼んだ回数ではなく読んだ投稿の数で課金される（2026 年の時点で、投稿1件あたり約 0.005 ドル）。
// そこで、ホームとアカウントは前回の続き（since_id）だけを読み、新しい投稿がなければ費用はかからない。だから短い間隔で取りに行ける。
// リストは API が since_id に対応しないので、最新の数件だけを読み、すべて新しかったときだけ次のページを読む。

import type { ParsedFeed, ParsedItem } from "./parse";

export interface XCreds {
  apiKey: string;
  apiSecret: string;
  accessToken: string;
  accessSecret: string;
}

/** 購読できる X の情報源 */
export type XSource = { kind: "home" } | { kind: "list"; id: string } | { kind: "user"; id?: string; username?: string };

export function xReady(c: XCreds): boolean {
  return !!(c.apiKey.trim() && c.apiSecret.trim() && c.accessToken.trim() && c.accessSecret.trim());
}

const X_HOSTS = /^(?:https?:\/\/)?(?:www\.|mobile\.)?(?:x|twitter)\.com(?:\/|$)/i;
/** X のパスのうち、アカウントの名前ではないもの */
const RESERVED = new Set(["home", "i", "explore", "search", "notifications", "messages", "settings", "compose", "login", "signup", "tos", "privacy", "hashtag", "intent", "share"]);

/** 入力を X の情報源として読む。読めなければ null。
 *  x:home・x:list:ID・x:user:ID（購読の URL として保存する形）、x.com/home、x.com/i/lists/ID、x.com/ハンドル、@ハンドル */
export function parseXSource(input: string): XSource | null {
  const s = input.trim();
  let m = /^x:(home|list|user)(?::(\w+))?$/i.exec(s);
  if (m) {
    const kind = (m[1] ?? "").toLowerCase();
    if (kind === "home") return { kind: "home" };
    if (!m[2]) return null;
    return kind === "list" ? { kind: "list", id: m[2] } : { kind: "user", id: m[2] };
  }
  m = /^@(\w{1,15})$/.exec(s);
  if (m?.[1]) return { kind: "user", username: m[1] };
  if (!X_HOSTS.test(s)) return null;
  const path = s.replace(X_HOSTS, "").split(/[?#]/)[0] ?? "";
  const parts = path.split("/").filter(Boolean);
  if (parts[0] === "home" || !parts.length) return { kind: "home" };
  if (parts[0] === "i" && parts[1] === "lists" && /^\d+$/.test(parts[2] ?? "")) return { kind: "list", id: parts[2] ?? "" };
  const name = parts[0] ?? "";
  if (/^\w{1,15}$/.test(name) && !RESERVED.has(name.toLowerCase())) return { kind: "user", username: name };
  return null;
}

/** 購読の URL として保存する形 */
export function xSourceUrl(src: XSource): string {
  return src.kind === "home" ? "x:home" : src.kind === "list" ? `x:list:${src.id}` : `x:user:${src.id ?? ""}`;
}

export function isXUrl(url: string): boolean {
  return url.startsWith("x:");
}

// ---- OAuth 1.0a の署名 ----

/** RFC 3986 のパーセントエンコード（OAuth 1.0a が求める形） */
export function pct(s: string): string {
  return encodeURIComponent(s).replace(/[!'()*]/g, (c) => "%" + c.charCodeAt(0).toString(16).toUpperCase());
}

/** 署名の元になる文字列（テストのために分けてある） */
export function signatureBase(method: string, url: string, params: Record<string, string>): string {
  const norm = Object.keys(params)
    .map((k) => [pct(k), pct(params[k] ?? "")] as const)
    .sort((a, b) => (a[0] === b[0] ? (a[1] < b[1] ? -1 : 1) : a[0] < b[0] ? -1 : 1))
    .map(([k, v]) => `${k}=${v}`)
    .join("&");
  return [method.toUpperCase(), pct(url), pct(norm)].join("&");
}

async function hmacSha1(key: string, text: string): Promise<string> {
  const enc = new TextEncoder();
  const k = await crypto.subtle.importKey("raw", enc.encode(key), { name: "HMAC", hash: "SHA-1" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", k, enc.encode(text)));
  let bin = "";
  sig.forEach((b) => (bin += String.fromCharCode(b)));
  return btoa(bin);
}

/** Authorization ヘッダーを作る。nonce と timestamp はテストで決められるように渡せる */
export async function oauthHeader(
  method: string,
  url: string,
  query: Record<string, string>,
  c: XCreds,
  fixed?: { nonce: string; timestamp: string },
): Promise<string> {
  const oauth: Record<string, string> = {
    oauth_consumer_key: c.apiKey.trim(),
    oauth_nonce: fixed?.nonce ?? Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join(""),
    oauth_signature_method: "HMAC-SHA1",
    oauth_timestamp: fixed?.timestamp ?? String(Math.floor(Date.now() / 1000)),
    oauth_token: c.accessToken.trim(),
    oauth_version: "1.0",
  };
  const base = signatureBase(method, url, { ...query, ...oauth });
  oauth.oauth_signature = await hmacSha1(`${pct(c.apiSecret.trim())}&${pct(c.accessSecret.trim())}`, base);
  return (
    "OAuth " +
    Object.keys(oauth)
      .sort()
      .map((k) => `${pct(k)}="${pct(oauth[k] ?? "")}"`)
      .join(", ")
  );
}

// ---- 取得 ----

export type XFetcher = (req: { url: string; headers: Record<string, string> }) => Promise<{ status: number; json: unknown; headers?: Record<string, string> }>;

/** X が断った（200 以外を返した）。retryAt は、X が示した次に取りに行ってよい時刻（ミリ秒） */
export class XError extends Error {
  constructor(
    message: string,
    readonly retryAt?: number,
  ) {
    super(message);
  }
}

/** 429（回数の制限）の応答から、次に取りに行ってよい時刻を読む。x-rate-limit-reset は秒の時刻 */
function retryTime(res: { status: number; headers?: Record<string, string> }): number | undefined {
  if (res.status !== 429) return undefined;
  const reset = Number(Object.entries(res.headers ?? {}).find(([k]) => k.toLowerCase() === "x-rate-limit-reset")?.[1]);
  return Number.isFinite(reset) && reset > 0 ? reset * 1000 : undefined;
}

const API = "https://api.x.com/2";

interface XTweet {
  id: string;
  text: string;
  created_at?: string;
  author_id?: string;
  lang?: string;
  note_tweet?: { text?: string };
  attachments?: { media_keys?: string[] };
  entities?: { urls?: { url: string; expanded_url?: string; display_url?: string; media_key?: string }[] };
}
interface XUser {
  id: string;
  name: string;
  username: string;
}
interface XMedia {
  media_key: string;
  type: string;
  url?: string;
  preview_image_url?: string;
}
interface XPage {
  data?: XTweet[];
  includes?: { users?: XUser[]; media?: XMedia[] };
  meta?: { newest_id?: string; next_token?: string };
  errors?: { detail?: string; title?: string }[];
  detail?: string;
  title?: string;
}

async function call<T>(path: string, query: Record<string, string>, c: XCreds, fetcher: XFetcher): Promise<T> {
  const url = `${API}${path}`;
  const qs = Object.keys(query)
    .map((k) => `${pct(k)}=${pct(query[k] ?? "")}`)
    .join("&");
  const res = await fetcher({ url: qs ? `${url}?${qs}` : url, headers: { Authorization: await oauthHeader("GET", url, query, c) } });
  const body = (res.json ?? {}) as XPage;
  if (res.status !== 200) {
    const why = body.detail ?? body.title ?? body.errors?.[0]?.detail ?? "";
    throw new XError(`X ${res.status}${why ? `: ${why}` : ""}`, retryTime(res));
  }
  return body as T;
}

/** 自分のアカウントの id（ホームのタイムラインに要る） */
export async function xMe(c: XCreds, fetcher: XFetcher): Promise<XUser> {
  const r = await call<{ data?: XUser }>("/users/me", {}, c, fetcher);
  if (!r.data) throw new Error("X: no user");
  return r.data;
}

export async function xUserByName(username: string, c: XCreds, fetcher: XFetcher): Promise<XUser> {
  const r = await call<{ data?: XUser }>(`/users/by/username/${pct(username)}`, {}, c, fetcher);
  if (!r.data) throw new Error(`X: @${username} was not found`);
  return r.data;
}

export async function xListName(id: string, c: XCreds, fetcher: XFetcher): Promise<string> {
  const r = await call<{ data?: { name?: string } }>(`/lists/${pct(id)}`, {}, c, fetcher);
  return r.data?.name ?? "";
}

/** 投稿を取りに行き、フィードと同じ形にする。
 *  ホームとアカウント：sinceId より新しいものだけ（最大 max 件）。
 *  リスト：最新の LIST_PROBE 件を読み、すべて知らない投稿なら次のページへ（合わせて max 件まで）。isKnown で取り込み済みかを判定する */
export async function fetchXPosts(
  src: { kind: "home"; me: string } | { kind: "list"; id: string } | { kind: "user"; id: string },
  opts: { max: number; sinceId?: string; isKnown?: (id: string) => boolean; title: string; siteUrl: string },
  c: XCreds,
  fetcher: XFetcher,
): Promise<{ feed: ParsedFeed; newestId?: string }> {
  const path = src.kind === "home" ? `/users/${src.me}/timelines/reverse_chronological` : src.kind === "list" ? `/lists/${src.id}/tweets` : `/users/${src.id}/tweets`;
  const max = Math.min(800, Math.max(5, Math.round(opts.max)));
  const base: Record<string, string> = {
    "tweet.fields": "created_at,author_id,lang,note_tweet,attachments,entities",
    expansions: "author_id,attachments.media_keys",
    "user.fields": "name,username",
    "media.fields": "type,url,preview_image_url",
  };
  if (src.kind !== "list" && opts.sinceId) base.since_id = opts.sinceId;
  if (src.kind === "user") base.exclude = "replies";
  const users = new Map<string, XUser>();
  const media = new Map<string, XMedia>();
  const tweets: XTweet[] = [];
  let token: string | undefined;
  let newestId: string | undefined;
  // 初めて読むリストは、最初から max 件ぶんを読む（知っている投稿がまだ無いので、少しずつ読んでも同じ）
  const firstList = src.kind === "list" && !opts.isKnown;
  for (let page = 0; page < 8 && tweets.length < max; page++) {
    const size = src.kind === "list" && !firstList && page === 0 ? LIST_PROBE : Math.min(100, Math.max(5, max - tweets.length));
    const query: Record<string, string> = { ...base, max_results: String(size) };
    if (token) query.pagination_token = token;
    const r = await call<XPage>(path, query, c, fetcher);
    (r.includes?.users ?? []).forEach((u) => users.set(u.id, u));
    (r.includes?.media ?? []).forEach((m) => media.set(m.media_key, m));
    const data = r.data ?? [];
    newestId ??= r.meta?.newest_id ?? data.map((t) => t.id).sort(compareIds).pop();
    const fresh = opts.isKnown ? data.filter((t) => !opts.isKnown?.(t.id)) : data;
    tweets.push(...fresh);
    token = r.meta?.next_token;
    // 知っている投稿に届いた（ここから先は読んだことがある）か、続きがない
    if (!token || fresh.length < data.length || !data.length) break;
  }
  const items = tweets.map((t) => toItem(t, users, media, src.kind !== "user"));
  return { feed: { title: opts.title, siteUrl: opts.siteUrl, language: null, items }, newestId };
}

/** リストで最初に読む件数（新しい投稿がこれより少なければ、読むのはこれだけ） */
export const LIST_PROBE = 10;

/** 投稿の id は数字の文字列。桁数を揃えて比べる */
export function compareIds(a: string, b: string): number {
  return a.length - b.length || (a < b ? -1 : a > b ? 1 : 0);
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function toItem(t: XTweet, users: Map<string, XUser>, media: Map<string, XMedia>, withName: boolean): ParsedItem {
  const u = t.author_id ? users.get(t.author_id) : undefined;
  const raw = t.note_tweet?.text || t.text;
  const urls = t.entities?.urls ?? [];
  // t.co の短縮 URL を元の URL に戻す。画像の URL は本文から消す（画像は下に出す）
  let text = raw;
  for (const e of urls) text = text.split(e.url).join(e.media_key ? "" : (e.expanded_url ?? e.url));
  text = text.trim();
  const pics = (t.attachments?.media_keys ?? []).map((k) => media.get(k)).filter((m): m is XMedia => !!m);
  const images = pics.map((m) => m.url ?? m.preview_image_url).filter((s): s is string => !!s);
  const linked = esc(text)
    .replace(/https?:\/\/[^\s<]+/g, (h) => `<a href="${h}">${h}</a>`)
    .replace(/\n/g, "<br>");
  const html = `<p>${linked}</p>` + images.map((src) => `<p><img src="${esc(src)}" alt=""></p>`).join("");
  const firstLine = text.split("\n").find((l) => l.trim()) ?? "";
  const clip = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + "…" : s);
  const name = u ? `${u.name}` : "";
  return {
    guid: t.id,
    title: clip(withName && name ? `${name}：${firstLine}` : firstLine || name, 120),
    link: `https://x.com/${u?.username ?? "i/web"}/status/${t.id}`,
    published: t.created_at ?? null,
    html,
    summary: clip(text.replace(/\s+/g, " "), 300),
    thumbnail: images[0] ?? null,
    author: u ? `${u.name} (@${u.username})` : null,
    videoId: null,
  };
}
