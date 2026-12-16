// 翻訳で訳す先に選べる言語。フィードのカタログがある言語（catalog/vocab.ts の CONTENT_LANGS）とは別の一覧。
//
// 選び方：話者（第二言語として話す人を含む）がおよそ 500 万人以上で、独自の書き言葉がある言語。話者数は Unicode CLDR による。
//  - 書き言葉が他の言語と同じもの（中国語の呉語・贛語など、アラビア語の各地の口語、タイ語のイサーン方言など）と、
//    ふつう方言とされるもの（バイエルン語、ヒンディー語圏のアワディー語・マガヒー語など）は入れない。
//  - CLDR の数は少なめだが、ほかの統計では 500 万人を超える言語（リンガラ語・モンゴル語・キルギス語）は入れる。
//
// 4 つ目は、その言語に訳せる翻訳 API：d = DeepL、g = Google（2026-12 に各社の一覧で確認）。AI にはどれも頼める。

import { sortName } from "./sort-name";
import { extraName } from "./language-names";
import type { FeedianSettings } from "./types";

type Row = [code: string, native: string, english: string, apis: string];

const ROWS: Row[] = [
  // カタログのある 25 言語
  ["en", "English", "English", "dg"],
  ["ja", "日本語", "Japanese", "dg"],
  ["ko", "한국어", "Korean", "dg"],
  ["zh-Hans", "简体中文", "Simplified Chinese", "dg"],
  ["zh-Hant", "繁體中文", "Traditional Chinese", "dg"],
  ["es", "Español", "Spanish", "dg"],
  ["pt-BR", "Português (Brasil)", "Brazilian Portuguese", "dg"],
  ["ar", "العربية", "Arabic", "dg"],
  ["hi", "हिन्दी", "Hindi", "dg"],
  ["id", "Bahasa Indonesia", "Indonesian", "dg"],
  ["fr", "Français", "French", "dg"],
  ["de", "Deutsch", "German", "dg"],
  ["it", "Italiano", "Italian", "dg"],
  ["ru", "Русский", "Russian", "dg"],
  ["tr", "Türkçe", "Turkish", "dg"],
  ["fa", "فارسی", "Persian", "dg"],
  ["ur", "اردو", "Urdu", "dg"],
  ["bn", "বাংলা", "Bengali", "dg"],
  ["vi", "Tiếng Việt", "Vietnamese", "dg"],
  ["th", "ไทย", "Thai", "dg"],
  ["fil", "Filipino", "Filipino", "dg"],
  ["sw", "Kiswahili", "Swahili", "dg"],
  ["mr", "मराठी", "Marathi", "dg"],
  ["te", "తెలుగు", "Telugu", "dg"],
  ["ta", "தமிழ்", "Tamil", "dg"],
  // 地域で書き方が違うもの。Google は英語とスペイン語の地域を区別しない（スペイン語はどちらも同じ訳になる。英語は「English」だけにする）
  ["en-GB", "English (GB)", "British English", "d"],
  ["es-419", "Español (Latinoamérica)", "Latin American Spanish", "dg"],
  ["es-ES", "Español (España)", "European Spanish (as written in Spain)", "dg"],
  ["pt-PT", "Português (Portugal)", "European Portuguese", "dg"],
  ["de-CH", "Deutsch (Schweiz)", "Swiss Standard German (Swiss spelling and vocabulary, always ss and never ß)", "dg"],
  // ヨーロッパ
  ["pl", "Polski", "Polish", "dg"],
  ["uk", "Українська", "Ukrainian", "dg"],
  ["nl", "Nederlands", "Dutch", "dg"],
  ["ro", "Română", "Romanian", "dg"],
  ["cs", "Čeština", "Czech", "dg"],
  ["sv", "Svenska", "Swedish", "dg"],
  ["hu", "Magyar", "Hungarian", "dg"],
  ["el", "Ελληνικά", "Greek", "dg"],
  ["ca", "Català", "Catalan", "dg"],
  ["sr", "Српски", "Serbian (Cyrillic script)", "dg"],
  ["bg", "Български", "Bulgarian", "dg"],
  ["da", "Dansk", "Danish", "dg"],
  ["sk", "Slovenčina", "Slovak", "dg"],
  ["sq", "Shqip", "Albanian", "dg"],
  ["hr", "Hrvatski", "Croatian", "dg"],
  ["fi", "Suomi", "Finnish", "dg"],
  ["nb", "Norsk bokmål", "Norwegian Bokmål", "dg"],
  // 西アジア・中央アジア
  ["he", "עברית", "Hebrew", "dg"],
  ["az", "Azərbaycanca", "Azerbaijani (Latin script)", "dg"],
  ["az-Arab", "تۆرکجه", "South Azerbaijani (Perso-Arabic script)", ""],
  ["ku", "Kurdî (Kurmancî)", "Kurmanji Kurdish (Latin script)", "dg"],
  ["ckb", "کوردیی ناوەندی", "Central Kurdish (Sorani)", "dg"],
  ["hy", "Հայերեն", "Armenian", "dg"],
  ["kk", "Қазақша", "Kazakh (Cyrillic script)", "dg"],
  ["uz", "Oʻzbekcha", "Uzbek (Latin script)", "dg"],
  ["tg", "Тоҷикӣ", "Tajik", "dg"],
  ["tk", "Türkmençe", "Turkmen", "dg"],
  ["ky", "Кыргызча", "Kyrgyz", "dg"],
  ["ug", "ئۇيغۇرچە", "Uyghur (Arabic script)", "g"],
  ["ps", "پښتو", "Pashto", "dg"],
  ["bal", "بلۏچی", "Balochi", ""],
  // 南アジア
  ["pa", "ਪੰਜਾਬੀ", "Punjabi (Gurmukhi script)", "dg"],
  ["pa-Arab", "پنجابی", "Punjabi (Shahmukhi script)", "g"],
  ["skr", "سرائیکی", "Saraiki", ""],
  ["sd", "سنڌي", "Sindhi (Arabic script)", "g"],
  ["ks", "کٲشُر", "Kashmiri (Perso-Arabic script)", ""],
  ["gu", "ગુજરાતી", "Gujarati", "dg"],
  ["kn", "ಕನ್ನಡ", "Kannada", "g"],
  ["ml", "മലയാളം", "Malayalam", "dg"],
  ["or", "ଓଡ଼ିଆ", "Odia", "g"],
  ["as", "অসমীয়া", "Assamese", "dg"],
  ["bho", "भोजपुरी", "Bhojpuri", "dg"],
  ["mai", "मैथिली", "Maithili", "dg"],
  ["sat", "ᱥᱟᱱᱛᱟᱲᱤ", "Santali (Ol Chiki script)", ""],
  ["ne", "नेपाली", "Nepali", "dg"],
  ["si", "සිංහල", "Sinhala", "g"],
  // 東アジア・東南アジア・オセアニア
  ["yue", "粵語", "written Cantonese (Traditional characters)", "dg"],
  ["mn", "Монгол", "Mongolian (Cyrillic script)", "dg"],
  ["ii", "ꆈꌠꉙ", "Nuosu Yi (Sichuan Yi, Yi script)", ""],
  ["my", "မြန်မာ", "Burmese", "dg"],
  ["km", "ខ្មែរ", "Khmer", "g"],
  ["lo", "ລາວ", "Lao", "g"],
  ["ms", "Bahasa Melayu", "Malay", "dg"],
  ["jv", "Basa Jawa", "Javanese (Latin script)", "dg"],
  ["su", "Basa Sunda", "Sundanese (Latin script)", "dg"],
  ["mad", "Bhâsa Madhurâ", "Madurese (Latin script)", ""],
  ["min", "Baso Minangkabau", "Minangkabau (Latin script)", "g"],
  ["ban", "Basa Bali", "Balinese (Latin script)", "g"],
  ["ceb", "Cebuano", "Cebuano", "dg"],
  ["ilo", "Ilokano", "Ilocano", "g"],
  ["hil", "Hiligaynon", "Hiligaynon", "g"],
  ["tpi", "Tok Pisin", "Tok Pisin", ""],
  // アフリカ
  ["am", "አማርኛ", "Amharic", "g"],
  ["ti", "ትግርኛ", "Tigrinya", "g"],
  ["om", "Afaan Oromoo", "Oromo", "dg"],
  ["so", "Soomaali", "Somali", "g"],
  ["ha", "Hausa", "Hausa (Latin script)", "dg"],
  ["yo", "Yorùbá", "Yoruba", "g"],
  ["ig", "Igbo", "Igbo", "dg"],
  ["pcm", "Naijá", "Nigerian Pidgin", ""],
  ["ff", "Fulfulde", "Fulah (Fulfulde, Latin script)", "g"],
  ["wo", "Wolof", "Wolof", "dg"],
  ["bm", "Bamanankan", "Bambara (Latin script)", "g"],
  ["dyu", "Julakan", "Dyula", ""],
  ["mos", "Mooré", "Mossi (Mooré)", ""],
  ["ak", "Akan (Twi)", "Akan (Twi)", "g"],
  ["ee", "Eʋegbe", "Ewe", "g"],
  ["kri", "Krio", "Krio (Sierra Leone)", "g"],
  ["zgh", "ⵜⴰⵎⴰⵣⵉⵖⵜ", "Standard Moroccan Tamazight (Tifinagh script)", ""],
  ["ln", "Lingála", "Lingala", "dg"],
  ["lua", "Tshiluba", "Luba-Kasai (Tshiluba)", ""],
  ["rw", "Ikinyarwanda", "Kinyarwanda", "g"],
  ["rn", "Ikirundi", "Kirundi", "g"],
  ["lg", "Luganda", "Luganda", "g"],
  ["ki", "Gĩkũyũ", "Kikuyu", ""],
  ["luo", "Dholuo", "Luo (Dholuo)", "g"],
  ["mg", "Malagasy", "Malagasy", "dg"],
  ["ny", "Chichewa", "Chichewa (Nyanja)", "g"],
  ["bem", "Ichibemba", "Bemba", "g"],
  ["sn", "chiShona", "Shona", "g"],
  ["umb", "Umbundu", "Umbundu", ""],
  ["kmb", "Kimbundu", "Kimbundu", ""],
  ["zu", "isiZulu", "Zulu", "dg"],
  ["xh", "isiXhosa", "Xhosa", "dg"],
  ["af", "Afrikaans", "Afrikaans", "dg"],
  ["st", "Sesotho", "Southern Sotho", "dg"],
  ["nso", "Sesotho sa Leboa", "Northern Sotho (Sepedi)", "g"],
  ["tn", "Setswana", "Tswana", "dg"],
  ["ts", "Xitsonga", "Tsonga", "dg"],
  // アメリカ大陸
  ["ht", "Kreyòl ayisyen", "Haitian Creole", "dg"],
  ["qu", "Runasimi", "Quechua", "dg"],
  ["gn", "Avañeʼẽ", "Guarani", "dg"],
];

