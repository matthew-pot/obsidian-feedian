// 購読のエクスポートとインポート（JSON・CSV・OPML）。Obsidian に依存しない（OPML を読むのに DOMParser を使う）。
//
// 書き出すのは、購読を別の Vault や別のリーダーへ移すのに要るものだけ（URL・題名・サイト・言語・種類・列・全文の扱い）。
// 取得の状態（ETag・最後のエラーなど）と内部の id は書き出さない。
// 読み込みは、Feedian の JSON・項目の配列・CSV（見出しの url 列、見出しが無ければ1列目）・OPML を受け付ける。
// OPML はほかのリーダーとの受け渡しの標準の形で、フォルダ（入れ子の outline）を Feedian の列に読み替える。

import { CONCEPTS, TERM_INDEX, normalizeTerm, topField } from "../catalog/vocab";
import type { Subscription } from "../types";

export const EXPORT_FORMAT = "feedian-subscriptions";
const EXPORT_VERSION = 1;

/** 書き出す項目（CSV の見出しの順） */
const FIELDS = ["url", "title", "site_url", "lang", "kind", "group", "fulltext", "watch"] as const;

/** 読み込んだ購読（id や取得の状態は、追加するときに付ける） */
export interface ImportedSub {
  url: string;
  title: string;
  siteUrl?: string;
  lang?: string;
  kind: "article" | "video";
  group: string;
  fulltext?: "feed" | "page" | "none";
  /** ほかにも入れる列（同じフィードが、複数の列やフォルダに書いてあったとき） */
  also?: string[];
  /** ほかのリーダーのファイルにあった、フォルダの名前（Feedian が書き出したものには付けない） */
  folders?: string[];
  /** フォルダを列にしたとき、フォルダが無ければ入っていた話題の列（Subscription の movedFrom） */
  movedFrom?: string;
  /** フィードの無いサイトの、更新の見つけ方 */
  watch?: "sitemap" | "page" | "news";
}

/** 複数の列に入っているフィードは、列ごとに1件ずつ書く（OPML でフォルダごとに同じフィードを書くのと同じ形。読み込むと一つにまとまる） */
function perColumn(subs: Subscription[]): Subscription[] {
  return subs.flatMap((s) => [s, ...(s.also ?? []).filter((g) => g !== s.group).map((group) => ({ ...s, group }))]);
}

function row(s: Subscription): Record<(typeof FIELDS)[number], string> {
  return {
    url: s.url,
    // 利用者が付けた名前があれば、それを題として書き出す（ほかのリーダーに移しても同じ名前で見えるように）
    title: s.name?.trim() || (s.title ?? ""),
    site_url: s.siteUrl ?? "",
    lang: s.lang ?? "",
    kind: s.kind,
    group: s.group ?? "",
    fulltext: s.fulltext ?? "",
    watch: s.watch ?? "",
  };
}

