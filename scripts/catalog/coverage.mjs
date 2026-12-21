// カタログの網羅の具合を、いくつもの軸で示し、次の見直しで埋める穴を優先順に並べる。
// 使い方: node scripts/catalog/coverage.mjs [catalog/feeds.json] [--json 出力先] [--show 60]
// 軸：言語×分野（記事・動画）、下位の話題、国×地域性の強い分野、情報源の性格と運営の主体、件数の多すぎるフィード。
// 最後に「埋める穴」を、全部、埋める順に並べる（件数の上限は無い）。区分（動画・国・分野・話題・情報源）を比重に応じて
// 交互に並べ、どの区分も P1 を P2 より先にする。表示は先頭の --show 件（既定 60）、--json には全部を書く。
import { readFileSync, writeFileSync } from "fs";
import { LANGS, FIELDS, SUBTOPICS, REGIONS, REGIONAL_FIELDS, topField, langsOfRegion } from "./schema.mjs";

const args = process.argv.slice(2);
const opt = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
const catalogPath = args.find((a, i) => !a.startsWith("--") && !["--json", "--show"].includes(args[i - 1])) ?? "catalog/feeds.json";
const show = Number(opt("--show") ?? 60);
const { feeds } = JSON.parse(readFileSync(catalogPath, "utf8"));
const live = feeds.filter((f) => f.status !== "stopped");
const isVideo = (f) => f.kind === "video";

// ---- 数える ----
const inc = (m, k) => m.set(k, (m.get(k) ?? 0) + 1);
const article = new Map(); // lang|field
const video = new Map(); // lang|field
const sub = new Map(); // subtopic
const country = new Map(); // region|field
const regionTotal = new Map();
const nature = new Map(); // lang|nature
const owner = new Map();
for (const f of live) {
  const fields = new Set((f.tags ?? []).map(topField).filter(Boolean));
  for (const fld of fields) {
    inc(isVideo(f) ? video : article, `${f.lang}|${fld}`);
    if (f.region) inc(country, `${f.region}|${fld}`);
  }
  for (const t of f.tags ?? []) if (SUBTOPICS.includes(t)) inc(sub, t);
  if (f.region) inc(regionTotal, f.region);
  inc(nature, `${f.lang}|${f.nature ?? "?"}`);
  inc(owner, f.ownership ?? "-");
}
const n = (m, k) => m.get(k) ?? 0;

// ---- 表 ----
const pad = (s, w) => String(s).padEnd(w);
console.log("## Language × field (articles + videos)\n");
console.log(pad("field", 20) + LANGS.map((l) => pad(l, 8)).join(""));
for (const fld of FIELDS) {
  const cells = LANGS.map((l) => {
    const a = n(article, `${l}|${fld}`);
    const v = n(video, `${l}|${fld}`);
    return pad(!a && !v ? "·" : v ? `${a}+${v}v` : a, 8);
  });
  console.log(pad(fld, 20) + cells.join(""));
}
const videoTotal = live.filter(isVideo).length;
console.log(`\nVideos by language: ${LANGS.map((l) => `${l} ${live.filter((f) => isVideo(f) && f.lang === l).length}`).join(", ")} (total ${videoTotal})`);

console.log("\n## Subtopics\n");
const subZero = SUBTOPICS.filter((s) => !n(sub, s));
const subOne = SUBTOPICS.filter((s) => n(sub, s) === 1);
console.log(`none (${subZero.length}): ${subZero.join(", ") || "-"}`);
console.log(`one (${subOne.length}): ${subOne.join(", ") || "-"}`);

console.log("\n## Countries × fields that differ by country\n");
const regional = [...REGIONAL_FIELDS];
console.log(pad("region", 8) + pad("all", 5) + regional.map((f) => pad(f.slice(0, 9), 10)).join(""));
for (const r of REGIONS) console.log(pad(r, 8) + pad(n(regionTotal, r), 5) + regional.map((f) => pad(n(country, `${r}|${f}`) || "·", 10)).join(""));

console.log("\n## Source types and ownership\n");
const natures = ["media", "news", "official", "personal", "aggregator"];
console.log(pad("lang", 9) + natures.map((x) => pad(x, 11)).join(""));
for (const l of LANGS) console.log(pad(l, 9) + natures.map((x) => pad(n(nature, `${l}|${x}`) || "·", 11)).join(""));
console.log(`\nownership: state ${n(owner, "state")}, public ${n(owner, "public")}, unmarked ${n(owner, "-")}`);

/** これより多いと、一つのフィードで列が埋まる（列に出すのは1日に数十件） */
const BUSY_PER_DAY = 40;
console.log(`\n## High-volume feeds (more than ${BUSY_PER_DAY} items a day)\n`);
const busy = live.filter((f) => (f.perDay ?? 0) > BUSY_PER_DAY).sort((a, b) => b.perDay - a.perDay);
for (const f of busy) console.log(`${pad(f.perDay, 7)}${pad(f.lang, 8)}${f.title}  ${f.url}`);
if (!busy.length) console.log("none (or not measured yet: run verify.mjs)");

