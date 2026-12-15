// 文章の言語を推定する。翻訳が要るかどうかの判断に使う。
// フィードが名乗る言語は当てにならない（未記入・誤記・多言語のフィード）ので、記事の文字から判断する。
//  1. 文字の種類：かな → ja、ハングル → ko、アラビア文字 → ar、デーヴァナーガリー → hi、
//     漢字だけ → 簡体字と繁体字に特有の字の数で zh-Hans / zh-Hant。
//     キリル文字 → ru、タイ文字 → th、ベンガル文字 → bn、タミル文字 → ta、テルグ文字 → te。
//     アラビア文字は、ウルドゥー語だけの字（ٹ ڈ ڑ ں ے）があれば ur、ペルシア語の字（پ چ ژ گ ی ک）が多ければ fa、ほかは ar。
//     デーヴァナーガリーは、マラーティー語に多い語（आहे・आणि…）がヒンディー語の語（है・और…）より多ければ mr、ほかは hi。
//     そのほか、その言語だけの文字（ギリシャ文字・ヘブライ文字・グジャラート文字など）は SCRIPTS、
//     キリル文字とアラビア文字のロシア語・アラビア語以外は、その言語だけの字で見分ける。
//  2. ラテン文字：言語ごとのよく使う機能語（冠詞・前置詞など）の出現数（STOP）。
//     英語と同じ綴りの語（to・is・for・a など）は、短い英語の文を迷わせるので、あとから足した言語の表には入れない。
// 判断できないときは "" を返す（呼ぶ側はフィードの言語を使う）。

const STOP: Record<string, string[]> = {
  en: ["the", "and", "of", "to", "is", "in", "that", "for", "with", "it", "this", "on", "are", "was", "be", "you", "from", "have"],
  es: ["el", "la", "de", "que", "y", "los", "las", "en", "un", "una", "por", "con", "para", "es", "del", "se", "lo", "más"],
  "pt-BR": ["o", "a", "de", "que", "e", "os", "as", "em", "um", "uma", "para", "com", "não", "do", "da", "no", "na", "é"],
  fr: ["le", "la", "les", "de", "des", "et", "un", "une", "est", "que", "en", "du", "pour", "dans", "pas", "qui", "sur", "au"],
  de: ["der", "die", "das", "und", "ist", "nicht", "ein", "eine", "zu", "den", "mit", "von", "sich", "auf", "für", "auch", "dem", "es"],
  it: ["il", "la", "di", "che", "e", "un", "una", "per", "non", "del", "della", "con", "sono", "le", "gli", "è", "nel", "anche"],
  id: ["yang", "dan", "di", "ini", "itu", "dengan", "untuk", "dari", "dalam", "tidak", "akan", "pada", "ada", "juga", "ke", "oleh", "bisa", "atau"],
  tr: ["ve", "bir", "bu", "için", "ile", "olarak", "çok", "daha", "gibi", "olan", "ama", "kadar", "sonra", "değil", "ancak", "şu", "ise", "değil"],
  vi: ["và", "của", "là", "có", "không", "được", "các", "những", "cho", "người", "này", "với", "một", "trong", "đã", "để", "khi", "về"],
  fil: ["ang", "ng", "mga", "sa", "ay", "at", "hindi", "ito", "si", "kay", "siya", "nang", "rin", "din", "lamang", "kanyang", "naman", "pero"],
  sw: ["na", "ya", "wa", "kwa", "ni", "za", "katika", "kuwa", "hiyo", "cha", "huo", "pia", "lakini", "hii", "baada", "kama", "zaidi", "wakati"],
  nl: ["de", "het", "een", "en", "van", "niet", "dat", "voor", "met", "zijn", "op", "ook", "aan", "naar", "wordt", "bij", "heeft", "maar"],
  pl: ["w", "na", "z", "się", "nie", "jest", "że", "oraz", "dla", "przez", "od", "po", "które", "jak", "są"],
  sv: ["och", "att", "det", "som", "är", "en", "på", "för", "av", "med", "inte", "har", "till", "ett", "om", "från", "den", "kan"],
  da: ["og", "det", "som", "er", "en", "på", "af", "med", "ikke", "har", "til", "et", "efter", "fra", "den", "blev"],
  nb: ["og", "det", "som", "er", "en", "på", "av", "med", "ikke", "har", "til", "et", "etter", "fra", "den", "ble"],
  cs: ["v", "na", "se", "že", "je", "z", "pro", "které", "jsou", "ale", "podle", "jako", "také", "již", "při"],
  sk: ["v", "na", "sa", "že", "je", "z", "pre", "ktoré", "sú", "ale", "podľa", "ako", "aj", "už", "pri"],
  hr: ["u", "na", "se", "da", "je", "za", "od", "su", "koji", "koje", "nije", "kako", "što", "također", "će", "iz"],
  hu: ["az", "és", "hogy", "nem", "egy", "meg", "volt", "már", "csak", "mint", "ez", "de", "el", "szerint", "után", "még"],
  ro: ["și", "în", "de", "la", "cu", "nu", "că", "pe", "din", "pentru", "este", "un", "mai", "care", "sunt", "fost"],
  fi: ["ja", "ei", "se", "että", "ovat", "myös", "mutta", "oli", "kun", "hän", "tai", "kuin", "joka", "sen", "mukaan", "jo"],
  ca: ["el", "la", "de", "que", "els", "les", "en", "un", "una", "per", "amb", "és", "del", "al", "més", "aquest"],
  sq: ["dhe", "në", "të", "një", "për", "nga", "që", "është", "se", "më", "ka", "nuk", "janë", "si", "por"],
  af: ["die", "en", "van", "het", "nie", "dat", "vir", "met", "om", "te", "sy", "wat", "ook", "aan", "hulle", "word"],
  uz: ["va", "bu", "bilan", "uchun", "ham", "bir", "deb", "esa", "lekin", "edi", "bo", "kerak", "yil", "ning", "shu", "qilish", "keyin", "haqida"],
};
const STOP_SETS = Object.entries(STOP).map(([lang, words]) => [lang, new Set(words)] as const);

