// 利用者が足す列。分野（18）だけでなく、下位の話題（法律・テニス・語学学習など）や、自由な言葉、動画を列にできる。
// 列の鍵：概念の id（"law"）、"video"、または "word:言葉"。
// 記事は、足した列のうち最初に当てはまるものに入る（同じ記事を二つの列に出さない）。当てはまらなければ、もとの分野の列に入る。

import type { ArticleMeta } from "../types";
import { CONCEPTS, TERM_INDEX, normalizeTerm, conceptLabel } from "../catalog/vocab";
import { isUnder } from "../catalog/catalog";

export const VIDEO_COLUMN = "video";
export const WORD_PREFIX = "word:";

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
  return conceptLabel(key, lang);
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** 言葉の一覧から、記事の見出しを調べる正規表現を作る。ラテン文字の語は語の境目で（"AI" が "said" に当たらないように） */
function termsRegex(terms: string[]): RegExp | null {
  const parts = [
    ...new Set(
      terms
        .map((t) => t.normalize("NFKC").toLowerCase().trim())
        .filter((t) => t.length >= 2),
    ),
  ].map((t) => (/^[\p{Script=Latin}\d\s.+#'’-]+$/u.test(t) ? `(?<![\\p{L}\\p{N}])${escape(t)}(?![\\p{L}\\p{N}])` : escape(t)));
  return parts.length ? new RegExp(parts.join("|"), "u") : null;
}

/** 下位の話題の、どの言語の表記・別名でも見出しに出てくれば当てはまる */
function conceptRegex(id: string): RegExp | null {
  const c = CONCEPTS.get(id);
  if (!c?.broader) return null; // 最上位の分野は広すぎるので、フィードの分野だけで決める
  return termsRegex([...Object.values(c.labels), ...(c.alt ?? [])].filter((x): x is string => !!x));
}

export interface ColumnSource {
  /** 記事のフィードのタグ（カタログの概念 id） */
  tags: string[];
  kind: "article" | "video";
}

/** 足した列の鍵の並びから、記事をどの列に入れるかを決める関数を作る。どれにも当てはまらなければ null */
export function makeColumnMatcher(keys: string[]): (a: ArticleMeta, src: ColumnSource) => string | null {
  const rules = keys.map((key) => {
    if (key === VIDEO_COLUMN) return { key, test: (_a: ArticleMeta, s: ColumnSource) => s.kind === "video" };
    if (key.startsWith(WORD_PREFIX)) {
      const re = termsRegex([key.slice(WORD_PREFIX.length)]);
      return { key, test: (a: ArticleMeta) => !!re && re.test(textOf(a)) };
    }
    const re = conceptRegex(key);
    return {
      key,
      test: (a: ArticleMeta, s: ColumnSource) => s.tags.some((t) => t === key || isUnder(t, key)) || (!!re && re.test(titleOf(a))),
    };
  });
  return (a, src) => rules.find((r) => r.test(a, src))?.key ?? null;
}

const titleOf = (a: ArticleMeta) => `${a.title} ${a.titleTr}`.normalize("NFKC").toLowerCase();
const textOf = (a: ArticleMeta) => `${a.title} ${a.titleTr} ${a.summary} ${a.summaryTr}`.normalize("NFKC").toLowerCase();
