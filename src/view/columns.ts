// 利用者が足す列。分野（21）だけでなく、下位の話題（法律・テニス・語学学習など）や、自由な言葉、動画を列にできる。
// 列の鍵：概念の id（"law"）、"video"、"word:言葉"、または "note:ノートのパス"。
// ノートの列は、ノートのタグの意味（語彙の概念。言語によらない）に当てはまる記事を集める（related/tag-meaning.ts）。
// 記事は、足した列のうち最初に当てはまるものに入る（同じ記事を二つの列に出さない）。当てはまらなければ、もとの分野の列に入る。
// ただしノートの列は分類ではなく見方なので、この振り分けとは別に、当てはまる記事をすべて入れる（ジャンルの列にも残る）。

import type { ArticleMeta, Subscription } from "../types";
import { CONCEPTS, TERM_INDEX, VAGUE_TERMS, isNarrow, normalizeTerm, conceptLabel } from "../catalog/vocab";
import { isUnder } from "../catalog/catalog";

export const VIDEO_COLUMN = "video";
export const WORD_PREFIX = "word:";
export const NOTE_PREFIX = "note:";
/** Vault のタグの列："tag:タグ名"（# なし） */
export const TAG_PREFIX = "tag:";

/** ノートのパスから見出し（ファイル名、.md なし） */
export function noteName(path: string): string {
  return (path.split("/").pop() ?? path).replace(/\.md$/i, "");
}

/** 入力された言葉を列の鍵にする。語彙の表記と一致すれば概念、そうでなければその言葉を含む記事の列 */
export function columnKeyFor(input: string): string {
  const text = input.trim();
  if (!text) return "";
  return TERM_INDEX.get(normalizeTerm(text)) ?? WORD_PREFIX + text;
}

/** 列の見出し */
export function columnLabel(key: string, lang: string, videoLabel: string): string {
  if (key === VIDEO_COLUMN) return videoLabel;
  if (key.startsWith(WORD_PREFIX)) return key.slice(WORD_PREFIX.length);
  if (key.startsWith(NOTE_PREFIX)) return noteName(key.slice(NOTE_PREFIX.length));
  if (key.startsWith(TAG_PREFIX)) return key.slice(TAG_PREFIX.length);
  return conceptLabel(key, lang);
}

/** フィードが属する列（フォルダ）の見出し。分からない鍵は、利用者が付けた名前としてそのまま出す */
export function groupLabel(key: string, lang: string, text: { other: string; video: string }): string {
  if (!key) return text.other;
  return key === VIDEO_COLUMN || key.startsWith(WORD_PREFIX) || CONCEPTS.has(key) ? columnLabel(key, lang, text.video) : key;
}

/** フィードを移せる列か。ノートの列・タグの列は記事の見方なので、フィードは属さない */
export function canHoldFeeds(key: string): boolean {
  return !key.startsWith(NOTE_PREFIX) && !key.startsWith(TAG_PREFIX);
}

type Placed = Pick<Subscription, "group" | "movedFrom" | "also">;

/** フィードが入っている列（もとの列が先頭） */
export function columnsOf(sub: Placed): string[] {
  return [sub.group, ...(sub.also ?? []).filter((k) => k !== sub.group)];
}

function setAlso(sub: Placed, keys: string[]): void {
  const also = [...new Set(keys)].filter((k) => k !== sub.group);
  if (also.length) sub.also = also;
  else delete sub.also;
}

/** フィードを列 from から列 key へ移す。すでに入っている列や、フィードが属せない列なら何もせず false */
export function moveFeedTo(sub: Placed, from: string, key: string): boolean {
  const now = columnsOf(sub);
  if (!now.includes(from) || now.includes(key) || !canHoldFeeds(key)) return false;
  if (from === sub.group) {
    sub.movedFrom ??= sub.group;
    sub.group = key;
  } else setAlso(sub, (sub.also ?? []).map((k) => (k === from ? key : k)));
  return true;
}

/** フィードを列 key にも入れる（もとの列にも残る） */
export function copyFeedTo(sub: Placed, key: string): boolean {
  if (columnsOf(sub).includes(key) || !canHoldFeeds(key)) return false;
  setAlso(sub, [...(sub.also ?? []), key]);
  return true;
}

/** フィードを列 key からだけ外す。ほかの列に入っていなければ何もせず false（購読の解除は別の操作） */
export function removeFeedFrom(sub: Placed, key: string): boolean {
  const rest = columnsOf(sub).filter((k) => k !== key);
  if (!rest.length || !columnsOf(sub).includes(key)) return false;
  if (key === sub.group) {
    // 残った列は利用者が選んだものなので、話題の列に記事を取らせない
    sub.movedFrom ??= sub.group;
    sub.group = rest.shift() ?? "";
  }
  setAlso(sub, rest);
  return true;
}