// 簡体字だけ・繁体字だけで使う、よく出る字
const SIMPLIFIED = "这们来时说国个对会学经发动过进还样问题现实应关点书车东门见长头间听开么为与产无业从将务难";
const TRADITIONAL = "這們來時說國個對會學經發動過進還樣問題現實應關點書車東門見長頭間聽開麼為與產無業從將務難";

// その言語だけ（か、ほぼその言語だけ）が使う文字
const SCRIPTS: [lang: string, re: RegExp][] = [
  ["el", /[\u0370-\u03ff\u1f00-\u1fff]/g],
  ["he", /[\u0590-\u05ff]/g],
  ["hy", /[\u0530-\u058f]/g],
  ["ka", /[\u10a0-\u10ff]/g],
  ["pa", /[\u0a00-\u0a7f]/g],
  ["gu", /[\u0a80-\u0aff]/g],
  ["or", /[\u0b00-\u0b7f]/g],
  ["kn", /[\u0c80-\u0cff]/g],
  ["ml", /[\u0d00-\u0d7f]/g],
  ["si", /[\u0d80-\u0dff]/g],
  ["lo", /[\u0e80-\u0eff]/g],
  ["my", /[\u1000-\u109f]/g],
  ["km", /[\u1780-\u17ff]/g],
  ["am", /[\u1200-\u137f]/g],
  ["sat", /[\u1c50-\u1c7f]/g],
  ["zgh", /[\u2d30-\u2d7f]/g],
  ["ii", /[\ua000-\ua48f]/g],
];