const BY_CODE = new Map(ROWS.map((r) => [r[0], r]));

/** 訳す先に選べる言語の符号 */
export const TARGET_LANGS: readonly string[] = ROWS.map((r) => r[0]).filter((l) => l !== "es");

/** 読む言語 → 訳す先の選択肢（地域で分けた言語は、その両方） */
const VARIANTS: Record<string, string[]> = { en: ["en", "en-GB"], es: ["es-419", "es-ES"], "pt-BR": ["pt-BR", "pt-PT"], de: ["de", "de-CH"] };

/**
 * Obsidian の表示言語 → 訳す先の初期値（一覧に無い言語は ""）。
 * Obsidian のスペイン語とドイツ語には地域の区別が無いので、端末の地域で決める。
 */
export function targetForUi(obsidianLang: string, systemLang: string): string {
  const l = obsidianLang.toLowerCase().replace(/_/g, "-");
  if (l === "en-gb") return "en-GB";
  if (l === "pt" || l === "pt-pt") return "pt-PT";
  // 粵語・台湾語の利用者は、繁体字の中国語で読む
  if (/^(yue|nan)(-|$)/.test(l)) return "zh-Hant";
  const lang = normalizeLang(l) ?? "";
  if (lang === "es") return spanishFor(l === "es" ? systemLang : l);
  if (lang === "de") return /^de-(ch|li)$/i.test(l === "de" ? systemLang : l) ? "de-CH" : "de";
  return lang;
}

