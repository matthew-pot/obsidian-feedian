// カタログの健全性の確認（毎週の見直しで、AI を使わずに動かす部分）。
// 使い方: node scripts/catalog/verify.mjs <候補または既存カタログの JSON> [出力先]
// 各フィードに接続し、形式・記事数・本文の有無・最新記事の日付・1日あたりの記事数を調べる。
// 出力: { checkedAt, results: [{ ...入力, ok, status, title, siteUrl, items, fulltext, lastPublished, perDay, error }] }
import { fetchRetry } from "./http.mjs";
import { readFileSync, writeFileSync } from "fs";
import { parseFeedDate } from "./dates.mjs";

const [, , input, output] = process.argv;
if (!input) {
  console.error("usage: node scripts/catalog/verify.mjs <feeds.json> [out.json]");
  process.exit(2);
}
const entries = JSON.parse(readFileSync(input, "utf8"));
const list = Array.isArray(entries) ? entries : entries.feeds;

const UA = "Mozilla/5.0 (compatible; FeedianCatalogCheck/0.1)";

function decode(s) {
  return s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&amp;/g, "&")
    .trim();
}
function textLength(html) {
  return decode(html).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().length;
}
function first(re, s) {
  const m = re.exec(s);
  return m ? decode(m[1]) : "";
}

