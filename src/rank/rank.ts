// パーソナライズ順の並べ替え。Obsidian に依存しない。
//
// 3つの分野の知見を組み合わせる。
//
// 認知心理学
//  - ACT-R の基底活性（Anderson & Schooler 1991）：記憶がふたたび必要になる確率は、使われた回数と、
//    最後に使われてからの時間のべき乗で減る。関心の強さを Σ w·(経過時間)^-d（d = 0.5）で表す。
//  - 活性化の拡散（Collins & Loftus 1975）と情報の匂い（Pirolli & Card の情報採餌理論、SNIF-ACT）：
//    関心は、つながった概念へ広がる。ネットワーク上のランダムウォークで記事に届く量を「匂い」とする。
//  - 慣れ（馴化）：何度も目にして開かなかった記事は、関心を引かない。表示の回数で減らす。
//  - 系列位置効果：上の方ほど読まれる。上位に同じ話題が続かないよう、多様性をもたせる。
//
// ネットワーク理論
//  - パーソナライズド PageRank（Haveliwala 2002）で拡散を計算し、ありふれた語ほど通りにくくする（資源配分）。
//  - 弱い紐帯（Granovetter 1973）：新しい情報は、関心の中心から離れたところから来る。
//    一定の間隔で、関心の外側にある新しい記事を差しはさむ。
//
// 情報科学
//  - 暗黙のフィードバック（滞在時間・保存など）による適合性フィードバック。
//  - 探索と活用（文脈付きバンディット、Li ほか 2010）：フィードごとの開かれやすさを、
//    観測の少ないものほど上乗せして見積もる（UCB）。
//  - 最大限界適合性（MMR、Carbonell & Goldstein 1998）：似た記事が続かないよう貪欲に並べる。
//  - 鮮度：ニュースの価値は時間とともに、べき乗で下がる。

/** 記事に対する利用者の行動 */
export type EventKind = "open" | "read" | "bounce" | "save" | "unsave" | "original" | "translate";

export interface Interaction {
  /** 記事のパス */
  p: string;
  /** フィードの id */
  f: string;
  k: EventKind;
  /** 時刻（ミリ秒） */
  t: number;
}

/** 行動ごとの関心の重み。負の値は「関心がない」しるし */
export const EVENT_WEIGHT: Record<EventKind, number> = {
  open: 1,
  read: 2.5,
  bounce: -1,
  save: 3,
  unsave: -1.5,
  original: 1.5,
  translate: 1,
};

/** ACT-R の減衰率 */
export const DECAY = 0.5;
const HOUR = 3600_000;

/** ACT-R の基底活性（指数をとる前の値）：Σ w·(経過時間 + 1時間)^-d */
export function baseLevel(events: { t: number; w: number }[], now: number, d = DECAY): number {
  let sum = 0;
  for (const e of events) sum += e.w * Math.pow(Math.max(0, now - e.t) / HOUR + 1, -d);
  return sum;
}

export interface RankArticle {
  path: string;
  subId: string;
  published: number;
  read: boolean;
}

export interface RankContext {
  now: number;
  /** 関心の拡散：出発点（ノード名 → 重み）から各記事に届く量を返す */
  spread: (seeds: Map<string, number>) => Map<string, number>;
  /** 記事の特徴（似ているかの判定に使う） */
  features: (path: string) => Set<string>;
  /** 関心のタグから得た出発点 */
  tagSeeds: Map<string, number>;
  /** 最近使ったノート：パス → 使った時刻の一覧 */
  noteUses: Map<string, number[]>;
  interactions: Interaction[];
  /** 記事を目にしたが開かなかった回数 */
  impressions: Record<string, number>;
  /** フィードごとに取り込んだ記事の数 */
  ingested: Map<string, number>;
}

export interface RankParams {
  /** 関心の出発点の配分：タグ・ノート・記事への行動 */
  mix: { tags: number; notes: number; actions: number };
  /** 関心と無関係な記事にも残す下駄（探索と鮮度のため） */
  floor: number;
  /** 鮮度の半減の目安（時間） */
  freshHours: number;
  freshPower: number;
  /** 慣れ：1回目にするごとの係数 */
  habituation: number;
  /** バンディットの上乗せの強さ */
  explore: number;
  /** MMR：関連度と多様性の比重（1 なら関連度だけ） */
  lambda: number;
  /** 何件ごとに関心の外側の記事を差しはさむか（0 で使わない） */
  serendipityEvery: number;
  /** 似た記事を比べる直前の件数 */
  window: number;
}

