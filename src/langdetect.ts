// 文章の言語を推定する（13言語）。翻訳が要るかどうかの判断に使う。
// フィードが名乗る言語は当てにならない（未記入・誤記・多言語のフィード）ので、記事の文字から判断する。
//  1. 文字の種類：かな → ja、ハングル → ko、アラビア文字 → ar、デーヴァナーガリー → hi、
//     漢字だけ → 簡体字と繁体字に特有の字の数で zh-Hans / zh-Hant。
//  2. ラテン文字：言語ごとのよく使う機能語（冠詞・前置詞など）の出現数で en/es/pt-BR/fr/de/it/id。
// 判断できないときは "" を返す（呼ぶ側はフィードの言語を使う）。

const STOP: Record<string, string[]> = {
  en: ["the", "and", "of", "to", "is", "in", "that", "for", "with", "it", "this", "on", "are", "was", "be", "you", "from", "have"],
  es: ["el", "la", "de", "que", "y", "los", "las", "en", "un", "una", "por", "con", "para", "es", "del", "se", "lo", "más"],
  "pt-BR": ["o", "a", "de", "que", "e", "os", "as", "em", "um", "uma", "para", "com", "não", "do", "da", "no", "na", "é"],
  fr: ["le", "la", "les", "de", "des", "et", "un", "une", "est", "que", "en", "du", "pour", "dans", "pas", "qui", "sur", "au"],
  de: ["der", "die", "das", "und", "ist", "nicht", "ein", "eine", "zu", "den", "mit", "von", "sich", "auf", "für", "auch", "dem", "es"],
  it: ["il", "la", "di", "che", "e", "un", "una", "per", "non", "del", "della", "con", "sono", "le", "gli", "è", "nel", "anche"],
  id: ["yang", "dan", "di", "ini", "itu", "dengan", "untuk", "dari", "dalam", "tidak", "akan", "pada", "ada", "juga", "ke", "oleh", "bisa", "atau"],
};
const STOP_SETS = Object.entries(STOP).map(([lang, words]) => [lang, new Set(words)] as const);

// 簡体字だけ・繁体字だけで使う、よく出る字
const SIMPLIFIED = "这们来时说国个对会学经发动过进还样问题现实应关点书车东门见长头间听开么为与产无业从将务难";
const TRADITIONAL = "這們來時說國個對會學經發動過進還樣問題現實應關點書車東門見長頭間聽開麼為與產無業從將務難";

function count(text: string, re: RegExp): number {
  return text.match(re)?.length ?? 0;
}

export function detectLanguage(raw: string): string {
  const text = raw.replace(/https?:\/\/\S+/g, " ").replace(/<[^>]+>/g, " ").slice(0, 4000);
  const kana = count(text, /[぀-ヿ]/g);
  const hangul = count(text, /[가-힯]/g);
  const han = count(text, /[一-鿿]/g);
  const arabic = count(text, /[؀-ۿ]/g);
  const deva = count(text, /[ऀ-ॿ]/g);
  const latin = count(text, /[A-Za-zÀ-ÿ]/g);
  const total = kana + hangul + han + arabic + deva + latin;
  if (total < 8) return "";

  if (kana >= 3 && kana + han > total * 0.2) return "ja";
  if (hangul > total * 0.2) return "ko";
  if (arabic > total * 0.3) return "ar";
  if (deva > total * 0.3) return "hi";
  if (han > total * 0.3) {
    let s = 0;
    let t = 0;
    for (const ch of text) {
      if (SIMPLIFIED.includes(ch)) s++;
      else if (TRADITIONAL.includes(ch)) t++;
    }
    return t > s ? "zh-Hant" : "zh-Hans";
  }
  if (latin < total * 0.5) return "";

  const words = text.toLowerCase().match(/[a-zà-ÿ]+/g) ?? [];
  if (words.length < 4) return "";
  let best = "";
  let bestScore = 0;
  let second = 0;
  for (const [lang, set] of STOP_SETS) {
    let n = 0;
    for (const w of words) if (set.has(w)) n++;
    if (n > bestScore) {
      second = bestScore;
      bestScore = n;
      best = lang;
    } else if (n > second) second = n;
  }
  // 機能語がほとんどない、または2位と差がない（短い文・固有名詞ばかり）なら判断しない
  if (bestScore < 2 || bestScore < second * 1.25) return "";
  return best;
}