/** サイトマップなら住所が、ページなら記事らしい長さの名前のリンクが、3件以上あればよい。題とサイトは候補に書いたものを使う */
function checkWatched(entry, res, text) {
  const isMap = /<(urlset|sitemapindex)[\s>]/i.test(text);
  if (isMap !== (entry.watch === "sitemap")) throw new Error("not a " + entry.watch);
  const host = new URL(entry.url).hostname;
  const links = isMap
    ? [...text.matchAll(/<loc>\s*([^<\s]+)/gi)].map((m) => m[1])
    : [...text.matchAll(/<a\b[^>]*href=["']([^"'#]+)/gi)]
        .filter((m) => URL.canParse(decode(m[1]), entry.url))
        .map((m) => new URL(decode(m[1]), entry.url))
        .filter((u) => u.hostname === host && u.pathname.split("/").pop().length >= 10)
        .map((u) => u.href);
  res.items = new Set(links).size;
  if (res.items < 3) throw new Error("no article links");
  const dates = isMap ? [...text.matchAll(/<(?:lastmod|(?:\w+:)?publication_date)>\s*([^<\s]+)/gi)].map((m) => Date.parse(m[1])).filter((n) => !Number.isNaN(n)) : [];
  res.lastPublished = dates.length ? new Date(dates.reduce((a, b) => Math.max(a, b))).toISOString() : null;
  res.fulltext = entry.fulltext ?? "page";
  res.ok = true;
  return res;
}

async function check(entry) {
  const res = { ...entry, ok: false };
  try {
    const r = await fetchRetry(entry.url, {
      headers: { "User-Agent": UA, Accept: "application/rss+xml, application/atom+xml, application/xml, text/xml, */*" },
      redirect: "follow",
    });
    res.status = r.status;
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const xml = await r.text();
    // フィードの無いサイト（watch）：url はサイトマップか、記事の並ぶページ。記事のリンクが残っているかだけを見る
    if (entry.watch) return checkWatched(entry, res, xml);
    const kind = /<rss[\s>]/i.test(xml) ? "rss" : /<feed[\s>]/i.test(xml) ? "atom" : /<rdf:RDF/i.test(xml) ? "rdf" : null;
    if (!kind) throw new Error("not a feed");
    const items = xml.match(kind === "atom" ? /<entry[\s>][\s\S]*?<\/entry>/gi : /<item[\s>][\s\S]*?<\/item>/gi) ?? [];
    if (items.length === 0) throw new Error("no items");
    const head = xml.slice(0, xml.search(kind === "atom" ? /<entry[\s>]/i : /<item[\s>]/i));
    res.title = first(/<title[^>]*>([\s\S]*?)<\/title>/i, head);
    // YouTube の再生リスト（UULF…）の題は "Videos" などなので、チャンネルの名前を使う
    if (/youtube\.com\/feeds/.test(entry.url)) res.title = first(/<author>\s*<name>([\s\S]*?)<\/name>/i, head) || res.title;
    // 候補に題が書いてあれば、それを使う（フィードの題が別の言語だったり、どの媒体か分からなかったりするとき）
    if (entry.title) res.title = entry.title;
    res.siteUrl =
      kind === "atom"
        ? (/<link[^>]*rel=["']alternate["'][^>]*href=["']([^"']+)/i.exec(head) ?? /<link[^>]*href=["']([^"']+)["'](?![^>]*rel=["']self)/i.exec(head) ?? [])[1] ?? ""
        : first(/<link>([\s\S]*?)<\/link>/i, head);
    // ニュースの検索のフィードは、検索先のサイトを候補に書く（フィード自身は検索の画面を指す）
    if (entry.siteUrl) res.siteUrl = entry.siteUrl;
    res.items = items.length;
    // 本文の長さ: content:encoded / atom content があれば、その平均の文字数
    const lens = items.map((it) => {
      const c = /<content:encoded>([\s\S]*?)<\/content:encoded>/i.exec(it) ?? /<content[^>]*>([\s\S]*?)<\/content>/i.exec(it);
      const d =
        /<description>([\s\S]*?)<\/description>/i.exec(it) ??
        /<summary[^>]*>([\s\S]*?)<\/summary>/i.exec(it) ??
        /<media:description[^>]*>([\s\S]*?)<\/media:description>/i.exec(it);
      return Math.max(c ? textLength(c[1]) : 0, d ? textLength(d[1]) : 0);
    });
    const avg = lens.reduce((a, b) => a + b, 0) / lens.length;
    res.avgTextLength = Math.round(avg);
    // 動画はページから本文を取り出さない（説明文と動画そのものを見せる）
    const video = entry.kind === "video" || /youtube\.com\/feeds/.test(entry.url);
    res.fulltext = video || avg >= 1200 ? "feed" : "page";
    // 規約でページの自動の読み込みを禁じているサイトは、候補に "none" と書く（フィードが届けた分だけを見せる）
    if (entry.fulltext) res.fulltext = entry.fulltext;
    const dates = items
      .map((it) => first(/<(?:pubDate|updated|published|dc:date)>([\s\S]*?)<\/(?:pubDate|updated|published|dc:date)>/i, it))
      .map((d) => parseFeedDate(d))
      .filter((n) => !Number.isNaN(n));
    res.lastPublished = dates.length ? new Date(Math.max(...dates)).toISOString() : null;
    // 1日あたりの記事数：載っている記事の、最も古いものから新しいものまでの間隔で割る。
    // 1日分に満たないときは1日とみなす（朝刊のように全記事が同じ時刻のフィードで、件数が膨らまないように）
    if (dates.length >= 2) {
      const spanDays = Math.max((Math.max(...dates) - Math.min(...dates)) / 86400000, 1);
      res.perDay = Math.round(((dates.length - 1) / spanDays) * 10) / 10;
    }
    res.ok = true;
  } catch (e) {
    res.error = String(e?.message ?? e);
  }
  return res;
}

const results = [];
const queue = [...list];
await Promise.all(
  Array.from({ length: 8 }, async () => {
    while (queue.length) {
      const e = queue.shift();
      const r = await check(e);
      results.push(r);
      console.log(
        `${r.ok ? "OK " : "NG "} ${r.lang ?? ""}\t${r.items ?? "-"}\t${r.perDay ?? "-"}/day\t${r.fulltext ?? "-"}\t${r.lastPublished?.slice(0, 10) ?? "-"}\t${r.title ?? r.error}\t${r.url}`,
      );
    }
  }),
);
results.sort((a, b) => list.indexOf(list.find((x) => x.url === a.url)) - list.indexOf(list.find((x) => x.url === b.url)));
const ok = results.filter((r) => r.ok).length;
console.log(`\n${ok}/${results.length} OK`);
if (output) writeFileSync(output, JSON.stringify({ checkedAt: new Date().toISOString(), results }, null, 2) + "\n");