export const DEFAULT_PARAMS: RankParams = {
  mix: { tags: 0.35, notes: 0.25, actions: 0.4 },
  floor: 0.12,
  freshHours: 12,
  freshPower: 0.7,
  habituation: 0.8,
  explore: 0.35,
  lambda: 0.72,
  serendipityEvery: 6,
  window: 6,
};

export interface Scored {
  path: string;
  score: number;
  /** 関心との近さ（0〜1） */
  interest: number;
  /** 鮮度（0〜1） */
  fresh: number;
}

/** 合計が 1 になるようにそろえる */
function normalize(m: Map<string, number>): Map<string, number> {
  let s = 0;
  for (const v of m.values()) s += v;
  if (s <= 0) return new Map();
  return new Map([...m].map(([k, v]) => [k, v / s]));
}

/** 関心の出発点を作る。正のものと負のもの（避けたい話題）を分けて返す */
export function buildSeeds(ctx: RankContext, p: RankParams): { pos: Map<string, number>; neg: Map<string, number> } {
  // ノート：ACT-R の基底活性
  const notes = new Map<string, number>();
  for (const [path, times] of ctx.noteUses) {
    const a = baseLevel(times.map((t) => ({ t, w: 1 })), ctx.now);
    if (a > 0) notes.set(`d:${path}`, a);
  }
  // 記事への行動：記事ごとに基底活性をまとめ、正負に分ける
  const byArticle = new Map<string, { t: number; w: number }[]>();
  for (const e of ctx.interactions) {
    const arr = byArticle.get(e.p) ?? [];
    arr.push({ t: e.t, w: EVENT_WEIGHT[e.k] });
    byArticle.set(e.p, arr);
  }
  const actions = new Map<string, number>();
  const neg = new Map<string, number>();
  for (const [path, evs] of byArticle) {
    const a = baseLevel(evs, ctx.now);
    if (a > 0) actions.set(`d:${path}`, a);
    else if (a < 0) neg.set(`d:${path}`, -a);
  }

  // 3つの源を、それぞれ合計 1 にそろえてから配分どおりに混ぜる（空の源の分は他へ回す）
  const parts: [Map<string, number>, number][] = [
    [normalize(ctx.tagSeeds), p.mix.tags],
    [normalize(notes), p.mix.notes],
    [normalize(actions), p.mix.actions],
  ];
  const live = parts.filter(([m]) => m.size > 0);
  const total = live.reduce((s, [, w]) => s + w, 0);
  const pos = new Map<string, number>();
  for (const [m, w] of live) for (const [k, v] of m) pos.set(k, (pos.get(k) ?? 0) + (v * w) / total);
  return { pos, neg: normalize(neg) };
}

/** フィードごとの開かれやすさ（ベータ分布の平均に、観測の少なさに応じた上乗せ：UCB） */
export function feedAffinity(ctx: RankContext, p: RankParams): Map<string, number> {
  const opened = new Map<string, Set<string>>();
  for (const e of ctx.interactions) {
    if (EVENT_WEIGHT[e.k] <= 0) continue;
    const s = opened.get(e.f) ?? new Set<string>();
    s.add(e.p);
    opened.set(e.f, s);
  }
  const feeds = new Set([...ctx.ingested.keys(), ...opened.keys()]);
  let totalShown = 0;
  for (const n of ctx.ingested.values()) totalShown += n;
  const raw = new Map<string, number>();
  for (const f of feeds) {
    const n = Math.max(ctx.ingested.get(f) ?? 0, opened.get(f)?.size ?? 0);
    const k = opened.get(f)?.size ?? 0;
    // 事前分布 Beta(1, 9)：開かれるのは1割ほどと見込む
    const mean = (k + 1) / (n + 10);
    const bonus = p.explore * Math.sqrt(Math.log(totalShown + 2) / (n + 1)) * 0.1;
    raw.set(f, mean + bonus);
  }
  // 平均を 1 とした比にして、極端にならないよう 0.6〜1.6 に収める
  const vals = [...raw.values()];
  const avg = vals.length ? vals.reduce((s, v) => s + v, 0) / vals.length : 1;
  const out = new Map<string, number>();
  for (const [f, v] of raw) out.set(f, Math.min(1.6, Math.max(0.6, avg > 0 ? v / avg : 1)));
  return out;
}

