// 購読の書き出しと読み込み（JSON と CSV）。Obsidian に依存しない。
//
// 書き出すのは、購読を別の Vault や別のリーダーへ移すのに要るものだけ（URL・題名・サイト・言語・種類・列・全文の扱い）。
// 取得の状態（ETag・最後のエラーなど）と内部の id は書き出さない。
// 読み込みは、Feedian の JSON・項目の配列・CSV（見出しの url 列、見出しが無ければ1列目）を受け付ける。

import { CONCEPTS, TERM_INDEX, normalizeTerm, topField } from "../catalog/vocab";
import type { Subscription } from "../types";

export const EXPORT_FORMAT = "feedian-subscriptions";
const EXPORT_VERSION = 1;

/** 書き出す項目（CSV の見出しの順） */
const FIELDS = ["url", "title", "site_url", "lang", "kind", "group", "fulltext"] as const;

/** 読み込んだ購読（id や取得の状態は、追加するときに付ける） */
export interface ImportedSub {
  url: string;
  title: string;
  siteUrl?: string;
  lang?: string;
  kind: "article" | "video";
  group: string;
  fulltext?: "feed" | "page" | "none";
}

function row(s: Subscription): Record<(typeof FIELDS)[number], string> {
  return {
    url: s.url,
    title: s.title ?? "",
    site_url: s.siteUrl ?? "",
    lang: s.lang ?? "",
    kind: s.kind,
    group: s.group ?? "",
    fulltext: s.fulltext ?? "",
  };
}

export function exportJson(subs: Subscription[], now = new Date()): string {
  const subscriptions = subs.map((s) => {
    const r = row(s);
    // 空の項目は書かない
    return Object.fromEntries(Object.entries(r).filter(([, v]) => v !== ""));
  });
  return JSON.stringify({ format: EXPORT_FORMAT, version: EXPORT_VERSION, exportedAt: now.toISOString(), subscriptions }, null, 2) + "\n";
}

function csvCell(v: string): string {
  // 表計算ソフトが数式として扱わないよう、= + - @ で始まる値の前に ' を付ける
  const safe = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

/** CSV（RFC 4180、改行は CRLF）。Excel で文字化けしないよう、先頭に BOM を付ける */
export function exportCsv(subs: Subscription[]): string {
  const lines = [FIELDS.join(","), ...subs.map((s) => FIELDS.map((f) => csvCell(row(s)[f])).join(","))];
  return "\uFEFF" + lines.join("\r\n") + "\r\n";
}

/** CSV を行と列に分ける（引用符の中の , と改行に対応） */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let cur: string[] = [];
  let cell = "";
  let quoted = false;
  const s = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (quoted) {
      if (ch === '"') {
        if (s[i + 1] === '"') {
          cell += '"';
          i++;
        } else quoted = false;
      } else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") {
      cur.push(cell);
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && s[i + 1] === "\n") i++;
      cur.push(cell);
      rows.push(cur);
      cur = [];
      cell = "";
    } else cell += ch;
  }
  if (cell !== "" || cur.length) {
    cur.push(cell);
    rows.push(cur);
  }
  return rows.filter((r) => r.some((c) => c.trim() !== ""));
}

const str = (v: unknown): string => (typeof v === "string" ? v.trim() : "");

/** Feedian の X の購読（鍵があれば、読み込んだ先でもそのまま取得できる） */
const X_URL = /^x:(home|list:\d+|user:\d+)$/;

