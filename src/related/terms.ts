// 文章から語と概念を取り出す。Intl.Segmenter（Electron 標準）で13言語を単語に分ける。

import { TERM_INDEX, normalizeTerm } from "../catalog/vocab";

const STOP = new Set(
  [
    // en
    "the", "and", "for", "that", "with", "this", "from", "are", "was", "were", "have", "has", "had", "you", "your", "but", "not", "can",
    "will", "its", "it's", "they", "their", "them", "what", "when", "which", "who", "how", "why", "all", "any", "about", "more", "most",
    "into", "than", "then", "there", "these", "those", "also", "just", "like", "one", "two", "new", "our", "out", "over", "some", "such",
    "been", "would", "could", "should", "may", "might", "very", "only", "other", "his", "her", "she", "him", "per", "via", "get", "use",
    "used", "using", "make", "made", "many", "much", "each", "where", "while", "does", "did", "doing", "here", "now", "year", "years",
    "day", "days", "week", "weeks", "month", "today", "yesterday", "tomorrow", "time", "times", "first", "last", "next", "part", "parts",
    "introduction", "intro", "adding", "added", "sign", "post", "posts", "posted", "read", "reading", "says", "said", "see", "look",
    "know", "want", "need", "way", "ways", "thing", "things", "people", "good", "great", "best", "better", "big", "small", "large",
    "high", "low", "long", "short", "old", "still", "even", "back", "well", "really", "every", "after", "before", "because", "being",
    "between", "both", "down", "during", "few", "here's", "it’s", "let", "lets", "lot", "lots", "own", "same", "since", "take", "through",
    "under", "until", "up", "around", "against", "again", "always", "never", "something", "anything", "nothing", "someone", "work",
    "works", "working", "update", "updates", "release", "released", "version", "available", "announced", "launch", "launches",
    // ja（分割で出やすい語）
    "こと", "もの", "ため", "よう", "これ", "それ", "あれ", "この", "その", "あの", "ここ", "そこ", "どこ", "さん", "など", "まで", "から",
    "けど", "ので", "して", "した", "する", "され", "される", "なる", "なっ", "ある", "あり", "いる", "いう", "という", "ない", "でき", "できる",
    "です", "ます", "でし", "まし", "ませ", "について", "として", "による", "において", "場合", "今回", "以下", "以上", "ただし", "しかし",
    // es/pt/fr/de/it/id（ごく一部）
    "los", "las", "una", "por", "para", "con", "del", "que", "como", "más", "não", "uma", "com", "dos", "das", "pelo", "les", "des",
    "une", "pour", "dans", "est", "sur", "pas", "qui", "der", "die", "das", "und", "ist", "nicht", "mit", "ein", "eine", "auf", "für",
    "von", "den", "dem", "zu", "che", "per", "non", "della", "delle", "gli", "dan", "yang", "untuk", "dengan", "ini", "itu", "dari",
  ].map((w) => normalizeTerm(w)),
);

const segmenters = new Map<string, Intl.Segmenter>();
function segmenter(lang: string): Intl.Segmenter {
  let s = segmenters.get(lang);
  if (!s) {
    s = new Intl.Segmenter(lang || "und", { granularity: "word" });
    segmenters.set(lang, s);
  }
  return s;
}

const CJK = /[぀-ヿ㐀-鿿가-힯]/;

/** 語の一覧（正規化済み、重複あり＝出現回数に使う） */
export function tokenize(text: string, lang = "und"): string[] {
  const out: string[] = [];
  for (const seg of segmenter(lang).segment(text)) {
    if (!seg.isWordLike) continue;
    const w = normalizeTerm(seg.segment);
    if (!w || STOP.has(w)) continue;
    if (/^[\d.,]+$/.test(w)) continue;
    // ひらがなだけの語は機能語が多いので除く
    if (/^[぀-ゟ]+$/.test(w)) continue;
    if (CJK.test(w) ? w.length < 2 : w.length < 3) continue;
    out.push(w);
  }
  return out;
}

/**
 * 本文から概念を拾うときに使わない、意味の広すぎる表記。利用者のタグの解決には使う。
 * 例：英語の reading や memory は「読書」「記憶」以外の意味でもよく出てくる。
 */
const AMBIGUOUS = new Set(
  ["reading", "books", "learning", "memory", "study", "life", "home", "local", "news", "world", "international", "research", "money",
    "budget", "diet", "stress", "brain", "trip", "food", "art", "design", "energy", "space", "cloud", "game", "games", "sport", "drama",
    "camera", "drawing", "craft", "habits", "tax", "law", "legal", "font", "devices", "web", "internet", "mobile", "music", "film",
    "本", "研究", "生活", "地方"].map((w) => normalizeTerm(w)),
);

/** 文章に現れる語彙の概念（どの言語の表記でも）。 */
export function conceptsIn(text: string, tokens: string[]): Set<string> {
  const found = new Set<string>();
  const tokenSet = new Set(tokens);
  const flat = normalizeTerm(text);
  for (const [term, id] of TERM_INDEX) {
    if (term.length < 2 || AMBIGUOUS.has(term)) continue;
    // 空白で区切られる言語は語として一致、CJK は部分一致（3文字以上の表記、または2文字の表記が語として一致）
    if (tokenSet.has(term)) found.add(id);
    else if (CJK.test(term) && term.length >= 3 && flat.includes(term)) found.add(id);
  }
  return found;
}

/** tf-idf で上位の語を選ぶ。df は全文書での出現文書数、n は文書数。 */
export function topTerms(tokens: string[], df: Map<string, number>, n: number, k = 15): string[] {
  const tf = new Map<string, number>();
  for (const t of tokens) tf.set(t, (tf.get(t) ?? 0) + 1);
  const scored: [string, number][] = [];
  for (const [t, c] of tf) {
    const d = df.get(t) ?? 0;
    // 1つの文書にしか出ない語はつながりを作らない。半分以上の文書に出る語は区別に役立たない
    if (d < 2 || d > Math.max(2, n * 0.5)) continue;
    scored.push([t, (1 + Math.log(c)) * Math.log(n / d)]);
  }
  scored.sort((a, b) => b[1] - a[1]);
  return scored.slice(0, k).map(([t]) => t);
}
