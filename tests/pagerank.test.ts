import { describe, expect, it } from "vitest";
import { Graph, personalizedPageRank } from "../src/graph/graph";
import { RelatedEngine } from "../src/related/engine";

// 番号と配列に置き換える前の、そのままの書き方。結果（値も並びも）が1つも変わらないことを確かめる
function referencePageRank(g: Graph, seeds: Map<string, number>, opts: { alpha?: number; iterations?: number; stepWeight?: (v: string) => number } = {}): Map<string, number> {
  const alpha = opts.alpha ?? 0.25;
  const iterations = opts.iterations ?? 40;
  const stepWeight = opts.stepWeight ?? (() => 1);
  let seedTotal = 0;
  for (const w of seeds.values()) seedTotal += w;
  if (seedTotal <= 0) return new Map();
  const restart = new Map<string, number>();
  for (const [k, w] of seeds) if (g.adj.has(k)) restart.set(k, w / seedTotal);

  // 各ノードの遷移確率の分母は反復のあいだ変わらないので先に計算する
  const totals = new Map<string, number>();
  const sw = new Map<string, number>();
  const weightOf = (v: string): number => {
    let x = sw.get(v);
    if (x === undefined) {
      x = stepWeight(v);
      sw.set(v, x);
    }
    return x;
  };

  let p = new Map(restart);
  for (let it = 0; it < iterations; it++) {
    const next = new Map<string, number>();
    for (const [k, w] of restart) next.set(k, alpha * w);
    let dangling = 0;
    for (const [u, mass] of p) {
      const nb = g.adj.get(u);
      if (!nb || nb.size === 0) {
        dangling += mass;
        continue;
      }
      let total = totals.get(u);
      if (total === undefined) {
        total = 0;
        for (const [v, w] of nb) total += w * weightOf(v);
        totals.set(u, total);
      }
      if (total <= 0) {
        dangling += mass;
        continue;
      }
      const flow = (1 - alpha) * mass;
      for (const [v, w] of nb) next.set(v, (next.get(v) ?? 0) + (flow * w * weightOf(v)) / total);
    }
    // 行き止まりの分は出発点に戻す
    if (dangling > 0) for (const [k, w] of restart) next.set(k, (next.get(k) ?? 0) + (1 - alpha) * dangling * w);
    p = next;
  }
  return p;
}

function random(seed: number): () => number {
  let x = seed;
  return () => ((x = (Math.imul(x, 1103515245) + 12345) & 0x7fffffff) / 0x7fffffff);
}

describe("personalized PageRank", () => {
  it("gives exactly the same values in the same order as the plain version", () => {
    for (let seed = 1; seed <= 20; seed++) {
      const rnd = random(seed);
      const g = new Graph();
      for (let i = 0; i < 40; i++) g.addNode(`d:${i}`);
      for (let i = 0; i < 160; i++) g.addEdge(`d:${Math.floor(rnd() * 40)}`, `t:${Math.floor(rnd() * 60)}`, 0.5 + rnd());
      const seeds = new Map([["d:1", 1], ["d:2", 0.3], ["t:none", 1], ["d:39", 0.7]]);
      const opts = { iterations: 1 + (seed % 30), stepWeight: (v: string) => (v.startsWith("d:") ? 1 : v === "t:7" ? 0 : 1 / g.degree(v)) };
      expect([...personalizedPageRank(g, seeds, opts)]).toEqual([...referencePageRank(g, seeds, opts)]);
    }
  });
  it("returns mass from dead ends to the start", () => {
    const g = new Graph();
    g.addNode("a");
    expect([...personalizedPageRank(g, new Map([["a", 1]]))]).toEqual([...referencePageRank(g, new Map([["a", 1]]))]);
    expect(personalizedPageRank(g, new Map([["x", 0]])).size).toBe(0);
  });
});

describe("re-reading a document", () => {
  const doc = { id: "a.md", kind: "article" as const, title: "Rye bread", text: "Sourdough and rye", tags: ["bread"], links: [], version: 1 };
  it("keeps the network when only a property such as read has changed", () => {
    const e = new RelatedEngine();
    e.upsert(doc);
    const before = e.revision;
    e.upsert({ ...doc, version: 2 });
    expect(e.revision).toBe(before);
    expect(e.has("a.md", 2)).toBe(true);
  });
  it("rebuilds it when the text, language, kind, tags or links change", () => {
    const e = new RelatedEngine();
    e.upsert(doc);
    const changes = [{ text: "Other" }, { lang: "de" }, { kind: "note" as const }, { tags: ["x"] }, { links: ["b.md"] }, { title: "New" }];
    let version = 2;
    for (const c of changes) {
      const before = e.revision;
      e.upsert({ ...doc, ...c, version: version++ });
      expect(e.revision).toBe(before + 1);
      e.upsert({ ...doc, version: version++ });
    }
  });
});
