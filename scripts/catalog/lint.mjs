// 候補の一覧（scripts/catalog/candidates.json）の書式を確かめる。接続はしない（verify.mjs が行う）。
// 使い方: node scripts/catalog/lint.mjs [candidates.json]
// 誤り（error）があれば終了コード 1。注意（warn）は直すことを勧めるもの。
import { readFileSync } from "fs";
import { LANGS, REGIONS, REGIONAL_FIELDS, CONCEPT_IDS, KINDS, NATURES, OWNERSHIPS, YT_UPLOADS, YT_LIVE, LIVE_FIELDS, isYouTube, topField } from "./schema.mjs";

const path = process.argv[2] ?? "scripts/catalog/candidates.json";
const list = JSON.parse(readFileSync(path, "utf8"));
const errors = [];
const warns = [];
const seen = new Set();
/** 管轄・市場が国ごとに違う話題：region を付ける */
const NEEDS_REGION = new Set(["law", "careers", "cars", "domestic-politics"]);

list.forEach((c, i) => {
  const at = `#${i} ${c.url ?? "(no url)"}`;
  const err = (m) => errors.push(`${at}: ${m}`);
  const warn = (m) => warns.push(`${at}: ${m}`);
  let url;
  try {
    url = new URL(c.url);
    if (url.protocol !== "https:" && url.protocol !== "http:") err("url must be http(s)");
  } catch {
    err("url is not a URL");
    return;
  }
  if (seen.has(c.url)) err("duplicate url");
  seen.add(c.url);
  // 国営の媒体は自動で購読させない：検索のみの一覧（search-only-candidates.json）に入れる
  if (c.ownership === "state" && !/search-only/.test(path)) err("state-run media belong in search-only-candidates.json");
  // ニュースの検索で追うサイト（RSS が無く、規約でページの自動の読み込みを禁じている媒体）：探した人にだけ見せ、ページは読まない
  if (/(^|\.)bing\.com$/.test(url.hostname)) {
    if (!/search-only/.test(path)) err("news search feeds belong in search-only-candidates.json");
    if (!c.title || !c.siteUrl || c.fulltext !== "none") err('news search feeds need title, siteUrl and fulltext "none"');
  }
  // フィードの無いサイト：この区別を知らない古い版が購読しないよう、検索のみの一覧だけに置く
  if (c.watch !== undefined) {
    if (!["sitemap", "page"].includes(c.watch)) err("watch must be sitemap or page");
    if (!/search-only/.test(path)) err("sites without a feed (watch) belong in search-only-candidates.json");
    if (!c.title || !c.siteUrl) err("sites without a feed need title and siteUrl");
  }
  if (c.fulltext !== undefined && c.fulltext !== "none") err('fulltext may only be "none" (leave it out otherwise)');
  if (!LANGS.includes(c.lang)) err(`lang must be one of ${LANGS.join(", ")}`);
  if (typeof c.region !== "string") err('region is required ("" for international)');
  else if (c.region && !REGIONS.includes(c.region)) err(`region ${c.region} is not in REGIONS (src/catalog/regions.ts)`);
  if (!KINDS.includes(c.kind)) err(`kind is required: ${KINDS.join(" or ")}`);
  if (!NATURES.includes(c.nature)) err(`nature must be one of ${NATURES.join(", ")}`);
  if (c.ownership !== undefined && !OWNERSHIPS.includes(c.ownership)) err(`ownership must be ${OWNERSHIPS.join(" or ")}, or left out`);
  // 宗教の媒体：宗教（と宗派）を "christianity/catholic" のように書く。候補で一つの宗教に偏らないように使う
  if (c.tradition !== undefined && !/^[a-z]+(-[a-z]+)*(\/[a-z]+(-[a-z]+)*)?$/.test(c.tradition)) err('tradition must look like "judaism" or "christianity/catholic"');
  if (Array.isArray(c.tags) && c.tags.includes("religion") && !c.tradition) warn('religion feeds need tradition (e.g. "interfaith", "islam/sunni")');
  if (!Array.isArray(c.tags) || !c.tags.length) err("tags must be a non-empty array");
  else for (const t of c.tags) if (!CONCEPT_IDS.has(t)) err(`tag ${t} is not in src/catalog/vocab.ts`);
  // YouTube：ショートとライブを除いた再生リストの形だけ（youtube.mjs で作る）
  if (isYouTube(c.url)) {
    if (c.kind !== "video") err("YouTube feeds must have kind video");
    const live = YT_LIVE.test(c.url) && c.tags?.every((t) => LIVE_FIELDS.includes(t));
    if (!YT_UPLOADS.test(c.url) && !live) err("use the UULF playlist feed (run: node scripts/catalog/youtube.mjs <@handle or channel URL>)");
  }
  const tags = Array.isArray(c.tags) ? c.tags : [];
  if (!c.region && tags.some((t) => NEEDS_REGION.has(t))) warn("law, careers, cars and domestic politics depend on the country: set region");
  if (!c.region && c.nature !== "news" && tags.some((t) => REGIONAL_FIELDS.has(topField(t)))) warn("a field that differs by country without region: is it really international?");
});

for (const w of warns) console.log(`warn  ${w}`);
for (const e of errors) console.log(`error ${e}`);
console.log(`${list.length} candidates: ${errors.length} errors, ${warns.length} warnings`);
process.exit(errors.length ? 1 : 0);
