// タグの意味：Vault のタグを、語彙の概念（13言語の表記を持つ話題）に当てはめる。ノートの列で使う。
// Obsidian に依存しない。
//
// 1. 名前：タグそのもの、またはタグに含まれる語彙の表記（「労働経済学」→「経済学」）。
// 2. ノートの中身：そのタグのノートに、Vault 全体の3倍以上の割合で出てくる概念（分布仮説）。
//    偶然でないことは Dunning の対数尤度比 G² で確かめる。ノートの少ないタグは、偏りが大きく見えても
//    G² が小さいので、ノートの数に応じて自然に厳しくなる。
//    「#inbox」「#todo」のような整理用のタグは、どの話題のノートにも付くので偏りが出ず、意味なしになる。
// 3. 一緒に使われるタグ：偶然の3倍以上一緒に付くタグの、名前から決まる意味を受け継ぐ。
// 2 と 3 の証拠には、タグが付いたノートのリンク先のノート（本文の概念と、付いているタグ）も、重み 1/2 で加える。

import { CONCEPTS, TERM_INDEX, isSubject, normalizeTerm } from "../catalog/vocab";
import { isUnder } from "../catalog/catalog";
import { AMBIGUOUS } from "./terms";

export interface TagNote {
  id: string;
  tags: string[];
  /** リンク先のノートの id */
  links: string[];
  /** ノートの本文に出てくる概念 */
  concepts: Set<string>;
}

export interface TagSense {
  concept: string;
  /** 0〜1。名前で決まれば 1、ノートの中身なら概念が出てくるノートの割合、一緒のタグなら一緒に付く割合（どちらも重み付き） */
  weight: number;
  source: "name" | "notes" | "cotags";
  /** 偶然の何倍か（名前で決まったものは 0） */
  lift: number;
  /** 対数尤度比 G²（名前で決まったものは 0） */
  g2?: number;
}

/** 偶然の何倍以上なら意味とみなすか */
const MIN_LIFT = 3;
/** 意味とみなすのに要る、タグのノートでの割合 */
const MIN_SHARE = 0.3;
/**
 * 偏りが偶然でないとみなす G² の下限。自由度 1 のカイ二乗分布で p < 0.001 にあたる 10.83。
 * タグ×概念の組を数百通り調べるので、ふつうの 3.84（p < 0.05）では偶然の一致が混ざる
 */
const MIN_G2 = 10.83;
/**
 * 判定に要る、重み付きの最低回数。G² は回数がごく少ないと偏りを大きく見積もる（Vault で2個のノートにしか
 * 出てこない話題が、たまたま2個ともあるタグに付いていた、など）ので、コロケーションの抽出と同じく下限を置く（Evert 2005）
 */
const MIN_COUNT = 3;

/** k·ln(k/e) の合計（k = 0 の項は 0） */
function xlogx(k: number, e: number): number {
  return k > 0 && e > 0 ? k * Math.log(k / e) : 0;
}

/**
 * Dunning の対数尤度比 G²：タグのノート（size 個のうち count 個）と、それ以外のノート
 * （rest 個のうち restCount 個）とで、その概念の出てくる割合が違うか。
 * 小さな数でもカイ二乗検定より正確（Dunning 1993）
 */
export function logLikelihood(count: number, size: number, restCount: number, rest: number): number {
  const a = count, b = Math.max(0, size - count), c = restCount, d = Math.max(0, rest - restCount);
  const total = a + b + c + d;
  if (!total) return 0;
  const row1 = a + b, row2 = c + d, col1 = a + c, col2 = b + d;
  return 2 * (xlogx(a, (row1 * col1) / total) + xlogx(b, (row1 * col2) / total) + xlogx(c, (row2 * col1) / total) + xlogx(d, (row2 * col2) / total));
}
const MAX_SENSES = 3;

/** タグの正規化（先頭の #、大文字小文字、区切り記号を除く。入れ子のタグはそのまま） */
export function tagKey(tag: string): string {
  return normalizeTerm(tag);
}

/** 名前から決まる概念。タグそのものが表記なら、それだけ。そうでなければ、タグに含まれる表記のうち長いもの */
export function nameSenses(tag: string): string[] {
  const whole = TERM_INDEX.get(tagKey(tag));
  if (whole) return [whole];
  const words = tag.normalize("NFKC").toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  const flat = tagKey(tag);
  const hits: string[] = [];
  for (const term of TERM_INDEX.keys()) {
    if (term.length < 2 || AMBIGUOUS.has(term)) continue;
    // ラテン文字などは語として一致、CJK は部分一致
    const cjk = /[぀-ヿ㐀-鿿가-힯]/.test(term);
    if (cjk ? flat.includes(term) : words.includes(term)) hits.push(term);
  }
  // 別の一致に含まれる短い表記は除く（「経済学」に当たれば「経済」は要らない）
  const longest = hits.filter((h) => !hits.some((o) => o !== h && o.includes(h)));
  const out = new Set(longest.map((h) => TERM_INDEX.get(h)!));
  // 漢字の「〜史」は、その歴史（日本史、美術史。経済史は経済と歴史）
  if (/^\p{Script=Han}+史$/u.test(flat) && flat.length >= 2) out.add("history");
  return [...out];
}

