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

/**
 * 再出発つきランダムウォーク。seeds の重みは合計1に正規化する。
 * ノードに番号を振り、隣と重みを初めて通るときに一度だけ配列に写す（反復のたびに文字列で表を引くと、文書が数千あるとき遅い）。
 * 足し合わせる順番は、ノードに届いた順のまま変えない
 */
export function personalizedPageRank(g: Graph, seeds: Map<string, number>, opts: PprOptions = {}): Map<string, number> {
  const alpha = opts.alpha ?? 0.25;
  const iterations = opts.iterations ?? 40;
  const stepWeight = opts.stepWeight ?? (() => 1);
  let seedTotal = 0;
  for (const w of seeds.values()) seedTotal += w;
  if (seedTotal <= 0) return new Map();

  const ids = new Map<string, number>();
  const names: string[] = [];
  const steps: number[] = [];
  /** ノードから出る辺。total は遷移確率の分母（反復のあいだ変わらない）。0 なら行き止まり */
  const edges: ({ to: Int32Array; w: Float64Array; total: number } | undefined)[] = [];
  const idOf = (v: string): number => {
    let i = ids.get(v);
    if (i === undefined) {
      i = names.length;
      ids.set(v, i);
      names.push(v);
      steps.push(stepWeight(v));
    }
    return i;
  };
  const edgesOf = (u: number) => {
    const nb = g.neighbors(names[u]!);
    const to = new Int32Array(nb.size);
    const w = new Float64Array(nb.size);
    let total = 0;
    let k = 0;
    for (const [v, x] of nb) {
      const i = idOf(v);
      to[k] = i;
      w[k++] = x;
      total += x * steps[i]!;
    }
    return (edges[u] = { to, w, total });
  };

  const restart: [number, number][] = [];
  for (const [k, w] of seeds) if (g.adj.has(k)) restart.push([idOf(k), w / seedTotal]);

  // 量と、届いた順のノードの番号。next の量は、stamp が今の回のものだけが有効
  let mass: number[] = [];
  let order: number[] = [];
  for (const [i, w] of restart) {
    mass[i] = w;
    order.push(i);
  }
  let next: number[] = [];
  const stamp: number[] = [];
  for (let it = 1; it <= iterations; it++) {
    const reached: number[] = [];
    const add = (i: number, x: number) => {
      if (stamp[i] === it) next[i]! += x;
      else {
        stamp[i] = it;
        next[i] = x;
        reached.push(i);
      }
    };
    for (const [i, w] of restart) add(i, alpha * w);
    let dangling = 0;
    for (const u of order) {
      const m = mass[u]!;
      const { to, w, total } = edges[u] ?? edgesOf(u);
      if (total <= 0) {
        dangling += m;
        continue;
      }
      const flow = (1 - alpha) * m;
      for (let k = 0; k < to.length; k++) add(to[k]!, (flow * w[k]! * steps[to[k]!]!) / total);
    }
    // 行き止まりの分は出発点に戻す
    if (dangling > 0) for (const [i, w] of restart) add(i, (1 - alpha) * dangling * w);
    [mass, next] = [next, mass];
    order = reached;
  }
  return new Map(order.map((i) => [names[i]!, mass[i]!]));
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
