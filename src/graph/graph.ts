// 重み付きの無向グラフと、パーソナライズド PageRank・ラベル伝播法。
// Obsidian に依存しない（テストできるように）。

export class Graph {
  readonly adj = new Map<string, Map<string, number>>();

  addNode(u: string): void {
    if (!this.adj.has(u)) this.adj.set(u, new Map());
  }

  addEdge(u: string, v: string, w = 1): void {
    if (u === v) return;
    this.addNode(u);
    this.addNode(v);
    const a = this.adj.get(u)!;
    const b = this.adj.get(v)!;
    a.set(v, Math.max(a.get(v) ?? 0, w));
    b.set(u, Math.max(b.get(u) ?? 0, w));
  }

  removeNode(u: string): void {
    const nb = this.adj.get(u);
    if (!nb) return;
    for (const v of nb.keys()) this.adj.get(v)?.delete(u);
    this.adj.delete(u);
  }

  neighbors(u: string): Map<string, number> {
    return this.adj.get(u) ?? new Map<string, number>();
  }

  degree(u: string): number {
    return this.adj.get(u)?.size ?? 0;
  }
}

export interface PprOptions {
  /** 出発点に戻る確率 */
  alpha?: number;
  iterations?: number;
  /**
   * 隣へ進むときの重みの係数。資源配分指数の考え方で、概念ノードには 1/次数 を返して
   * ありふれた概念（ハブ）を通りにくくする。
   */
  stepWeight?: (v: string) => number;
}

/** 再出発つきランダムウォーク。seeds の重みは合計1に正規化する。 */
export function personalizedPageRank(g: Graph, seeds: Map<string, number>, opts: PprOptions = {}): Map<string, number> {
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

/** ラベル伝播法によるコミュニティ検出。nodes に含まれるノードだけで行う。決定的（同点は小さいラベル）。 */
export function labelPropagation(g: Graph, nodes: Iterable<string>, rounds = 10): Map<string, string> {
  const list = [...nodes].sort();
  const set = new Set(list);
  const label = new Map(list.map((n) => [n, n]));
  for (let r = 0; r < rounds; r++) {
    let changed = false;
    for (const u of list) {
      const counts = new Map<string, number>();
      for (const [v, w] of g.neighbors(u)) {
        if (!set.has(v)) continue;
        const l = label.get(v)!;
        counts.set(l, (counts.get(l) ?? 0) + w);
      }
      if (counts.size === 0) continue;
      let best = label.get(u)!;
      let bestW = counts.get(best) ?? 0;
      for (const [l, w] of counts) {
        if (w > bestW || (w === bestW && l < best)) {
          best = l;
          bestW = w;
        }
      }
      if (best !== label.get(u)) {
        label.set(u, best);
        changed = true;
      }
    }
    if (!changed) break;
  }
  return label;
}