export function exportJson(subs: Subscription[], now = new Date()): string {
  const subscriptions = perColumn(subs).map((s) => {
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
  const lines = [FIELDS.join(","), ...perColumn(subs).map((s) => FIELDS.map((f) => csvCell(row(s)[f])).join(","))];
  return "\uFEFF" + lines.join("\r\n") + "\r\n";
}

/** CSV を行と列に分ける（引用符の中の区切りと改行に対応）。区切りは sep（, のほか ; とタブ） */
export function parseCsv(text: string, sep = ","): string[][] {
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
    else if (ch === sep) {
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
  const watch = get(["watch"]);
  const siteUrl = get(["site_url", "siteurl", "htmlurl", "site", "website"]);
  const lang = get(["lang", "language"]);
  return {
    url,
    title: get(["title", "name", "text"]),
    ...(/^https?:\/\//i.test(siteUrl) ? { siteUrl } : {}),
    ...(lang ? { lang } : {}),
    kind: kind === "video" || /youtube\.com\/feeds\//i.test(url) ? "video" : "article",
    group: "",
    ...(fulltext === "feed" || fulltext === "page" || fulltext === "none" ? { fulltext } : {}),
    ...(watch === "sitemap" || watch === "page" || watch === "news" ? { watch } : {}),
  };
}

/** フォルダの欄の名前。複数形の欄には、いくつかの名前が入ることがある */
const FOLDER_KEYS = ["group", "category", "folder"];
const FOLDERS_KEYS = ["folders", "categories"];

/** フォルダの欄の値を名前の一覧にする。文字列・{ label } や { title } の形・それらの配列を読む */
function names(v: unknown, several: boolean): string[] {
  if (Array.isArray(v)) return v.flatMap((x) => names(x, false));
  if (v && typeof v === "object") {
    const o = v as Record<string, unknown>;
    return [str(o.label) || str(o.title) || str(o.name) || str(o.text)].filter(Boolean);
  }
  return (several ? str(v).split(/[,;|]/) : [str(v)]).map((x) => x.trim()).filter(Boolean);
}

/** いくつものフォルダに入っているフィードは、フォルダごとに1件にする（perColumn と同じ形。あとで1件にまとめる） */
function perFolder(s: ImportedSub, value: (key: string) => unknown): ImportedSub[] {
  for (const k of [...FOLDER_KEYS, ...FOLDERS_KEYS]) {
    const list = names(value(k), FOLDERS_KEYS.includes(k));
    if (list.length) return list.map((group) => ({ ...s, group }));
  }
  return [s];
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
    if (s) out.push(...perFolder(s, (k) => m.get(k)));
  }
  return out;
}

const csvHead = (rows: string[][]) => (rows[0] ?? []).map((h) => h.trim().toLowerCase().replace(/[-\s]/g, "_"));
const hasUrlColumn = (head: string[]) => head.some((h) => ["url", "xmlurl", "feed", "feed_url", "feedurl", "rss"].includes(h));

/** 区切りを見分けて行と列に分ける。見出しがあれば url の列が見つかる区切り、なければ1列目がアドレスだけになる行の多い区切り */
function csvRows(text: string): string[][] {
  // Excel が区切りを伝えるために書く1行目（sep=;）は読み飛ばす
  const body = text.replace(/^\uFEFF/, "").replace(/^"?sep=.?"?\r?\n/i, "");
  const tries = [",", ";", "\t"].map((sep) => parseCsv(body, sep));
  const headed = tries.find((rows) => hasUrlColumn(csvHead(rows)));
  if (headed) return headed;
  const clean = (rows: string[][]) => rows.filter((r) => /^https?:\/\/[^\s,;]+$/i.test(str(r[0]))).length;
  return tries.reduce((best, rows) => (clean(rows) > clean(best) ? rows : best));
}

/** native：Feedian が書き出した CSV か。表計算ソフトで保存し直すと、区切り・引用符・列の順が変わるので、列の名前だけで見分ける */
function fromCsv(text: string): { subs: ImportedSub[]; native: boolean } {
  const rows = csvRows(text);
  const head = csvHead(rows);
  const hasHeader = hasUrlColumn(head);
  // watch の列は、古い版の書き出しには無い
  const native = FIELDS.every((f) => f === "watch" || head.includes(f));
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
    if (!s) continue;
    if (native) out.push({ ...s, group: get(["group"]) });
    else out.push(...perFolder(s, (k) => get([k])));
  }
  return { subs: out, native };
}

/** OPML の中で Feedian だけが使う属性の名前空間（ほかのリーダーは無視する） */
const OPML_NS = "https://github.com/matthew-pot/obsidian-feedian/opml";

function xmlAttr(v: string): string {
  // XML 1.0 で使えない制御文字は落とす
  return Array.from(v)
    .filter((c) => c.charCodeAt(0) >= 0x20 || c === "\t" || c === "\n" || c === "\r")
    .join("")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/\n/g, "&#10;");
}

/**
 * OPML 2.0 で書き出す。列ごとにフォルダ（outline）にまとめ、フォルダ名は label(列) の表示名にする。
 * 列・種類・全文の扱いは feedian: の属性に書くので、Feedian に読み戻せばそのまま戻る。
 * X の購読（x: で始まる）は、ほかのリーダーでは読めないので書き出さない
 */
export function exportOpml(subs: Subscription[], label: (group: string) => string, now = new Date()): string {
  // サイトマップとページを見る購読は、フィードではないので OPML に入れない（Google ニュースの RSS はほかのリーダーでも読める）
  const feeds = perColumn(subs).filter((s) => /^https?:\/\//i.test(s.url) && (!s.watch || s.watch === "news"));
  const groups = new Map<string, Subscription[]>();
  for (const s of feeds) groups.set(s.group ?? "", [...(groups.get(s.group ?? "") ?? []), s]);
  const outline = (s: Subscription, indent: string) => {
    const r = row(s);
    const attrs = [
      `type="rss"`,
      `text="${xmlAttr(r.title || r.url)}"`,
      `title="${xmlAttr(r.title || r.url)}"`,
      `xmlUrl="${xmlAttr(r.url)}"`,
      ...(r.site_url ? [`htmlUrl="${xmlAttr(r.site_url)}"`] : []),
      ...(r.lang ? [`language="${xmlAttr(r.lang)}"`] : []),
      `feedian:kind="${xmlAttr(r.kind)}"`,
      `feedian:group="${xmlAttr(r.group)}"`,
      ...(r.fulltext ? [`feedian:fulltext="${xmlAttr(r.fulltext)}"`] : []),
      ...(r.watch ? [`feedian:watch="${xmlAttr(r.watch)}"`] : []),
    ];
    return `${indent}<outline ${attrs.join(" ")}/>`;
  };
  const body: string[] = [];
  for (const [g, list] of groups) {
    if (!g) {
      for (const s of list) body.push(outline(s, "    "));
      continue;
    }
    const name = xmlAttr(label(g) || g);
    body.push(`    <outline text="${name}" title="${name}">`);
    for (const s of list) body.push(outline(s, "      "));
    body.push("    </outline>");
  }
  return [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<opml version="2.0" xmlns:feedian="${OPML_NS}">`,
    "  <head>",
    "    <title>Feedian subscriptions</title>",
    `    <dateCreated>${now.toUTCString()}</dateCreated>`,
    "  </head>",
    "  <body>",
    ...body,
    "  </body>",
    "</opml>",
    "",
  ].join("\n");
}

/** OPML を読む。フォルダは、いちばん内側のフォルダの名前を列の名前として読む（feedian:group があればそれを使う） */
function fromOpml(text: string): ImportedSub[] {
  const doc = new DOMParser().parseFromString(text, "application/xml");
  if (doc.getElementsByTagName("parsererror").length || doc.documentElement?.localName !== "opml") throw new Error("invalid OPML");
  const out: ImportedSub[] = [];
  for (const el of Array.from(doc.getElementsByTagName("outline"))) {
    const url = el.getAttribute("xmlUrl") ?? el.getAttribute("xmlurl") ?? "";
    if (!url) continue;
    let folder = "";
    for (let p = el.parentElement; p && p.localName === "outline"; p = p.parentElement) {
      if (!p.getAttribute("xmlUrl")) {
        folder = p.getAttribute("title") || p.getAttribute("text") || "";
        break;
      }
    }
    const own = el.getAttributeNS(OPML_NS, "group");
    const vals: Record<string, string> = {
      url,
      title: el.getAttribute("title") || el.getAttribute("text") || "",
      site_url: el.getAttribute("htmlUrl") ?? "",
      lang: el.getAttribute("language") ?? "",
      kind: el.getAttributeNS(OPML_NS, "kind") ?? "",
      fulltext: el.getAttributeNS(OPML_NS, "fulltext") ?? "",
      watch: el.getAttributeNS(OPML_NS, "watch") ?? "",
      group: "",
    };
    const sub = toSub((keys) => {
      for (const k of keys) if (vals[k]) return vals[k].trim();
      return "";
    });
    if (!sub) continue;
    // Feedian が書いた列はそのまま、ほかのリーダーのフォルダ名（と category 属性）は列に読み替える
    sub.group = own !== null ? own : groupFor(folder) || groupFor(el.getAttribute("category")?.split(/[,/]/).pop()?.trim() ?? "");
    if (own === null && folder.trim()) sub.folders = [folder.trim()];
    out.push(sub);
  }
  return out;
}

/**
 * 読み込む。JSON（Feedian の書き出し・{ subscriptions: [...] }・項目の配列）・CSV・OPML。
 * 中身から判断する（拡張子は当てにしない）。同じ URL は1件にまとめる
 */
export function parseImport(text: string): ImportedSub[] {
  return parseImportFile(text).subs;
}

/** parseImport と同じ。folders は、ほかのリーダーのフォルダの名前（ファイルに出てくる順。購読は1件にまとめるので、購読からは順が分からない） */
export function parseImportFile(text: string): { subs: ImportedSub[]; folders: string[] } {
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
  } else if (t.startsWith("<")) {
    // OPML は fromOpml の中で列を読み替える
    list = fromOpml(t);
    native = true;
  } else {
    ({ subs: list, native } = fromCsv(t));
  }
  const byUrl = new Map<string, ImportedSub>();
  const order = new Set<string>();
  for (const it of list) {
    const group = native ? it.group : groupFor(it.group);
    const folders = it.folders ?? (!native && it.group ? [it.group] : []);
    for (const f of folders) order.add(f);
    const first = byUrl.get(it.url);
    if (first && folders.length) first.folders = [...new Set([...(first.folders ?? []), ...folders])];
    if (!first) byUrl.set(it.url, { ...it, group, ...(folders.length ? { folders } : {}) });
    // 同じフィードが別の列にもあれば、その列にも入れる（分からないフォルダは足さない）
    else if (group && !first.group) first.group = group;
    else if (group && group !== first.group && !first.also?.includes(group)) first.also = [...(first.also ?? []), group];
  }
  return { subs: [...byUrl.values()], folders: [...order] };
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