/** 記事ごとの点数 */
export function scoreArticles(articles: RankArticle[], ctx: RankContext, p: RankParams = DEFAULT_PARAMS): Map<string, Scored> {
  const { pos, neg } = buildSeeds(ctx, p);
  const posMass = pos.size ? ctx.spread(pos) : new Map<string, number>();
  const negMass = neg.size ? ctx.spread(neg) : new Map<string, number>();
  const affinity = feedAffinity(ctx, p);

  // 関心の近さ：正の拡散から負の拡散の一部を引き、未読の記事の中で最大を 1 にそろえる
  const unread = articles.filter((a) => !a.read);
  const rawInterest = new Map<string, number>();
  let max = 0;
  for (const a of unread) {
    const v = Math.max(0, (posMass.get(a.path) ?? 0) - 0.5 * (negMass.get(a.path) ?? 0));
    rawInterest.set(a.path, v);
    if (v > max) max = v;
  }
  // 拡散の値は少数の記事に偏るので、平方根で差をならす
  const out = new Map<string, Scored>();
  for (const a of articles) {
    const interest = max > 0 ? Math.sqrt((rawInterest.get(a.path) ?? 0) / max) : 0;
    const ageH = Math.max(0, ctx.now - a.published) / HOUR;
    const fresh = Math.pow(1 + ageH / p.freshHours, -p.freshPower);
    const habit = Math.pow(p.habituation, ctx.impressions[a.path] ?? 0);
    const aff = affinity.get(a.subId) ?? 1;
    const score = (p.floor + (1 - p.floor) * interest) * fresh * habit * aff;
    out.set(a.path, { path: a.path, score, interest, fresh });
  }
  return out;
}

const MMR_LIMIT = 150;

function jaccard(a: Set<string>, b: Set<string>): number {
  if (!a.size || !b.size) return 0;
  let inter = 0;
  for (const x of a) if (b.has(x)) inter++;
  return inter / (a.size + b.size - inter);
}

/**
 * 並べる順を決める。未読を先に、似た記事が続かないよう MMR で貪欲に選び、
 * 一定の間隔で関心の外側の新しい記事を差しはさむ。既読は後ろに新しい順で置く。
 */
export function orderArticles(articles: RankArticle[], scores: Map<string, Scored>, ctx: RankContext, p: RankParams = DEFAULT_PARAMS): string[] {
  const scoreOf = (path: string) => scores.get(path)?.score ?? 0;
  // MMR は件数の2乗に比例するので、上位だけに使い、残りは点数順に後ろへつなぐ
  const unreadAll = articles.filter((a) => !a.read).sort((x, y) => scoreOf(y.path) - scoreOf(x.path));
  const unread = unreadAll.slice(0, MMR_LIMIT);
  const tail = unreadAll.slice(MMR_LIMIT);
  const read = articles.filter((a) => a.read).sort((x, y) => y.published - x.published);
  const remaining = new Map(unread.map((a) => [a.path, a]));
  const feat = new Map<string, Set<string>>();
  const featOf = (path: string) => {
    let f = feat.get(path);
    if (!f) {
      f = ctx.features(path);
      feat.set(path, f);
    }
    return f;
  };
  const top = Math.max(1e-9, ...unread.map((a) => scoreOf(a.path)));

  const chosen: RankArticle[] = [];
  while (remaining.size) {
    const pos = chosen.length + 1;
    let pick: RankArticle | null = null;
    // 弱い紐帯の枠：関心の外側（近さ 0.25 未満）で、鮮度とフィードの点が最も高いもの
    if (p.serendipityEvery > 0 && pos % p.serendipityEvery === 0) {
      let best = -1;
      for (const a of remaining.values()) {
        const s = scores.get(a.path);
        if (!s || s.interest >= 0.25) continue;
        if (s.score > best) {
          best = s.score;
          pick = a;
        }
      }
    }
    if (!pick) {
      const recent = chosen.slice(-p.window);
      let best = -Infinity;
      for (const a of remaining.values()) {
        let sim = 0;
        for (const b of recent) {
          const s = jaccard(featOf(a.path), featOf(b.path)) + (a.subId === b.subId ? 0.35 : 0);
          if (s > sim) sim = s;
        }
        const mmr = p.lambda * (scoreOf(a.path) / top) - (1 - p.lambda) * Math.min(1, sim);
        if (mmr > best) {
          best = mmr;
          pick = a;
        }
      }
    }
    chosen.push(pick!);
    remaining.delete(pick!.path);
  }
  return [...chosen.map((a) => a.path), ...tail.map((a) => a.path), ...read.map((a) => a.path)];
}