// ---- 埋める穴 ----
// 区分ごとの比重。埋める順は、この比重で区分を交互に並べたもの
const QUOTA = [
  ["video", 0.35],
  ["country", 0.25],
  ["field", 0.2],
  ["subtopic", 0.12],
  ["source", 0.08],
];
/** 動画と相性のよい分野（P1）と、それ以外で動画も欲しい分野（P2） */
const VIDEO_P1 = ["science", "education", "culture-humanities", "software-dev", "hobbies-making", "lifestyle", "news", "politics-society"];
const VIDEO_P2 = ["technology", "ai-data", "games", "vtuber", "streamer", "health", "fine-art", "design-art", "music", "entertainment", "travel-regional", "sports", "finance"];
/** 0件なら急いで埋める下位の話題 */
const SUB_P1 = new Set(["mobile", "programming-languages", "nutrition", "mental-health", "fitness", "law", "cars", "chemistry", "earth-science", "golf", "pets", "outdoors"]);
const CORE_COUNTRY = ["news", "politics-society", "business", "sports"];

const gaps = { video: [], country: [], field: [], subtopic: [], source: [] };
// 言語を順に回して、一つの言語に偏らないようにする
const roundRobin = (rows) => {
  const by = new Map();
  for (const r of rows) (by.get(r.lang) ?? by.set(r.lang, []).get(r.lang)).push(r);
  const out = [];
  for (let i = 0; out.length < rows.length; i++) for (const l of LANGS) if (by.get(l)?.[i]) out.push(by.get(l)[i]);
  return out;
};
for (const [fields, priority] of [
  [VIDEO_P1, 1],
  [VIDEO_P2, 2],
]) {
  // 言語ごとに分野の順をずらし（英語は科学から、日本語は教育から…）、言語を順に回す：同じ分野ばかりにならないように
  const rows = [];
  LANGS.forEach((l, li) => {
    for (let k = 0; k < fields.length; k++) {
      const fld = fields[(k + li) % fields.length];
      if (!n(video, `${l}|${fld}`)) rows.push({ priority, lang: l, field: fld, kind: "video", what: `video · ${l} · ${fld}` });
    }
  });
  gaps.video.push(...roundRobin(rows));
}
for (const r of REGIONS) {
  const langs = langsOfRegion(r);
  for (const fld of CORE_COUNTRY)
    if (!n(country, `${r}|${fld}`)) gaps.country.push({ priority: 1, region: r, langs, field: fld, kind: "article", what: `country · ${r} (${langs.join("/")}) · ${fld}${n(regionTotal, r) ? "" : " · no feeds at all"}` });
}
for (const r of REGIONS)
  for (const fld of regional.filter((f) => !CORE_COUNTRY.includes(f)))
    if (!n(country, `${r}|${fld}`)) gaps.country.push({ priority: 2, region: r, langs: langsOfRegion(r), field: fld, kind: "article", what: `country · ${r} · ${fld}` });
// まず多くの国に政治を、次に経済を、次にスポーツを（フィードの少ない国から）
const fieldRank = (f) => (CORE_COUNTRY.includes(f) ? CORE_COUNTRY.indexOf(f) : 3);
gaps.country.sort((a, b) => a.priority - b.priority || fieldRank(a.field) - fieldRank(b.field) || n(regionTotal, a.region) - n(regionTotal, b.region));
const fieldRows = (count) => {
  const rows = [];
  for (const fld of FIELDS) for (const l of LANGS) if (n(article, `${l}|${fld}`) + n(video, `${l}|${fld}`) === count) rows.push({ priority: count + 1, lang: l, field: fld, kind: "article", what: `field · ${l} · ${fld}${count ? " · only one" : ""}` });
  return roundRobin(rows);
};
gaps.field.push(...fieldRows(0), ...fieldRows(1));
for (const s of subZero) gaps.subtopic.push({ priority: SUB_P1.has(s) ? 1 : 2, subtopic: s, kind: "article", what: `subtopic · ${s}` });
gaps.subtopic.sort((a, b) => a.priority - b.priority);
for (const busyFeed of busy) gaps.source.push({ priority: 1, url: busyFeed.url, what: `replace with a narrower feed · ${busyFeed.title} (${busyFeed.perDay}/day)` });
for (const l of LANGS) {
  if (n(nature, `${l}|official`) < 3) gaps.source.push({ priority: 2, lang: l, nature: "official", what: `source · ${l} · official (statistics, research, agencies)` });
  if (n(nature, `${l}|personal`) < 2) gaps.source.push({ priority: 2, lang: l, nature: "personal", what: `source · ${l} · personal expert blogs` });
}

// 比重つきの交互の並べ方：各区分の「次の1件」のうち、これまでに出した数÷比重が最も小さい区分から取る。P1 をすべて先に
const plan = [];
for (const priority of [1, 2, 3]) {
  const queues = QUOTA.map(([key, share]) => ({ key, share, rows: gaps[key].filter((g) => g.priority === priority), used: 0 }));
  for (;;) {
    const open = queues.filter((q) => q.used < q.rows.length);
    if (!open.length) break;
    const q = open.reduce((a, b) => ((a.used + 1) / a.share <= (b.used + 1) / b.share ? a : b));
    plan.push({ area: q.key, ...q.rows[q.used++] });
  }
}
console.log(`\n## Gaps to fill, in order: ${plan.length} (first ${Math.min(show, plan.length)} shown; --json has all)\n`);
for (const g of plan.slice(0, show)) console.log(`P${g.priority}  ${g.what}`);
const totals = Object.fromEntries(Object.entries(gaps).map(([k, v]) => [k, v.length]));
console.log(`\nAll gaps: ${Object.entries(totals).map(([k, v]) => `${k} ${v}`).join(", ")}. ${live.length} live feeds, ${videoTotal} videos.`);

const jsonOut = opt("--json");
if (jsonOut) writeFileSync(jsonOut, JSON.stringify({ plan, totals }, null, 2) + "\n");