/** 足した列 key を外すとき、利用者がそこへ移したフィードを元の列に戻し、貼り付けた分を除く */
export function returnFeedsFrom(subs: Placed[], key: string): void {
  for (const s of subs) {
    if (s.group === key && s.movedFrom !== undefined) {
      s.group = s.movedFrom;
      delete s.movedFrom;
    }
    if (s.also) setAlso(s, s.also.filter((k) => k !== key));
  }
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** 言葉の一覧から、記事の見出しを調べる正規表現を作る。ラテン文字の語は語の境目で（"AI" が "said" に当たらないように）。
 * latinEdge なら、境目を見るのはラテン文字と数字だけにする（「人気VTuberが」のように、かなや漢字に挟まれていても当てる） */
function termsRegex(terms: string[], latinEdge = false): RegExp | null {
  const edge = latinEdge ? "\\p{Script=Latin}\\p{N}" : "\\p{L}\\p{N}";
  const parts = [
    ...new Set(
      terms
        .map((t) => t.normalize("NFKC").toLowerCase().trim())
        .filter((t) => t.length >= 2),
    ),
  ].map((t) =>
    /^[\p{Script=Latin}\d\s.+#'’-]+$/u.test(t)
      ? `(?<![${edge}])${escape(t)}(?![${edge}])`
      : // 漢字2文字の語は長い語の一部によく現れる（「特集中」の「集中」）ので、直前が漢字のときは当てない
        /^\p{Script=Han}{2}$/u.test(t)
        ? `(?<!\\p{Script=Han})${escape(t)}`
        : escape(t),
  );
  return parts.length ? new RegExp(parts.join("|"), "u") : null;
}

/** 下位の話題の、どの言語の表記・別名でも見出しに出てくれば当てはまる */
function conceptRegex(id: string): RegExp | null {
  const c = CONCEPTS.get(id);
  if (!c || !isNarrow(id)) return null; // 最上位の分野は広すぎるので、フィードの分野だけで決める
  return termsRegex([...Object.values(c.labels), ...(c.alt ?? [])].filter((x): x is string => !!x && !VAGUE_TERMS.has(normalizeTerm(x))), id === "vtuber");
}

export interface ColumnSource {
  /** 記事のフィードのタグ（カタログの概念 id） */
  tags: string[];
  kind: "article" | "video";
}

/**
 * 足した列の鍵の並びから、記事をどの列に入れるかを決める関数を作る。どれにも当てはまらなければ null。ノートの列は含めない
 */
export function makeColumnMatcher(keys: string[]): (a: ArticleMeta, src: ColumnSource) => string | null {
  const rules = keys.map((key) => {
    if (key === VIDEO_COLUMN) return { key, test: (_a: ArticleMeta, s: ColumnSource) => s.kind === "video" };
    if (key.startsWith(WORD_PREFIX)) {
      const re = termsRegex([key.slice(WORD_PREFIX.length)]);
      return { key, test: (a: ArticleMeta) => !!re && re.test(textOf(a)) };
    }
    return { key, test: conceptTest(key) };
  });
  return (a, src) => rules.find((r) => r.test(a, src))?.key ?? null;
}

/** 話題（概念）の列に当てはまるか：フィードの分野・話題がその下にあるか、下位の話題の表記が見出しにあるか */
function conceptTest(id: string): (a: ArticleMeta, s: ColumnSource) => boolean {
  const re = conceptRegex(id);
  return (a, s) => s.tags.some((t) => t === id || isUnder(t, id)) || (!!re && re.test(titleOf(a)));
}

export interface NoteSenseLike {
  tag: string;
  concept: string;
  weight: number;
}

export interface NoteMatch {
  /** 点：当てはまった意味ごとの、重み × 情報量の合計（scoreNoteMatches で付ける） */
  score: number;
  /** 当てはまった意味 */
  senses: NoteSenseLike[];
  /** 理由としてカードに出す当てはまり（点がいちばん大きいもの） */
  tag: string;
  concept: string;
}

/** ノートの列・タグの列：タグの意味（概念）のどれかに当てはまる記事 */
export function makeNoteMatcher(senses: NoteSenseLike[]): (a: ArticleMeta, src: ColumnSource) => NoteMatch | null {
  const rules = senses.map((s) => ({ ...s, test: conceptTest(s.concept) }));
  return (a, src) => {
    const hit = rules.filter((r) => r.test(a, src));
    const first = hit[0];
    return first ? { score: 0, senses: hit, tag: first.tag, concept: first.concept } : null;
  };
}

/**
 * 当てはまりに点を付ける：意味ごとに、重み × 情報量（Resnik の IC = −log₂ その話題に当たる記事の割合）。
 * 広い話題（多くの記事に当たる）で当たった記事ほど点が低く、列の下に並ぶ。切り捨てはしない。
 * total は、当てはまりを調べた記事の数
 */
export function scoreNoteMatches(hits: Map<string, NoteMatch>, total: number): void {
  const df = new Map<string, number>();
  for (const m of hits.values()) for (const s of m.senses) df.set(s.concept, (df.get(s.concept) ?? 0) + 1);
  const ic = (c: string) => Math.log2(Math.max(1, total) / Math.max(1, df.get(c) ?? 1));
  for (const m of hits.values()) {
    let best = -1;
    m.score = 0;
    for (const s of m.senses) {
      const v = s.weight * ic(s.concept);
      m.score += v;
      if (v > best) {
        best = v;
        m.tag = s.tag;
        m.concept = s.concept;
      }
    }
  }
}

const titleOf = (a: ArticleMeta) => `${a.title} ${a.titleTr}`.normalize("NFKC").toLowerCase();
const textOf = (a: ArticleMeta) => `${a.title} ${a.titleTr} ${a.summary} ${a.summaryTr}`.normalize("NFKC").toLowerCase();
