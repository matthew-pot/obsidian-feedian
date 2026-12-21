// 関連度の計算（設計ドキュメント「関連度の計算」）。
// 記事・ノート・語・概念・タグをノードにしたネットワークで、開いた記事から
// パーソナライズド PageRank を回す。語・概念・タグへ進む重みは 1/次数（資源配分指数の考え方）。
// 「意外なつながり」は、ノートのリンクからラベル伝播法で求めたまとまりのうち、上位と別のものから選ぶ。
// Obsidian に依存しない。

import { Graph, labelPropagation, personalizedPageRank } from "../graph/graph";
import { normalizeTerm } from "../catalog/vocab";
import { conceptCounts, salientConcepts, tokenize, topTerms } from "./terms";

export interface DocInput {
  id: string;
  kind: "article" | "note";
  title: string;
  /** 本文（先頭の一部で足りる） */
  text: string;
  lang?: string;
  /** ノートのタグ（# なし） */
  tags?: string[];
  /** リンク先の文書 id */
  links?: string[];
  /** 変化の検出用（mtime など） */
  version?: number;
}

export type Why =
  | { kind: "shared"; items: WhyItem[] }
  | { kind: "path"; items: WhyItem[] }
  | { kind: "mention" };

export interface WhyItem {
  type: "term" | "concept" | "tag" | "doc";
  /** 語・概念 id・タグ・文書 id */
  value: string;
}

export interface RelatedHit {
  id: string;
  kind: "article" | "note";
  score: number;
  why: Why;
}

export interface RelatedResult {
  notes: RelatedHit[];
  articles: RelatedHit[];
  bridge: RelatedHit | null;
}

interface DocState {
  input: DocInput;
  tokens: string[];
  concepts: Set<string>;
  /** 話題といえる概念（2回以上出てくるもの。題名にあるものを含む） */
  salient: Set<string>;
  titleKey: string;
  key: string;
}

const TEXT_LIMIT = 6000;
/** 関心の拡散で、1歩ごとに出発点へ戻る確率 */
const PPR_ALPHA = 0.25;

export class RelatedEngine {
  private docs = new Map<string, DocState>();
  private graph: Graph | null = null;
  private community: Map<string, string> | null = null;
  /** 出発点を偏らせない場合に各記事へ届く量（ネットワークを作り直したら計算し直す） */
  private base: Map<string, number> | null = null;
  /** ネットワークが変わるたびに増える（タグの意味の計算結果を使い回してよいかの判断に使う） */
  revision = 0;

  get size(): number {
    return this.docs.size;
  }

  has(id: string, version?: number): boolean {
    const d = this.docs.get(id);
    return !!d && (version === undefined || d.input.version === version);
  }

  upsert(doc: DocInput): void {
    const key = `${doc.version ?? ""}|${doc.title}|${(doc.links ?? []).join("\n")}|${(doc.tags ?? []).join(",")}`;
    const prev = this.docs.get(doc.id);
    if (prev && doc.version !== undefined && prev.key === key) return;
    // 既読の印などでノートが書き換わっただけなら、ネットワークはそのまま使える
    if (prev && doc.version !== undefined && sameContent(prev.input, doc)) {
      prev.input = doc;
      prev.key = key;
      return;
    }
    const text = `${doc.title}\n${doc.title}\n${doc.text.slice(0, TEXT_LIMIT)}`;
    const tokens = tokenize(text, doc.lang);
    const counts = conceptCounts(text, tokens);
    this.docs.set(doc.id, {
      input: doc,
      tokens,
      concepts: new Set(counts.keys()),
      salient: salientConcepts(counts),
      titleKey: normalizeTerm(doc.title),
      key,
    });
    this.graph = null;
    this.revision++;
  }

  remove(id: string): void {
    if (this.docs.delete(id)) {
      this.graph = null;
      this.revision++;
    }
  }

  rename(oldId: string, newId: string): void {
    const d = this.docs.get(oldId);
    if (!d) return;
    this.docs.delete(oldId);
    d.input = { ...d.input, id: newId };
    this.docs.set(newId, d);
    this.graph = null;
    this.revision++;
  }

