// 文章から語と概念を取り出す。Intl.Segmenter（Electron 標準）で13言語を単語に分ける。

import { TERM_INDEX, VAGUE_TERMS, normalizeTerm } from "../catalog/vocab";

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
const KATAKANA = /^[゠-ヿｦ-ﾟ]+$/u;

/**
 * 語のように見える区切りを順に返す。続けて並んだカタカナの区切りは1語につなぐ。
 * Intl.Segmenter は辞書にないカタカナ語を途中で切る（「プラグイン」→「プラグ」「イン」）ので、
 * そのままだと「イン」のような切れ端が別の語（「カーネイジ」の一部など）と一致してしまう。
 */
function* joinKatakana(segments: Iterable<Intl.SegmentData>): Generator<string> {
  let run = "";
  let end = -1;
  for (const seg of segments) {
    const kata = seg.isWordLike && KATAKANA.test(seg.segment);
    if (kata && run && seg.index === end) {
      run += seg.segment;
      end = seg.index + seg.segment.length;
      continue;
    }
    if (run) yield run;
    run = "";
    if (kata) {
      run = seg.segment;
      end = seg.index + seg.segment.length;
    } else if (seg.isWordLike) yield seg.segment;
  }
  if (run) yield run;
}

/** 語の一覧（正規化済み、重複あり＝出現回数に使う） */
export function tokenize(text: string, lang = "und"): string[] {
  const out: string[] = [];
  for (const segment of joinKatakana(segmenter(lang).segment(text))) {
    const w = normalizeTerm(segment);
    if (isTerm(w) && (CJK.test(w) ? w.length >= 2 : w.length >= 3)) out.push(w);
  }
  return out;
}

/** 話題の手がかりになりうる語か（長さは見ない）。機能語、数だけのもの、ひらがなだけの語（機能語が多い）は除く */
function isTerm(w: string): boolean {
  return !!w && !STOP.has(w) && !/^[\d.,]+$/.test(w) && !/^[぀-ゟ]+$/.test(w);
}

export interface Word {
  key: string;
  /** 文章に出てきたままの形（理由の表示に使う） */
  surface: string;
}

/**
 * 語を、文章に出てきたままの形とともに返す。
 * tokenize と違い、「AI」「EU」のような大文字2字の略語も拾い、英語の複数形は単数形にそろえる。
 */
export function wordsOf(text: string, lang = "und"): Word[] {
  const out: Word[] = [];
  for (const surface of joinKatakana(segmenter(lang).segment(text))) {
    const w = normalizeTerm(surface);
    const long = CJK.test(w) ? w.length >= 2 : w.length >= 3 || /^[A-Z][A-Z0-9]$/.test(surface);
    if (long && isTerm(w)) out.push({ key: lang.startsWith("en") ? singular(w) : w, surface });
  }
  return out;
}

/** 英語の複数形を単数形にする（Harman の S-stemmer：語尾の s だけを扱い、別の語と混ざりにくい） */
function singular(w: string): string {
  if (w.length < 4 || !/^[a-z]+$/.test(w)) return w;
  if (/[^ea]ies$/.test(w)) return `${w.slice(0, -3)}y`;
  if (/[^aeo]es$/.test(w)) return w.slice(0, -1);
  if (/[^us]s$/.test(w)) return w.slice(0, -1);
  return w;
}

/**
 * 本文から概念を拾うときに使わない、意味の広すぎる表記。利用者のタグの解決には使う。
 * 例：英語の reading や memory は「読書」「記憶」以外の意味でもよく出てくる。
 */
export const AMBIGUOUS = new Set(
  ["reading", "books", "learning", "memory", "study", "life", "home", "local", "news", "world", "international", "research", "money",
    "budget", "diet", "stress", "brain", "trip", "food", "art", "design", "energy", "space", "cloud", "game", "games", "sport", "drama",
    "camera", "drawing", "craft", "habits", "tax", "law", "legal", "font", "devices", "web", "internet", "mobile", "music", "film",
    "本", "研究", "生活", "地域", "地方", "ローカル", "ニュース", "時事", "動物", "pets", "nature", "top stories", "museum", "museums", "exhibition", "orchestra", "guitar", "piano", "ギター", "ピアノ", ...VAGUE_TERMS].map((w) => normalizeTerm(w)),
);

/** 文章に現れる語彙の概念（どの言語の表記でも）。 */
export function conceptsIn(text: string, tokens: string[]): Set<string> {
  return new Set(conceptCounts(text, tokens).keys());
}

/**
 * 文章に現れる語彙の概念と、その表記が出てくる回数（どの言語の表記でも、合計）。
 * 空白で区切られる言語は語として一致、CJK は部分一致（3文字以上の表記、または2文字の表記が語として一致）
 */
export function conceptCounts(text: string, tokens: string[]): Map<string, number> {
  const found = new Map<string, number>();
  const tf = new Map<string, number>();
  for (const t of tokens) tf.set(t, (tf.get(t) ?? 0) + 1);
  const flat = normalizeTerm(text);
  for (const [term, id] of TERM_INDEX) {
    if (term.length < 2 || AMBIGUOUS.has(term)) continue;
    let n = tf.get(term) ?? 0;
    if (!n && CJK.test(term) && term.length >= 3) n = flat.split(term).length - 1;
    if (n) found.set(id, (found.get(id) ?? 0) + n);
  }
  return found;
}

/**
 * そのノートの話題といえる概念：2回以上出てくるもの（ルーンの有意語の考え方）。
 * 一度だけの言及は「その会社の歴史」のように、たまたま触れただけのことが多い。
 * 題名は文章の先頭に2回入れてあるので、題名にある概念はここに入る。
 */
export function salientConcepts(counts: Map<string, number>): Set<string> {
  return new Set([...counts].filter(([, n]) => n >= 2).map(([id]) => id));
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
