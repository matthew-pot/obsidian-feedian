// 地域：同じ言語でも、国によって関心は違う（英語ならアメリカ・イギリス・インド、スペイン語ならスペイン・メキシコ・アルゼンチン）。
// ニュース、政治・社会、スポーツ、経済、教育、暮らし、旅行、エンタメは特に国ごとの差が大きい。
// 利用者は自分の国や関心のある国・地域を（複数）選び、カタログの各フィードには主な読者の国（region）を付ける。
// 国際的に読まれる媒体（テクノロジー・科学など）は region を空にする。

import { sortName } from "../sort-name";
import { PRIORITY_BETA, rankWeight } from "./priority";

/** 選べる国・地域（ISO 3166-1 の国コード）。カタログの26言語の主な読者の国 */
export const REGIONS = [
  "US", "GB", "IN", "CA", "AU", "IE", "NZ", "SG", "ZA", "NG", "PH", "MY", "GH", "LK", "JM",
  "UG", "RW", "ZM", "ZW", "NA", "MW", "BZ", "TT", "BB", "BS", "GY", "LC", "FJ", "PG", "MT", "MV",
  "EC", "UY", "VE", "BO", "PY", "CR", "PA", "GT", "SV", "HN", "DO", "CU", "PR",
  "DZ", "TN", "KW", "IQ", "PS", "SD", "CD", "MG", "MZ", "HT",
  "JP", "KR", "CN", "TW", "HK",
  "ES", "MX", "AR", "CO", "CL", "PE", "BR", "PT",
  "FR", "BE", "CH", "DE", "AT", "IT",
  "SA", "EG", "AE", "MA", "QA", "JO", "LB", "SY", "IL", "ID",
  "SN", "CM", "BF", "ML", "BJ",
  "RU", "KZ", "EE", "LV", "LT", "TR", "IR", "PK", "BD", "VN", "TH", "KE", "TZ",
];

/** 言語ごとの主な国（言語と国・地域の画面で、すぐ足せる候補として出す） */
export const MAIN_REGIONS: Record<string, string[]> = {
  en: ["US", "GB", "IN", "CA", "AU", "NZ", "IE", "ZA", "SG", "HK", "AE", "PK"],
  ja: ["JP"],
  ko: ["KR"],
  "zh-Hans": ["CN", "SG", "MY"],
  "zh-Hant": ["TW", "HK"],
  es: ["ES", "MX", "AR", "CO", "CL", "PE"],
  "pt-BR": ["BR", "PT"],
  ar: ["SA", "EG", "AE", "MA"],
  hi: ["IN"],
  id: ["ID"],
  fr: ["FR", "CA", "BE", "CH"],
  de: ["DE", "AT", "CH"],
  it: ["IT", "CH"],
  ru: ["RU", "KZ"],
  tr: ["TR"],
  fa: ["IR"],
  ur: ["PK", "IN"],
  bn: ["BD", "IN"],
  vi: ["VN"],
  th: ["TH"],
  fil: ["PH"],
  sw: ["KE", "TZ"],
  mr: ["IN"],
  te: ["IN"],
  ta: ["IN"],
  ms: ["MY"],
};

/** 国によって関心が大きく違う分野 */
export const REGIONAL_FIELDS = new Set(["news", "politics-society", "sports", "business", "finance", "education", "lifestyle", "travel-regional", "entertainment", "music"]);

/** 端末の言語設定とタイムゾーンから、利用者の国を推定する（初期値。わからなければ空） */
export function guessRegions(locales: readonly string[] = navigatorLocales(), timeZone = currentTimeZone()): string[] {
  for (const loc of locales) {
    const r = loc.split(/[-_]/).slice(1).find((x) => /^[A-Za-z]{2}$/.test(x))?.toUpperCase();
    if (r && REGIONS.includes(r)) return [r];
  }
  const tz = TZ_REGION[timeZone];
  return tz ? [tz] : [];
}

/** 国の名前（表示の言語で） */
/**
 * 国の名前（表示の言語で）。ふだん使う呼び方にする。
 * Intl の名前は正式名称に近く長いもの（アメリカ合衆国、中華人民共和国香港特別行政区、대한민국）があるので、
 * そうした国は短い形を使う。ただし短い形が略語（EE. UU.・É.-U.・USA）になる言語では、長い方のまま。
 * 英語は例外で、表示の幅が限られるので US・UK の略語を使う（英語圏でふつうに通じる）。
 */
const PREFER_SHORT = new Set(["US", "HK", "KR"]);
const PREFER_SHORT_EN = new Set(["US", "GB", "HK", "KR"]);
const ABBREVIATION = /\.|॰|^[A-Z]{2,3}$/;

export function regionName(code: string, uiLang: string): string {
  try {
    const long = new Intl.DisplayNames([uiLang], { type: "region" }).of(code) ?? code;
    const english = uiLang.toLowerCase().startsWith("en");
    if (!(english ? PREFER_SHORT_EN : PREFER_SHORT).has(code)) return long;
    const short = new Intl.DisplayNames([uiLang], { type: "region", style: "short" }).of(code) ?? long;
    return english || !ABBREVIATION.test(short) ? short : long;
  } catch {
    return code;
  }
}

/** 国・地域の選択肢（表示の言語での名前の順） */
export function regionOptions(uiLang: string): { code: string; name: string }[] {
  const collator = new Intl.Collator(uiLang);
  return REGIONS.map((code) => ({ code, name: regionName(code, uiLang) })).sort((a, b) =>
    collator.compare(sortName(a.name, uiLang), sortName(b.name, uiLang)),
  );
}