/**
 * 上位の分野と、その下位の話題の両方があれば、広すぎる分野を除く。
 * ただし名前から決まった意味は、推定した下位の話題では除かない（名前のほうが、ノートの中身からの推定より確か）
 */
function dropBroader(senses: TagSense[]): TagSense[] {
  return senses.filter((s) => !senses.some((o) => o.concept !== s.concept && isUnder(o.concept, s.concept) && (s.source !== "name" || o.source === "name")));
}

/** リンク先のノートの証拠の重み（タグが付いたノート自身は 1） */
const LINKED_WEIGHT = 0.5;

/**
 * Vault のノートから、タグごとの意味を求める。タグ X の証拠は、X が付いたノート（重み 1）と、
 * そのリンク先のノート（X が付いていないもの、重み 1/2）。それぞれの本文の概念と、付いているタグを数える。
 */
export function tagMeanings(notes: TagNote[]): Map<string, TagSense[]> {
  const n = notes.length;
  const byId = new Map(notes.map((x) => [x.id, x]));
  const conceptDf = new Map<string, number>();
  const tagDf = new Map<string, number>();
  const byTag = new Map<string, { label: string; notes: TagNote[] }>();
  for (const note of notes) {
    for (const c of note.concepts) conceptDf.set(c, (conceptDf.get(c) ?? 0) + 1);
    for (const k of new Set(note.tags.map(tagKey))) {
      if (!k) continue;
      tagDf.set(k, (tagDf.get(k) ?? 0) + 1);
      const e = byTag.get(k) ?? { label: note.tags.find((t) => tagKey(t) === k) ?? k, notes: [] };
      e.notes.push(note);
      byTag.set(k, e);
    }
  }
  const named = new Map([...byTag].map(([k, e]) => [k, nameSenses(e.label)]));
  const out = new Map<string, TagSense[]>();
  for (const [k, e] of byTag) {
    // 証拠にするノートと重み
    const members = new Map<TagNote, number>(e.notes.map((x) => [x, 1]));
    for (const x of e.notes)
      for (const l of x.links) {
        const y = byId.get(l);
        if (y && !members.has(y)) members.set(y, LINKED_WEIGHT);
      }
    let size = 0;
    const conceptW = new Map<string, number>();
    const tagW = new Map<string, number>();
    // 重みを付けない数（それ以外のノートを正しく分けるため）
    const conceptN = new Map<string, number>();
    const tagN = new Map<string, number>();
    for (const [x, w] of members) {
      size += w;
      for (const c of x.concepts) {
        conceptW.set(c, (conceptW.get(c) ?? 0) + w);
        conceptN.set(c, (conceptN.get(c) ?? 0) + 1);
      }
      for (const u of new Set(x.tags.map(tagKey)))
        if (u && u !== k) {
          tagW.set(u, (tagW.get(u) ?? 0) + w);
          tagN.set(u, (tagN.get(u) ?? 0) + 1);
        }
    }
    // タグのノートとリンク先のノート以外：rest 個
    const rest = Math.max(0, n - members.size);
    const senses = new Map<string, TagSense>();
    const add = (s: TagSense) => {
      const prev = senses.get(s.concept);
      if (!prev || prev.weight < s.weight) senses.set(s.concept, s);
    };
    for (const c of named.get(k) ?? []) add({ concept: c, weight: 1, source: "name", lift: 0 });
    /**
     * 重み付きの数 count（重みなしで raw 個、Vault 全体では df 個のノート）が偏っているか。
     * 偏っていれば [割合, 倍率, G²]。倍率と割合で効果の大きさを、G² で偶然でないことを見る
     */
    const biased = (count: number, raw: number, df: number): [number, number, number] | null => {
      const share = count / size;
      const restCount = Math.max(0, df - raw);
      const outside = rest > 0 ? restCount / rest : 0;
      const lift = df > 0 ? share / (df / n) : 0;
      if (count < MIN_COUNT || share < MIN_SHARE || lift < MIN_LIFT || share <= outside) return null;
      const g2 = logLikelihood(count, size, restCount, rest);
      return g2 >= MIN_G2 ? [share, lift, g2] : null;
    };
    // 本文の概念。分野全体（政治・社会など）は、フィードの分野が合うだけで大量の記事に当たるので使わない。
    // 主題でない概念（国際・地域という報道の範囲）も使わない
    for (const [c, count] of conceptW) {
      if (!CONCEPTS.get(c)?.broader || !isSubject(c)) continue;
      const b = biased(count, conceptN.get(c) ?? 0, conceptDf.get(c) ?? 0);
      if (b) add({ concept: c, weight: b[0], source: "notes", lift: b[1], g2: b[2] });
    }
    // 一緒に付いているタグ（リンク先のノートのタグも）の、名前から決まる意味
    for (const [u, count] of tagW) {
      const b = biased(count, tagN.get(u) ?? 0, tagDf.get(u) ?? 0);
      if (!b) continue;
      for (const c of named.get(u) ?? []) if (CONCEPTS.get(c)?.broader && isSubject(c)) add({ concept: c, weight: b[0], source: "cotags", lift: b[1], g2: b[2] });
    }
    const list = dropBroader([...senses.values()]).sort((a, b) => b.weight - a.weight).slice(0, MAX_SENSES);
    if (list.length) out.set(k, list);
  }
  return out;
}