/** スペイン語の地域：スペイン以外の国が分かっていれば、ラテンアメリカ */
export function spanishFor(locale: string): string {
  return /^es-(?!es\b)/i.test(locale) ? "es-419" : "es-ES";
}

/** 保存してある訳文を、今の訳す先のものとして使えるか。地域で分ける前の "es" は、どちらのスペイン語にも使う */
export function sameTarget(saved: string, target: string): boolean {
  return saved === target || (saved === "es" && target.startsWith("es-"));
}

/** その言語自身での名前 */
export const LANG_NAMES: Record<string, string> = Object.fromEntries(ROWS.map((r) => [r[0], r[1]]));

/** AI への指示に書く、英語での名前（文字の種類が分かれる言語は、使う文字も） */
export function englishName(lang: string): string {
  return BY_CODE.get(lang)?.[2] ?? lang;
}

type Provider = FeedianSettings["translation"]["provider"];

/** その翻訳サービスで訳せる言語か。AI はどれも可。"" は Obsidian の表示言語で、どのサービスも対応している */
export function supportsTarget(provider: Provider, lang: string): boolean {
  if (!lang || (provider !== "deepl" && provider !== "google")) return true;
  return !!BY_CODE.get(lang)?.[3].includes(provider === "deepl" ? "d" : "g");
}