  private build(): Graph {
    if (this.graph) return this.graph;
    const g = new Graph();
    const n = this.docs.size;
    const df = new Map<string, number>();
    for (const d of this.docs.values()) for (const t of new Set(d.tokens)) df.set(t, (df.get(t) ?? 0) + 1);
    for (const [id, d] of this.docs) {
      const node = `d:${id}`;
      g.addNode(node);
      for (const t of topTerms(d.tokens, df, n)) g.addEdge(node, `t:${t}`, 1);
      for (const c of d.concepts) g.addEdge(node, `k:${c}`, 1);
      for (const tag of d.input.tags ?? []) g.addEdge(node, `g:${normalizeTerm(tag)}`, 1);
      for (const l of d.input.links ?? []) if (this.docs.has(l)) g.addEdge(node, `d:${l}`, 1);
    }
    // 1つの文書にしかつながらない語・概念・タグは経路を作らないので除く
    for (const [u, nb] of [...g.adj]) if (!u.startsWith("d:") && nb.size < 2) g.removeNode(u);
    this.graph = g;
    this.base = null;
    // ノートのリンクだけでまとまりを求める
    const noteNodes = [...this.docs.values()].filter((d) => d.input.kind === "note").map((d) => `d:${d.input.id}`);
    const linkOnly = new Graph();
    for (const u of noteNodes) {
      linkOnly.addNode(u);
      for (const v of g.neighbors(u).keys()) if (v.startsWith("d:") && this.docs.get(v.slice(2))?.input.kind === "note") linkOnly.addEdge(u, v);
    }
    this.community = labelPropagation(linkOnly, noteNodes);
    return g;
  }

  /** ネットワークのノード名。語・概念・タグのうち、ネットワークにあるもの */
  termNodes(term: string, concept: string | null): string[] {
    const g = this.build();
    const n = normalizeTerm(term);
    const out: string[] = [];
    if (concept && g.adj.has(`k:${concept}`)) out.push(`k:${concept}`);
    if (n && g.adj.has(`g:${n}`)) out.push(`g:${n}`);
    if (n && g.adj.has(`t:${n}`)) out.push(`t:${n}`);
    return out;
  }

  /** 文書の特徴（つながっている語・概念・タグ）。並べ替えで似た記事が続かないようにするのに使う */
  features(id: string): Set<string> {
    const g = this.build();
    const out = new Set<string>();
    for (const v of g.neighbors(`d:${id}`).keys()) if (!v.startsWith("d:")) out.add(v);
    return out;
  }

  /** Vault のノート（記事を除く）の、タグ・話題といえる概念・リンク先。タグの意味を求めるのに使う */
  notes(): { id: string; tags: string[]; concepts: Set<string>; links: string[] }[] {
    return [...this.docs.values()]
      .filter((d) => d.input.kind === "note")
      .map((d) => ({ id: d.input.id, tags: d.input.tags ?? [], concepts: d.salient, links: d.input.links ?? [] }));
  }

  /** 文書がネットワークにあるか */
  hasDoc(id: string): boolean {
    return this.docs.has(id);
  }

  /** 文書の特徴のうち、つながりの少ない（その文書をよく表す）ものから k 個 */
  specificFeatures(id: string, k: number): string[] {
    const g = this.build();
    return [...this.features(id)].sort((a, b) => g.degree(a) - g.degree(b)).slice(0, k);
  }

  /** ノード名のうち、今のネットワークにあるもの */
  existing(nodes: string[]): string[] {
    const g = this.build();
    return nodes.filter((n) => g.adj.has(n));
  }

  /**
   * すべての文書を同じ重みの出発点にした場合に、その記事へ届く量。
   * つながりの多い記事ほど大きい。関心からの値をこれで割ると、つながりの多さによる分を除ける。
   */
  baseline(id: string): number {
    if (!this.base) {
      const seeds = new Map<string, number>();
      for (const d of this.docs.keys()) seeds.set(`d:${d}`, 1);
      // 出発点に置いたままの分（全体の α を文書の数で割った量）は流れてきた量ではないので除く
      const stay = PPR_ALPHA / Math.max(1, this.docs.size);
      this.base = new Map([...this.spread(seeds)].map(([k, v]) => [k, Math.max(0, v - stay)]));
    }
    return this.base.get(id) ?? 0;
  }

  /**
   * 複数の出発点（ノード名と重み）からのランダムウォークで、各記事に届く確率を求める。
   * 関心の「活性化の拡散」にあたる。ありふれた語ほど通りにくい（1/次数）。
   */
  spread(seeds: Map<string, number>): Map<string, number> {
    const g = this.build();
    const usable = new Map([...seeds].filter(([k, w]) => w > 0 && g.adj.has(k)));
    if (!usable.size) return new Map();
    const stepWeight = (v: string) => (v.startsWith("d:") ? 1 : 1 / Math.max(1, g.degree(v)));
    const pr = personalizedPageRank(g, usable, { alpha: PPR_ALPHA, iterations: 30, stepWeight });
    const out = new Map<string, number>();
    for (const [u, s] of pr) {
      if (!u.startsWith("d:")) continue;
      const id = u.slice(2);
      if (this.docs.get(id)?.input.kind === "article") out.set(id, s);
    }
    return out;
  }