/** 1件分の値から購読を作る。URL が http(s) か Feedian の X の購読でなければ null */
function toSub(get: (keys: string[]) => string): ImportedSub | null {
  const url = get(["url", "xmlurl", "feed", "feed_url", "feedurl", "rss"]);
  if (!/^https?:\/\/\S+$/i.test(url) && !X_URL.test(url)) return null;
  const kind = get(["kind", "type"]);
  const fulltext = get(["fulltext"]);
  const siteUrl = get(["site_url", "siteurl", "htmlurl", "site", "website"]);
  const lang = get(["lang", "language"]);
  return {
    url,
    title: get(["title", "name", "text"]),
    ...(/^https?:\/\//i.test(siteUrl) ? { siteUrl } : {}),
    ...(lang ? { lang } : {}),
    kind: kind === "video" || /youtube\.com\/feeds\//i.test(url) ? "video" : "article",
    group: get(["group", "category", "folder"]),
    ...(fulltext === "feed" || fulltext === "page" || fulltext === "none" ? { fulltext } : {}),
  };
}

function fromObjects(list: unknown[]): ImportedSub[] {
  const out: ImportedSub[] = [];
  for (const o of list) {
    if (!o || typeof o !== "object") continue;
    // 大文字小文字と区切り（siteUrl・site_url）を問わずに読む
    const m = new Map(Object.entries(o as Record<string, unknown>).map(([k, v]) => [k.toLowerCase().replace(/[-\s]/g, "_"), v]));
    const get = (keys: string[]) => {
      for (const k of keys) {
        const v = str(m.get(k) ?? m.get(k.replace(/_/g, "")));
        if (v) return v;
      }
      return "";
    };
    const s = toSub(get);
    if (s) out.push(s);
  }
  return out;
}

function fromCsv(text: string): ImportedSub[] {
  const rows = parseCsv(text);
  const head = (rows[0] ?? []).map((h) => h.trim().toLowerCase().replace(/[-\s]/g, "_"));
  const hasHeader = head.some((h) => ["url", "xmlurl", "feed", "feed_url", "feedurl", "rss"].includes(h));
  const body = hasHeader ? rows.slice(1) : rows;
  const out: ImportedSub[] = [];
  for (const r of body) {
    // 書き出したときに数式よけで付けた ' を外す
    const cell = (i: number) => str(r[i]).replace(/^'(?=[=+\-@])/, "");
    const get = hasHeader
      ? (keys: string[]) => {
          for (const k of keys) {
            const i = head.indexOf(k);
            if (i >= 0 && cell(i)) return cell(i);
          }
          return "";
        }
      : (keys: string[]) => (keys.includes("url") ? cell(0) : keys.includes("title") ? cell(1) : "");
    const s = toSub(get);
    if (s) out.push(s);
  }
  return out;
}

/**
 * 読み込む。JSON（Feedian の書き出し・{ subscriptions: [...] }・項目の配列）か CSV。
 * 中身から判断する（拡張子は当てにしない）。同じ URL は1件にまとめる
 */
export function parseImport(text: string): ImportedSub[] {
  const t = text.replace(/^\uFEFF/, "").trim();
  let list: ImportedSub[] = [];
  // Feedian が書き出したものは、列をそのまま使う
  let native = false;
  if (t.startsWith("{") || t.startsWith("[")) {
    let data: unknown;
    try {
      data = JSON.parse(t);
    } catch {
      throw new Error("invalid JSON");
    }
    const arr = Array.isArray(data) ? data : (data as { subscriptions?: unknown; feeds?: unknown }).subscriptions ?? (data as { feeds?: unknown }).feeds;
    if (!Array.isArray(arr)) throw new Error("no subscriptions in the JSON");
    list = fromObjects(arr);
    if ((data as { format?: unknown }).format === EXPORT_FORMAT) native = true;
  } else {
    list = fromCsv(t);
    native = t.split(/\r?\n/, 1)[0]?.trim() === FIELDS.join(",");
  }
  const seen = new Set<string>();
  return list
    .filter((s) => !seen.has(s.url) && !!seen.add(s.url))
    .map((s) => (native ? s : { ...s, group: groupFor(s.group) }));
}

/**
 * ほかのリーダーのフォルダ名を Feedian の列（分野の id）にする。「Tech」「テクノロジー」は technology に、
 * 細かい話題は上の分野にまとめる。分からない名前は空にする（列を勝手に増やさない。カタログにあれば、そちらの分野になる）
 */
export function groupFor(name: string): string {
  if (!name) return "";
  const id = CONCEPTS.has(name) ? name : TERM_INDEX.get(normalizeTerm(name));
  return id ? topField(id) : "";
}