/** 表示言語での名前と、その言語自身での名前（「ウクライナ語 · Українська」） */
export function targetLabel(lang: string, ui: string): string {
  const native = LANG_NAMES[lang] ?? lang;
  const name = uiName(lang, ui);
  return name.toLowerCase() === native.toLowerCase() || sameLanguage(lang, ui) ? native : `${name} · ${native}`;
}

const displayNames = new Map<string, Intl.DisplayNames>();
function uiName(lang: string, ui: string): string {
  const extra = extraName(lang, ui);
  if (extra) return extra;
  let names = displayNames.get(ui);
  if (!names) displayNames.set(ui, (names = new Intl.DisplayNames([ui, "en"], { type: "language", languageDisplay: "standard", fallback: "none" })));
  return names.of(lang) ?? englishName(lang).replace(/ \(.*\)$/, "");
}

/**
 * 選択肢の並び：読む言語を先に（その優先順で）、残りは表示言語での名前の順。
 * 選んでいる翻訳サービスで訳せない言語は、別に分けて返す。
 */
export function targetChoices(provider: Provider, reading: readonly string[], ui: string): { ready: string[]; unsupported: string[] } {
  const first = reading.flatMap((l) => VARIANTS[l] ?? [l]).filter((l) => TARGET_LANGS.includes(l));
  const collator = new Intl.Collator(ui);
  const key = new Map(TARGET_LANGS.map((l) => [l, sortName(uiName(l, ui), ui)]));
  const rest = TARGET_LANGS.filter((l) => !first.includes(l)).sort((a, b) => collator.compare(key.get(a)!, key.get(b)!));
  const all = [...first, ...rest];
  return { ready: all.filter((l) => supportsTarget(provider, l)), unsupported: all.filter((l) => !supportsTarget(provider, l)) };
}

// フィードが名乗る符号のうち、一覧の符号と違うもの
const ALIASES: Record<string, string> = { tl: "fil", no: "nb", nn: "nb", iw: "he", in: "id", jw: "jv", tw: "ak", kmr: "ku", azb: "az-Arab", pnb: "pa-Arab", lah: "pa-Arab" };

/** フィードが示す言語を、一覧の符号に合わせる（知らない言語は undefined） */
export function normalizeLang(l: string | null | undefined): string | undefined {
  const lower = l?.trim().toLowerCase().replace(/_/g, "-");
  if (!lower) return undefined;
  if (/^zh(-|$)/.test(lower)) return /hant|tw|hk|mo/.test(lower) ? "zh-Hant" : "zh-Hans";
  if (/^pt(-|$)/.test(lower)) return "pt-BR";
  if (/^pa-(arab|pk)/.test(lower)) return "pa-Arab";
  if (/^az-(arab|ir)/.test(lower)) return "az-Arab";
  const base = lower.split("-")[0] ?? lower;
  const code = ALIASES[base] ?? base;
  return BY_CODE.has(code) ? code : undefined;
}

/** 同じ言語か（en と en-US、pt と pt-BR などは同じとみなす。文字が違う pa と pa-Arab は別） */
export function sameLanguage(a: string, b: string): boolean {
  if (!a || !b) return false;
  const norm = (x: string) => normalizeLang(x) ?? x.toLowerCase().split("-")[0];
  const base = (x: string) => (norm(x) === "pt-BR" ? "pt" : norm(x));
  return base(a) === base(b);
}

// 文字や語が似ていて、記事の文章からは見分けられない言語。フィードがそう名乗っていれば、そちらを信じる
const LOOKALIKES: Record<string, string[]> = {
  id: ["ms", "jv", "su", "min", "ban", "mad"],
  hi: ["bho", "mai"],
  ur: ["pa-Arab", "skr", "ks"],
  fa: ["az-Arab", "bal"],
  fil: ["ceb", "ilo", "hil"],
  "zh-Hant": ["yue"],
  "zh-Hans": ["yue"],
  en: ["pcm", "kri", "tpi"],
  fr: ["ht"],
};

/** 記事の言語：文章からの推定を優先し、見分けられないときはフィードの言語 */
export function pickLang(detected: string, feed: string | undefined): string {
  if (!detected) return feed ?? "";
  return feed && LOOKALIKES[detected]?.includes(feed) ? feed : detected;
}
