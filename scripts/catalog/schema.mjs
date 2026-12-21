// カタログの見直しで使う共通の表：語彙（分野・下位の話題）、国、言語、候補の項目の決まり。
// 値は src/ の TypeScript から読み取る（同じ表を二か所に書かないため）。
import { readFileSync } from "fs";

const read = (p) => readFileSync(new URL(`../../${p}`, import.meta.url), "utf8");
const vocab = read("src/catalog/vocab.ts");
const regions = read("src/catalog/regions.ts");

export const LANGS = ["en", "ja", "ko", "zh-Hans", "zh-Hant", "es", "pt-BR", "ar", "hi", "id", "fr", "de", "it", "ru", "tr", "fa", "ur", "bn", "vi", "th", "fil", "sw", "mr", "te", "ta", "ms"];
/** 最上位の分野 */
export const FIELDS = [...vocab.matchAll(/^\s*\{ id: "([a-z-]+)", labels:/gm)].map((m) => m[1]);
/** 下位の話題 → 上位の id */
export const BROADER = new Map([...vocab.matchAll(/^\s*\["([a-z-]+)",\s*"([a-z-]+)",\s*"/gm)].map((m) => [m[1], m[2]]));
export const SUBTOPICS = [...BROADER.keys()];
export const CONCEPT_IDS = new Set([...FIELDS, ...SUBTOPICS]);
export function topField(tag) {
  let t = tag;
  for (let i = 0; i < 5 && BROADER.has(t); i++) t = BROADER.get(t);
  return FIELDS.includes(t) ? t : undefined;
}

const list = (name) => [...(new RegExp(`${name}\\s*=\\s*(?:new Set\\()?\\[([\\s\\S]*?)\\]`).exec(regions)?.[1] ?? "").matchAll(/"([^"]+)"/g)].map((m) => m[1]);
/** 利用者が選べる国・地域 */
export const REGIONS = list("REGIONS");
/** 国によって関心が大きく違う分野 */
export const REGIONAL_FIELDS = new Set(list("REGIONAL_FIELDS"));
/** 言語 → 主な国 */
export const MAIN_REGIONS = Object.fromEntries(
  [...(/MAIN_REGIONS[^=]*=\s*\{([\s\S]*?)\n\};/.exec(regions)?.[1] ?? "").matchAll(/^\s*"?([\w-]+)"?:\s*\[([^\]]*)\]/gm)].map((m) => [
    m[1],
    [...m[2].matchAll(/"([A-Z]{2})"/g)].map((x) => x[1]),
  ]),
);
/** MAIN_REGIONS に出てこない国の言語（選べる国のうち、言語の主な国の一覧にないもの） */
const EXTRA_REGION_LANGS = {
  IE: ["en"], NZ: ["en"], SG: ["en", "zh-Hans"], ZA: ["en"], NG: ["en"], PH: ["en"],
  CL: ["es"], PE: ["es"], QA: ["ar"], JO: ["ar"], CN: ["zh-Hans"], JP: ["ja"], KR: ["ko"], TW: ["zh-Hant"], HK: ["zh-Hant"],
  LB: ["ar"], SY: ["ar"], IL: ["ar"], SN: ["fr"], CM: ["fr", "en"], BF: ["fr"], ML: ["fr"], BJ: ["fr"], EE: ["ru"], LV: ["ru"], LT: ["ru"], KE: ["sw", "en"], TZ: ["sw", "en"], PK: ["ur", "en"], BD: ["bn", "en"],
  AE: ["en"], MY: ["en"], GH: ["en"], LK: ["en"], JM: ["en"], UG: ["en"], RW: ["en"], ZM: ["en"], ZW: ["en"], NA: ["en"], MW: ["en"], BZ: ["en"],
  TT: ["en"], BB: ["en"], BS: ["en"], GY: ["en"], LC: ["en"], FJ: ["en"], PG: ["en"], MT: ["en"], MV: ["en"],
  EC: ["es"], UY: ["es"], VE: ["es"], BO: ["es"], PY: ["es"], CR: ["es"], PA: ["es"], GT: ["es"], SV: ["es"], HN: ["es"], DO: ["es"], CU: ["es"], PR: ["es"],
  DZ: ["ar", "fr"], TN: ["ar", "fr"], KW: ["ar"], IQ: ["ar"], PS: ["ar"], SD: ["ar"], CD: ["fr"], MG: ["fr"], MZ: ["pt-BR", "en"], HT: ["fr"],
};
/** 国 → その国で読まれる言語（MAIN_REGIONS の逆と、上の補い） */
export function langsOfRegion(region) {
  const out = new Set([...LANGS.filter((l) => (MAIN_REGIONS[l] ?? []).includes(region)), ...(EXTRA_REGION_LANGS[region] ?? [])]);
  return LANGS.filter((l) => out.has(l));
}

export const KINDS = ["article", "video"];
export const NATURES = ["media", "news", "official", "personal", "aggregator"];
export const OWNERSHIPS = ["state", "public"];

/** YouTube：ショートとライブを除いた、チャンネルの通常の動画の再生リスト（UC… の UC を UULF に替えたもの） */
export const YT_UPLOADS = /^https:\/\/www\.youtube\.com\/feeds\/videos\.xml\?playlist_id=UULF[\w-]{22}$/;
/** 配信の録画の再生リスト（UULV…）。動画をほとんど出さず、配信が本体のチャンネルのために、この分野だけで使う */
export const YT_LIVE = /^https:\/\/www\.youtube\.com\/feeds\/videos\.xml\?playlist_id=UULV[\w-]{22}$/;
export const LIVE_FIELDS = ["vtuber", "streamer"];
export const isYouTube = (url) => /(^|\.)youtube\.com$/.test(new URL(url).hostname);