  query(sourceId: string, limits = { notes: 3, articles: 3 }): RelatedResult {
    const empty: RelatedResult = { notes: [], articles: [], bridge: null };
    const src = this.docs.get(sourceId);
    if (!src) return empty;
    const g = this.build();
    const srcNode = `d:${sourceId}`;

    // 本文にノートの名前が出てくる場合は、直接つなぐ（この問い合わせのあいだだけ）
    const flat = normalizeTerm(src.input.text.slice(0, TEXT_LIMIT * 2));
    const mentioned = new Set<string>();
    for (const d of this.docs.values()) {
      if (d.input.kind !== "note" || d.input.id === sourceId) continue;
      const k = d.titleKey;
      const cjk = /[぀-ヿ㐀-鿿가-힯]/.test(k);
      if (k.length < (cjk ? 2 : 4) || k.length > 60) continue;
      if (flat.includes(k)) mentioned.add(`d:${d.input.id}`);
    }
    const added: string[] = [];
    for (const m of mentioned) {
      if (!g.neighbors(srcNode).has(m)) {
        g.addEdge(srcNode, m, 1);
        added.push(m);
      }
    }

    const stepWeight = (v: string) => (v.startsWith("d:") ? 1 : 1 / Math.max(1, g.degree(v)));
    const pr = personalizedPageRank(g, new Map([[srcNode, 1]]), { alpha: 0.25, iterations: 40, stepWeight });

    const explain = (target: string): Why => {
      if (mentioned.has(target)) return { kind: "mention" };
      const a = g.neighbors(srcNode);
      const shared = [...g.neighbors(target).keys()].filter((x) => a.has(x) && !x.startsWith("d:"));
      if (shared.length) {
        shared.sort((x, y) => g.degree(x) - g.degree(y));
        return { kind: "shared", items: shared.slice(0, 3).map(toItem) };
      }
      // 関連度の高い隣をたどってさかのぼる（最大5歩）
      const path: string[] = [];
      let cur = target;
      const seen = new Set([target]);
      for (let i = 0; i < 5; i++) {
        let best: string | null = null;
        let bestS = -1;
        for (const v of g.neighbors(cur).keys()) {
          if (seen.has(v)) continue;
          const s = v === srcNode ? Infinity : (pr.get(v) ?? 0);
          if (s > bestS) {
            best = v;
            bestS = s;
          }
        }
        if (!best || best === srcNode) break;
        path.unshift(best);
        seen.add(best);
        cur = best;
      }
      return { kind: "path", items: path.map(toItem) };
    };

    const rank = (kind: "article" | "note") =>
      [...pr]
        .filter(([u]) => u.startsWith("d:") && u !== srcNode && this.docs.get(u.slice(2))?.input.kind === kind)
        .sort((x, y) => y[1] - x[1]);

    const pick = (list: [string, number][], limit: number, ratio: number): [string, number][] => {
      if (!list.length) return [];
      const best = list[0]?.[1] ?? 0;
      return list.filter(([, s]) => s >= best * ratio && s > 1e-6).slice(0, limit);
    };

    const noteList = rank("note");
    const topNotes = pick(noteList, limits.notes, 0.3);
    const topArticles = pick(rank("article"), limits.articles, 0.3);

    // 遠回りの経路（中継が3つ以上）でしか届かないものは、関連とは言いにくいので出さない
    const close = (why: Why) => why.kind !== "path" || why.items.length <= 2;
    let bridge: RelatedHit | null = null;
    if (this.community && topNotes.length) {
      const used = new Set(topNotes.map(([u]) => this.community!.get(u)));
      const best = noteList[0]?.[1] ?? 0;
      const cand = noteList.find(([u, s]) => !topNotes.some(([t]) => t === u) && s >= best * 0.08 && !used.has(this.community!.get(u)) && close(explain(u)));
      if (cand) bridge = { id: cand[0].slice(2), kind: "note", score: cand[1], why: explain(cand[0]) };
    }

    const hits = (list: [string, number][], kind: "article" | "note"): RelatedHit[] =>
      list.map(([u, s]) => ({ id: u.slice(2), kind, score: s, why: explain(u) })).filter((h) => close(h.why));
    const result = { notes: hits(topNotes, "note"), articles: hits(topArticles, "article"), bridge };

    for (const m of added) {
      g.neighbors(srcNode).delete(m);
      g.neighbors(m).delete(srcNode);
    }
    return result;
  }
}

/** 版（更新の時刻）のほかは同じか */
function sameContent(a: DocInput, b: DocInput): boolean {
  const same = (x: string[] = [], y: string[] = []) => x.length === y.length && x.every((v, i) => v === y[i]);
  return a.kind === b.kind && a.title === b.title && a.text === b.text && a.lang === b.lang && same(a.tags, b.tags) && same(a.links, b.links);
}

function toItem(node: string): WhyItem {
  const v = node.slice(2);
  switch (node[0]) {
    case "t":
      return { type: "term", value: v };
    case "k":
      return { type: "concept", value: v };
    case "g":
      return { type: "tag", value: v };
    default:
      return { type: "doc", value: v };
  }
}