/** キリル文字の言語：その言語だけの字があればその言語、なければロシア語 */
function cyrillicLanguage(text: string): string {
  const t = text.toLowerCase();
  if (/[ќѓѕ]/.test(t)) return "mk";
  if (/[ђјљњћџ]/.test(t)) return "sr";
  if (/ў/.test(t) && /[іы]/.test(t)) return "be";
  if (/[їєґ]/.test(t)) return "uk";
  if (/[ҷӣӯҳ]/.test(t)) return "tg";
  if (/[әұһ]/.test(t) || (/[қғ]/.test(t) && /і/.test(t))) return "kk";
  if (/[өү]/.test(t)) return /ң/.test(t) || count(t, /(^|[^а-яөүң])(жана|менен|үчүн|бул|деп)(?![а-яөүң])/g) ? "ky" : "mn";
  if (count(t, /(ийн|ийг|ээ|аа|лээ|жээ)(?![а-яё])/g) >= 2) return "mn";
  if (/і/.test(t) && !/[ыэ]/.test(t)) return "uk";
  if (!/[ыэё]/.test(t) && count(t, /(^|[^а-я])(се|да|са|че|ще|от|е|което|които|която)(?![а-я])/g) >= 2) return "bg";
  return "ru";
}

/** アラビア文字の言語のうち、その言語だけの字で見分けられるもの（"" ならアラビア語・ペルシア語・ウルドゥー語のどれか） */
function arabicLanguage(text: string): string {
  if (count(text, /[ڀٿڄڦڳڻٻڊ]/g) >= 2) return "sd";
  if (count(text, /[ښځډړټۍ]/g) >= 2) return "ps";
  if (count(text, /[ۈۋ]/g) >= 1 && count(text, /[ېەڭ]/g) >= 1) return "ug";
  if (count(text, /[ێڵڕ]/g) >= 2) return "ckb";
  return "";
}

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
  const cyrillic = count(text, /[Ѐ-ӿ]/g);
  const thai = count(text, /[฀-๿]/g);
  const bengali = count(text, /[ঀ-৿]/g);
  const tamil = count(text, /[஀-௿]/g);
  const telugu = count(text, /[ఀ-౿]/g);
  const latin = count(text, /[A-Za-zÀ-ɏəḀ-ỿ]/g);
  const scripts = SCRIPTS.map(([lang, re]) => [lang, count(text, re)] as const);
  const total = scripts.reduce((sum, [, n]) => sum + n, 0) + kana + hangul + han + arabic + deva + cyrillic + thai + bengali + tamil + telugu + latin;
  if (total < 8) return "";

  if (kana >= 3 && kana + han > total * 0.2) return "ja";
  if (hangul > total * 0.2) return "ko";
  for (const [lang, n] of scripts) if (n > total * 0.3) return lang === "am" && text.includes("ኣ") ? "ti" : lang;
  if (arabic > total * 0.3) {
    const other = arabicLanguage(text);
    if (other) return other;
    if (count(text, /[ٹڈڑںے]/g) >= 2) return "ur";
    return count(text, /[پچژگیک]/g) > arabic * 0.04 ? "fa" : "ar";
  }
  if (deva > total * 0.3) {
    const marathi = count(text, /(^|\s)(आहे|आणि|आहेत|होते|त्या|मध्ये|नाही|केले)(?=\s|$|[,.।])/g);
    const hindi = count(text, /(^|\s)(है|और|हैं|था|में|नहीं|किया|के)(?=\s|$|[,.।])/g);
    const nepali = count(text, /(^|\s)(छ|छन्|पनि|भएको|गरेको|हुने|रहेको|गर्ने)(?=\s|$|[,.।])/g);
    if (nepali > hindi && nepali > marathi) return "ne";
    return marathi > hindi ? "mr" : "hi";
  }
  if (cyrillic > total * 0.3) return cyrillicLanguage(text);
  if (thai > total * 0.3) return "th";
  if (bengali > total * 0.3) return /[ৰৱ]/.test(text) ? "as" : "bn";
  if (tamil > total * 0.3) return "ta";
  if (telugu > total * 0.3) return "te";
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

  // ə をよく使うのはアゼルバイジャン語
  if (count(text, /[əƏ]/g) > latin * 0.03) return "az";

  const words = text.toLowerCase().match(/[a-zà-ɏḁ-ỿ]+/g) ?? [];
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