/**
 * カタログの候補の重み。利用者が選んだ国・地域のフィードは上げ、それ以外の国のフィードは下げる。
 * 選んだ国・地域は、並べた順が優先順位：1番目の国をいちばん上げ、2番目はその半分、3番目は3分の1…だけ上げる。
 * 国ごとの差が大きい分野のフィードほど、選んでいない国のものを強く下げる（例：イギリスの政治ニュースは、アメリカだけを選んだ利用者にはまず要らない）。
 * 国・地域を選んでいないとき・国際的なフィード（region が空）は 1。
 */
export function regionFactor(feedRegion: string | undefined, userRegions: readonly string[], regional: boolean): number {
  if (!feedRegion || userRegions.length === 0) return 1;
  const rank = userRegions.indexOf(feedRegion);
  if (rank >= 0) return 1 + (regional ? 0.6 : 0.2) * rankWeight(rank, PRIORITY_BETA.regions);
  // 国ごとの差が大きい分野では、選んでいない国のものは事実上外す（上位の5%未満になり、候補に出ない）
  return regional ? 0.02 : 0.7;
}

function navigatorLocales(): readonly string[] {
  return typeof navigator !== "undefined" ? (navigator.languages ?? [navigator.language]) : [];
}
function currentTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    return "";
  }
}

/** 主なタイムゾーン → 国（端末の言語設定に国が入っていないときの手がかり） */
const TZ_REGION: Record<string, string> = {
  "America/New_York": "US", "America/Chicago": "US", "America/Denver": "US", "America/Los_Angeles": "US", "America/Phoenix": "US", "America/Anchorage": "US", "Pacific/Honolulu": "US",
  "Europe/London": "GB", "Europe/Dublin": "IE", "Asia/Kolkata": "IN", "Asia/Calcutta": "IN",
  "America/Toronto": "CA", "America/Vancouver": "CA", "America/Edmonton": "CA", "America/Winnipeg": "CA", "America/Halifax": "CA", "America/Montreal": "CA",
  "Australia/Sydney": "AU", "Australia/Melbourne": "AU", "Australia/Brisbane": "AU", "Australia/Perth": "AU", "Australia/Adelaide": "AU",
  "Pacific/Auckland": "NZ", "Asia/Singapore": "SG", "Africa/Johannesburg": "ZA", "Africa/Lagos": "NG", "Asia/Manila": "PH",
  "Asia/Kuala_Lumpur": "MY", "Asia/Kuching": "MY", "Africa/Accra": "GH", "Asia/Colombo": "LK", "America/Jamaica": "JM",
  "Africa/Kampala": "UG", "Africa/Kigali": "RW", "Africa/Lusaka": "ZM", "Africa/Harare": "ZW", "Africa/Windhoek": "NA", "Africa/Blantyre": "MW",
  "America/Belize": "BZ", "America/Port_of_Spain": "TT", "America/Barbados": "BB", "America/Nassau": "BS", "America/Guyana": "GY", "America/St_Lucia": "LC",
  "Pacific/Fiji": "FJ", "Pacific/Port_Moresby": "PG", "Europe/Malta": "MT", "Indian/Maldives": "MV",
  "America/Guayaquil": "EC", "America/Montevideo": "UY", "America/Caracas": "VE", "America/La_Paz": "BO", "America/Asuncion": "PY", "America/Costa_Rica": "CR",
  "America/Panama": "PA", "America/Guatemala": "GT", "America/El_Salvador": "SV", "America/Tegucigalpa": "HN", "America/Santo_Domingo": "DO", "America/Havana": "CU", "America/Puerto_Rico": "PR",
  "Africa/Algiers": "DZ", "Africa/Tunis": "TN", "Asia/Kuwait": "KW", "Asia/Baghdad": "IQ", "Asia/Gaza": "PS", "Asia/Hebron": "PS", "Africa/Khartoum": "SD",
  "Africa/Kinshasa": "CD", "Africa/Lubumbashi": "CD", "Indian/Antananarivo": "MG", "Africa/Maputo": "MZ", "America/Port-au-Prince": "HT",
  "Europe/Madrid": "ES", "America/Mexico_City": "MX", "America/Argentina/Buenos_Aires": "AR", "America/Buenos_Aires": "AR", "America/Bogota": "CO", "America/Santiago": "CL", "America/Lima": "PE",
  "America/Sao_Paulo": "BR", "Europe/Lisbon": "PT", "Europe/Paris": "FR", "Europe/Brussels": "BE", "Europe/Zurich": "CH",
  "Europe/Berlin": "DE", "Europe/Vienna": "AT", "Europe/Rome": "IT",
  "Asia/Shanghai": "CN", "Asia/Taipei": "TW", "Asia/Hong_Kong": "HK",
  "Asia/Riyadh": "SA", "Africa/Cairo": "EG", "Asia/Dubai": "AE", "Africa/Casablanca": "MA", "Asia/Qatar": "QA", "Asia/Amman": "JO",
  "Asia/Beirut": "LB", "Asia/Damascus": "SY", "Asia/Jerusalem": "IL",
  "Africa/Dakar": "SN", "Africa/Douala": "CM", "Africa/Ouagadougou": "BF", "Africa/Bamako": "ML", "Africa/Porto-Novo": "BJ",
  "Europe/Moscow": "RU", "Asia/Yekaterinburg": "RU", "Asia/Novosibirsk": "RU", "Asia/Vladivostok": "RU", "Asia/Almaty": "KZ",
  "Europe/Tallinn": "EE", "Europe/Riga": "LV", "Europe/Vilnius": "LT", "Europe/Istanbul": "TR", "Asia/Tehran": "IR", "Asia/Karachi": "PK",
  "Asia/Dhaka": "BD", "Asia/Ho_Chi_Minh": "VN", "Asia/Saigon": "VN", "Asia/Bangkok": "TH", "Africa/Nairobi": "KE", "Africa/Dar_es_Salaam": "TZ",
};
