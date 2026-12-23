// パーソナライズ順の並べ替え。Obsidian に依存しない。
//
// 点数 = (下駄 + (1 − 下駄) × 関心への近さ) × 鮮度 × 慣れ × フィードの開かれやすさ
// 掛け算にするのは、ACT-R で活性（対数オッズ）を足し合わせるのと同じ形にするため。
//
// 【関心への近さ】
//  - 出発点の強さは ACT-R の基底活性（Anderson & Schooler 1991）。必要になるオッズは Σ t^-d に比例する
//    （d = 0.5）。ここでは対数をとる前の Σ w·t^-d を重みに使う。行動の種類による重み w と、
//    負の重み（関心がないしるし）は ACT-R にはない拡張。
//  - 関心の広がりは、活性化の拡散（Collins & Loftus 1975）をパーソナライズド PageRank（Haveliwala 2002）で
//    計算する。語・概念へ進む重みを 1/次数 にするのは、ACT-R のファン効果（多くにつながる手がかりほど
//    1つあたりの活性が弱い）と同じ考え方。
//  - PageRank の値は、つながりの多いノードほど大きくなる。関心と無関係な分を除くため、
//    出発点を偏らせない場合の値で割る（Andersen, Chung & Lang 2006 の次数による正規化と同じ趣旨）。
//  - PageRank は出発点について線形なので、負の出発点は別に計算して引けばよい。
//  - 証拠の少ない源は効きを弱める（縮小推定）。記事を1本読んだだけで並びが大きく変わらないようにする。
//
// 【行動の読み取り】
//  - 数えるのは、利用者が選んだ操作だけ（一覧から開く・評価・保存・翻訳・元の記事）。滞在時間は使わない。
//    読む速さは人によって違い、離席や、動画を別の場所で見たことも区別できない。
//  - 上にある記事ほど開かれやすい（位置バイアス）。開いた位置が下であるほど重く数えて補正する
//    （Joachims ほか 2017 の逆傾向重み付け。重みは上限つき）。
//  - 目にしていない記事は「開かなかった」に数えない（検討仮説：Craswell ほか 2008）。
//  - 利用者が付けた評価（Good・Bad）は、行動から推し量る評価よりはっきりした証拠なので、保存と同じ強さにする。
//    とくに Bad は、開かなかったことでは伝わらない「関心がない」をはっきり示す。
//    付け直し・取り消しができるので、記事ごとに最後の評価だけを数える。
//    保存も Good と同じ強さの証拠として数える（保存と Good の両方なら足し合わせる）。ただし Bad を付けた記事では、
//    保存の分を数えない（あとから付けたはっきりした評価のほうを信じる。保存は「あとで読む」のこともある）。
//
// 【フィードの開かれやすさ】
//  - 目にした記事のうち開いた割合を、ベータ分布で見積もる。事前分布は全フィードの平均（経験ベイズ）。
//    観測の少ないフィードには、事後分布の標準偏差の分だけ上乗せする（Bayes-UCB：Kaufmann ほか 2012）。
//  - 好みは変わるので、古い観測は割り引く（割引 UCB：Garivier & Moulines 2011）。
//  - Bad を付けた記事は、そのフィードの「目にしたが開かなかった」観測 BAD_FEED_MISSES 本分に数える。
//    行動の記録から毎回数えるので、評価を取り消せばフィードの見積もりも元に戻る。
//
// 【鮮度】時間のべき乗で下がる。速さはフィードの更新の間隔に合わせる（週に1本のブログの3日前の記事は新しい）。
// 【慣れ】目にして開かなかった記事は、回数に応じて下げる（馴化）。
// 【並べ方】最大限界適合性（MMR：Carbonell & Goldstein 1998）で、似た記事が続かないようにする。
//  代わりに、スライド窓つきの決定点過程（DPP：Macchi 1975、Kulesza & Taskar 2012、窓つきの貪欲法は Chen ほか 2018）も選べる。
//  DPP はフェルミ粒子が互いを避ける統計力学の模型に由来し、直前の記事の組と合わせた多様さ（類似度の行列式）で選ぶ。
//  一定の間隔で、今の関心の外側の記事を差しはさむ。目的は探索（関心の外の反応を観測しないと、
//  見積もりが今の関心に閉じていく：Jiang ほか 2019 の退化的フィードバックループ）。

/** 記事に対する利用者の行動。read と bounce は 0.57 までの記録にだけある（滞在時間で分けていた） */
export type EventKind = "open" | "read" | "bounce" | "save" | "unsave" | "original" | "translate" | "good" | "bad" | "unrate";

/** 記事を選んだと言える行動。フィードの「開いた」に、記事ごとに1回だけ数える */
export const CHOSEN_KINDS = new Set<EventKind>(["open", "read", "save", "original", "translate", "good"]);

/** 評価の行動（記事ごとに最後のものだけを数える） */
const RATING_KINDS = new Set<EventKind>(["good", "bad", "unrate"]);

/** 記事ごとの最後の評価の行動 */
function latestRatings(interactions: Interaction[]): Map<string, Interaction> {
  const m = new Map<string, Interaction>();
  for (const e of interactions) if (RATING_KINDS.has(e.k)) m.set(e.p, e);
  return m;
}

/** フィードの観測を割り引く半減期 */
export const FEED_HALF_LIFE = 60 * 86400_000;
/** Bad 1本を、そのフィードの「開かなかった」観測の何本分に数えるか */
export const BAD_FEED_MISSES = 3;

export interface Interaction {
  /** 記事のパス */
  p: string;
  /** フィードの id */
  f: string;
  k: EventKind;
  /** 時刻（ミリ秒） */
  t: number;
  /** 開いたときの、列の中での位置（0 が先頭） */
  r?: number;
  /** 1列表示で目にした（0.57 までの記録にだけある） */
  s?: 1;
}

/**
 * 行動ごとの関心の重み。負の値は「関心がない」しるし。
 * 滞在時間は使わない。読む速さは人によって違い、離席や、動画を別の場所で見たことも区別できないため。
 * 前の版の記録は、read を open と同じに数え、bounce は選んで開いたのか通り過ぎたのか分からないので数えない。
 */
export const EVENT_WEIGHT: Record<EventKind, number> = {
  open: 1,
  read: 1,
  bounce: 0,
  save: 3,
  unsave: -1.5,
  original: 1.5,
  translate: 1,
  good: 3,
  bad: -3,
  unrate: 0,
};

/** 位置バイアスの補正つきの重み。下の方で開いたものほど重い（上限 2 倍） */
export function eventWeight(e: Interaction): number {
  const opened = e.k === "open" || e.k === "read";
  // 1列表示で流れてきただけの記事（前の版の記録）は、選んで開いたことにならない
  if (opened && e.s) return 0;
  const w = EVENT_WEIGHT[e.k];
  if (w <= 0 || e.r === undefined || !opened) return w;
  return w * Math.min(2, Math.max(1, Math.log2(e.r + 2)));
}

/** ACT-R の減衰率 */
export const DECAY = 0.5;
const HOUR = 3600_000;

/** ACT-R の基底活性の、対数をとる前の値：Σ w·(経過時間 + 1時間)^-d */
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

export interface FeedStat {
  /** 目にした記事の数（割引済み） */
  shown: number;
  /** そのうち開いた数（割引済み） */
  opened: number;
}

export interface RankContext {
  now: number;
  /** 関心の拡散：出発点（ノード名 → 重み）から各記事に届く量を返す */
  spread: (seeds: Map<string, number>) => Map<string, number>;
  /** 出発点を偏らせない場合に、その記事に届く量 */
  baseline: (path: string) => number;
  /** 記事の特徴（似ているかの判定に使う） */
  features: (path: string) => Set<string>;
  /** 記事を出発点にするときのノード。記事が消えていれば、保存しておいた特徴のノード */
  seedNodes: (path: string) => string[];
  /** 記事の語の重み（BM25 の重み、長さ 1）。消えた記事は保存しておいたもの。分からなければ空 */
  vector?: (path: string) => [string, number][];
  /** 語の重みと各記事の近さ（余弦） */
  match?: (vec: [string, number][]) => Map<string, number>;
  /** 関心のタグから得た出発点 */
  tagSeeds: Map<string, number>;
  /** ノートを使った時刻：パス → 時刻の一覧 */
  noteUses: Map<string, number[]>;
  interactions: Interaction[];
  /** 記事を目にしたが開かなかった回数 */
  impressions: Record<string, number>;
  feedStats: Map<string, FeedStat>;
  /** フィードの更新の間隔（時間、中央値） */
  feedGapHours: Map<string, number>;
}

export interface RankParams {
  /** 関心の出発点の配分の上限：タグ・ノート・記事への行動 */
  mix: { tags: number; notes: number; actions: number };
  /** 証拠の量がこの値のとき、配分は上限の半分になる */
  shrink: { notes: number; actions: number };
  /** 関心と無関係な記事にも残す下駄（探索と鮮度のため） */
  floor: number;
  /** 鮮度が半分ほどになる時間の下限と上限（時間）。フィードの更新の間隔の2倍をこの範囲に収める */
  freshHours: number;
  freshMaxHours: number;
  freshPower: number;
  /** 慣れ：1回目にするごとの係数 */
  habituation: number;
  /** 観測の少ないフィードへの上乗せ（事後分布の標準偏差の何倍か） */
  explore: number;
  /** 事前分布の強さ（何件ぶんの観測に当たるか） */
  priorStrength: number;
  /** 似た記事を離す方法。mmr：直前の記事との最大の類似度を引く。dpp：直前の記事の組と合わせた多様さ（行列式）で選ぶ */
  diversity: "mmr" | "dpp";
  /** MMR・DPP：関連度と多様性の比重（1 なら関連度だけ） */
  lambda: number;
  /** 何件ごとに関心の外側の記事を差しはさむか（0 で使わない） */
  exploreEvery: number;
  /** 似た記事を比べる直前の件数 */
  window: number;
  /**
   * 記事への行動からの近さを、語の重みで直接比べて求める（「似ている記事」と同じ採点）。
   * fuse：ネットワークの近さとの合わせ方。rrf は順位の逆数の和、mix は出発点の配分で重みづけた平均、none は使わない。
   * agg：出発点の記事ごとの近さのまとめ方。sum は重みつきの和、max は最も近い記事（関心のまとまりごとに見る）。
   */
  content: { fuse: "none" | "rrf" | "mix"; agg: "sum" | "max"; seeds: number; rrfK: number };
  /** 読んだ記事と同じ出来事を伝える記事（既知）に掛ける係数。1 で使わない */
  known: number;
  /** 同じ出来事とみなす近さと、読んだ時刻との差（日） */
  knownSim: number;
  knownDays: number;
}

export const DEFAULT_PARAMS: RankParams = {
  mix: { tags: 0.35, notes: 0.25, actions: 0.4 },
  shrink: { notes: 1, actions: 2 },
  floor: 0.12,
  freshHours: 12,
  freshMaxHours: 168,
  freshPower: 0.7,
  habituation: 0.8,
  explore: 1,
  priorStrength: 10,
  diversity: "mmr",
  lambda: 0.72,
  exploreEvery: 6,
  window: 6,
  content: { fuse: "mix", agg: "sum", seeds: 100, rrfK: 60 },
  known: 0.5,
  knownSim: 0.35,
  knownDays: 3,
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

function total(m: Map<string, number>): number {
  let s = 0;
  for (const v of m.values()) s += v;
  return s;
}

export interface Seeds {
  /** 正の出発点（合計 1） */
  pos: Map<string, number>;
  /** 負の出発点（合計 1） */
  neg: Map<string, number>;
  /** 負の出発点から届いた量に掛ける係数（正の証拠に対する負の証拠の割合。上限 1） */
  negCoef: number;
  /** 行動のあった記事：パス → 基底活性（負なら関心がないしるし）と、最初の行動の時刻 */
  articles: Map<string, { a: number; t: number }>;
  /** 出発点の配分のうち、記事への行動の分（0〜1） */
  actionShare: number;
}

/** 関心の出発点を作る */
export function buildSeeds(ctx: RankContext, p: RankParams): Seeds {
  // ノート：使った時刻からの基底活性
  const notes = new Map<string, number>();
  for (const [path, times] of ctx.noteUses) {
    const a = baseLevel(times.map((t) => ({ t, w: 1 })), ctx.now);
    if (a > 0) notes.set(`d:${path}`, a);
  }
  // 記事への行動：記事ごとに基底活性をまとめ、正負に分ける
  const byArticle = new Map<string, { t: number; w: number }[]>();
  // 評価は記事ごとに最後のものだけ
  const lastRating = latestRatings(ctx.interactions);
  for (const e of ctx.interactions) {
    if (RATING_KINDS.has(e.k) && lastRating.get(e.p) !== e) continue;
    if ((e.k === "save" || e.k === "unsave") && lastRating.get(e.p)?.k === "bad") continue;
    const arr = byArticle.get(e.p) ?? [];
    arr.push({ t: e.t, w: eventWeight(e) });
    byArticle.set(e.p, arr);
  }
  const actions = new Map<string, number>();
  const neg = new Map<string, number>();
  const articles = new Map<string, { a: number; t: number }>();
  for (const [path, evs] of byArticle) {
    const a = baseLevel(evs, ctx.now);
    if (a === 0) continue;
    articles.set(path, { a, t: Math.min(...evs.map((e) => e.t)) });
    const nodes = ctx.seedNodes(path);
    const target = a > 0 ? actions : neg;
    for (const n of nodes) target.set(n, (target.get(n) ?? 0) + Math.abs(a) / nodes.length);
  }

  // 配分：証拠の量 E に応じて、上限 × E / (E + 定数) に縮める。タグは利用者が明示した関心なので縮めない
  const eNotes = total(notes);
  // 証拠の量は記事への行動そのものから数える（ネットワークにない記事も、語の重みでは比べられる）
  let ePos = 0;
  let eNeg = 0;
  for (const { a } of articles.values()) {
    if (a > 0) ePos += a;
    else eNeg -= a;
  }
  const wTags = ctx.tagSeeds.size ? p.mix.tags : 0;
  const wNotes = (p.mix.notes * eNotes) / (eNotes + p.shrink.notes);
  const wPos = (p.mix.actions * ePos) / (ePos + p.shrink.actions);
  const wNeg = (p.mix.actions * eNeg) / (eNeg + p.shrink.actions);
  const sum = wTags + wNotes + wPos;
  const pos = new Map<string, number>();
  if (sum > 0) {
    const parts: [Map<string, number>, number][] = [
      [normalize(ctx.tagSeeds), wTags],
      [normalize(notes), wNotes],
      [normalize(actions), wPos],
    ];
    for (const [m, w] of parts) for (const [k, v] of m) pos.set(k, (pos.get(k) ?? 0) + (v * w) / sum);
  }
  return { pos, neg: normalize(neg), negCoef: sum > 0 ? Math.min(1, wNeg / sum) : 0, articles, actionShare: sum > 0 ? wPos / sum : 0 };
}

/**
 * フィードごとの開かれやすさ。全フィードの平均を 1 とした比（0.6〜1.6）。
 * ベータ分布の事後平均に、標準偏差の explore 倍を上乗せする。
 */
export function feedAffinity(feeds: Iterable<string>, ctx: RankContext, p: RankParams): Map<string, number> {
  let shown = 0;
  let opened = 0;
  for (const s of ctx.feedStats.values()) {
    shown += s.shown;
    opened += Math.min(s.opened, s.shown);
  }
  // 事前分布の平均：全体の開かれる割合（観測がないうちは 1 割と見込む）
  const g = (opened + 1) / (shown + 10);
  const a0 = g * p.priorStrength;
  const b0 = (1 - g) * p.priorStrength;
  // Bad を付けた記事：そのフィードの「開かなかった」観測に足す（古いものは割り引く）
  const badMiss = new Map<string, number>();
  for (const e of latestRatings(ctx.interactions).values()) {
    if (e.k !== "bad") continue;
    const k = Math.pow(0.5, Math.max(0, ctx.now - e.t) / FEED_HALF_LIFE);
    badMiss.set(e.f, (badMiss.get(e.f) ?? 0) + BAD_FEED_MISSES * k);
  }
  const raw = new Map<string, number>();
  for (const f of feeds) {
    const s = ctx.feedStats.get(f);
    const o = s ? Math.min(s.opened, s.shown) : 0;
    const a = a0 + o;
    const b = b0 + (s ? s.shown - o : 0) + (badMiss.get(f) ?? 0);
    const mean = a / (a + b);
    const sd = Math.sqrt((a * b) / ((a + b) ** 2 * (a + b + 1)));
    raw.set(f, mean + p.explore * sd);
  }
  const vals = [...raw.values()];
  const avg = vals.length ? vals.reduce((x, y) => x + y, 0) / vals.length : 1;
  const out = new Map<string, number>();
  for (const [f, v] of raw) out.set(f, Math.min(1.6, Math.max(0.6, avg > 0 ? v / avg : 1)));
  return out;
}

/** 記事ごとの点数 */
export function scoreArticles(articles: RankArticle[], ctx: RankContext, p: RankParams = DEFAULT_PARAMS): Map<string, Scored> {
  const seeds = buildSeeds(ctx, p);
  const { pos, neg, negCoef } = seeds;
  const posMass = pos.size ? ctx.spread(pos) : new Map<string, number>();
  const negMass = neg.size && negCoef > 0 ? ctx.spread(neg) : new Map<string, number>();
  const affinity = feedAffinity(new Set(articles.map((a) => a.subId)), ctx, p);

  // 関心への近さ：（正の拡散 − 係数 × 負の拡散）÷ 偏りのない場合の値
  const unread = articles.filter((a) => !a.read);
  let baseSum = 0;
  for (const a of unread) baseSum += ctx.baseline(a.path);
  // 基準の値がとても小さい記事で比が跳ね上がらないよう、平均の 1/4 を下限にする
  const baseFloor = unread.length ? (baseSum / unread.length) * 0.25 : 0;
  const lift = new Map<string, number>();
  for (const a of unread) {
    const v = (posMass.get(a.path) ?? 0) - negCoef * (negMass.get(a.path) ?? 0);
    const b = Math.max(ctx.baseline(a.path), baseFloor);
    lift.set(a.path, v > 0 && b > 0 ? v / b : 0);
  }
  const interestOf = fuseInterest(unread, scaled(lift), seeds, ctx, p);

  const out = new Map<string, Scored>();
  for (const a of articles) {
    const interest = interestOf.get(a.path) ?? 0;
    const ageH = Math.max(0, ctx.now - a.published) / HOUR;
    const gap = ctx.feedGapHours.get(a.subId) ?? 0;
    const scale = Math.min(p.freshMaxHours, Math.max(p.freshHours, 2 * gap));
    const fresh = Math.pow(1 + ageH / scale, -p.freshPower);
    const habit = Math.pow(p.habituation, ctx.impressions[a.path] ?? 0);
    const aff = affinity.get(a.subId) ?? 1;
    const known = interestOf.known.has(a.path) ? p.known : 1;
    const score = (p.floor + (1 - p.floor) * interest) * fresh * habit * aff * known;
    out.set(a.path, { path: a.path, score, interest, fresh });
  }
  return out;
}

/**
 * 0〜1 にそろえる。上位 5% の値を 1 にし（1本だけ飛び抜けた記事に全体が引きずられないようにする）、
 * 値は少数の記事に偏るので、平方根で差をならす
 */
function scaled(m: Map<string, number>): Map<string, number> {
  const sorted = [...m.values()].filter((v) => v > 0).sort((x, y) => x - y);
  const ref = sorted[Math.max(0, Math.ceil(sorted.length * 0.95) - 1)] ?? 0;
  const out = new Map<string, number>();
  for (const [k, v] of m) out.set(k, ref > 0 && v > 0 ? Math.min(1, Math.sqrt(v / ref)) : 0);
  return out;
}

/**
 * 記事への行動からの近さを、語の重みで直接比べて求める。
 * 正の出発点の記事との近さの和（または最大）から、負の出発点の分を引く。
 * あわせて、読んだ記事と同じ出来事を伝える記事（既知）を見つける。
 * 関連性と冗長性（既知）は別のものとして扱う（Zhang, Callan & Minka 2002）。
 */
export function contentInterest(
  unread: RankArticle[],
  seeds: Seeds,
  ctx: RankContext,
  p: RankParams,
): { scores: Map<string, number>; known: Set<string> } {
  const scores = new Map<string, number>();
  const known = new Set<string>();
  if (!ctx.vector || !ctx.match || !seeds.articles.size) return { scores, known };
  const want = new Map(unread.map((a) => [a.path, a]));
  const sides = [...seeds.articles].sort((x, y) => Math.abs(y[1].a) - Math.abs(x[1].a)).slice(0, p.content.seeds);
  const posSum = sides.reduce((s, [, v]) => s + Math.max(0, v.a), 0);
  const negSum = sides.reduce((s, [, v]) => s + Math.max(0, -v.a), 0);
  const posMax = Math.max(0, ...sides.map(([, v]) => v.a));
  const negMax = Math.max(0, ...sides.map(([, v]) => -v.a));
  const pos = new Map<string, number>();
  const neg = new Map<string, number>();
  const day = 86400_000;
  for (const [path, { a, t }] of sides) {
    const vec = ctx.vector(path);
    if (!vec.length) continue;
    const target = a > 0 ? pos : neg;
    // sum：重みの合計を 1 にした和。max：いちばん重い出発点を 1 とした重みを掛けた最大
    const w = p.content.agg === "sum" ? Math.abs(a) / (a > 0 ? posSum : negSum) : Math.sqrt(Math.abs(a) / (a > 0 ? posMax : negMax));
    for (const [id, sim] of ctx.match(vec)) {
      const c = want.get(id);
      if (!c || id === path) continue;
      const v = w * sim;
      target.set(id, p.content.agg === "sum" ? (target.get(id) ?? 0) + v : Math.max(target.get(id) ?? 0, v));
      if (a > 0 && sim >= p.knownSim && Math.abs(c.published - t) <= p.knownDays * day) known.add(id);
    }
  }
  for (const c of unread) {
    const v = (pos.get(c.path) ?? 0) - seeds.negCoef * (neg.get(c.path) ?? 0);
    if (v > 0) scores.set(c.path, v);
  }
  return { scores: scaled(scores), known };
}

/** ネットワークの近さと、語の重みで直接比べた近さを合わせる（0〜1） */
function fuseInterest(
  unread: RankArticle[],
  graph: Map<string, number>,
  seeds: Seeds,
  ctx: RankContext,
  p: RankParams,
): Map<string, number> & { known: Set<string> } {
  const { scores, known } = p.content.fuse === "none" && p.known === 1 ? { scores: new Map<string, number>(), known: new Set<string>() } : contentInterest(unread, seeds, ctx, p);
  const out = Object.assign(new Map<string, number>(), { known });
  if (p.content.fuse === "none" || !scores.size) {
    for (const [k, v] of graph) out.set(k, v);
    return out;
  }
  if (p.content.fuse === "mix") {
    // 記事への行動の分だけを、直接比べた近さに置き換える（タグとノートの分はネットワークのまま）
    const s = seeds.actionShare;
    for (const a of unread) out.set(a.path, (1 - s) * (graph.get(a.path) ?? 0) + s * (scores.get(a.path) ?? 0));
    return out;
  }
  // RRF（Cormack ほか 2009）：それぞれの順位 r について 1/(k + r) を足す。どちらでも 1 位なら 1
  const k = p.content.rrfK;
  const rrf = new Map<string, number>();
  for (const m of [graph, scores]) {
    [...m].filter(([, v]) => v > 0).sort((x, y) => y[1] - x[1]).forEach(([id], r) => rrf.set(id, (rrf.get(id) ?? 0) + 1 / (k + r + 1)));
  }
  for (const [id, v] of rrf) out.set(id, Math.min(1, (v * (k + 1)) / 2));
  return out;
}

const MMR_LIMIT = 150;
/** 同じフィードの記事どうしに足す類似度 */
const SAME_FEED = 0.35;

/**
 * スライド窓つき DPP の貪欲法で次の1件を選ぶ。
 * 窓の記事の組 W に候補 i を足したときの log det の増え方は、log q_i² + log(1 − s_iᵀ K_W⁻¹ s_i)。
 * 後ろの項は、候補の特徴のうち窓の記事で説明できない残り（0〜1）。窓の記事のどれとも似ていなければ 1、
 * どれかとそっくりなら 0 に近づく。q は関連度で、比重 lambda で関連度と多様さを混ぜる（Chen ほか 2018 の θ と同じ）。
 */
export function dppPick<T>(candidates: Iterable<T>, window: T[], relevance: (x: T) => number, sim: (a: T, b: T) => number, lambda: number): T | null {
  const w = window.length;
  // 窓の核行列のコレスキー分解（数値の安定のため、対角にわずかに足す）
  const L: number[][] = [];
  for (let r = 0; r < w; r++) {
    L.push(new Array<number>(w).fill(0));
    for (let c = 0; c <= r; c++) {
      let s = sim(window[r]!, window[c]!) + (r === c ? 1e-6 : 0);
      for (let k = 0; k < c; k++) s -= L[r]![k]! * L[c]![k]!;
      L[r]![c] = r === c ? Math.sqrt(Math.max(s, 1e-9)) : s / L[c]![c]!;
    }
  }
  let pick: T | null = null;
  let best = -Infinity;
  const y = new Array<number>(w).fill(0);
  for (const x of candidates) {
    // L y = s を解き、残り = 1 − |y|²
    let norm = 0;
    for (let r = 0; r < w; r++) {
      let s = sim(x, window[r]!);
      for (let k = 0; k < r; k++) s -= L[r]![k]! * y[k]!;
      y[r] = s / L[r]![r]!;
      norm += y[r]! * y[r]!;
    }
    const residual = Math.max(1e-6, 1 - norm);
    const gain = lambda * relevance(x) + (1 - lambda) * Math.log(residual);
    if (gain > best) {
      best = gain;
      pick = x;
    }
  }
  return pick;
}

function jaccard(a: Set<string>, b: Set<string>): number {
  if (!a.size || !b.size) return 0;
  let inter = 0;
  for (const x of a) if (b.has(x)) inter++;
  return inter / (a.size + b.size - inter);
}

/**
 * 並べる順を決める。未読を先に、似た記事が続かないよう MMR で貪欲に選び、
 * 一定の間隔で関心の外側の記事を差しはさむ。既読は後ろに新しい順で置く。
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
  // DPP の核：対角が 1 の半正定値行列になるよう、Jaccard（Tanimoto 核）と「同じフィード」（ブロック行列）の和を割る
  const similarity = (a: RankArticle, b: RankArticle) =>
    a === b ? 1 : (jaccard(featOf(a.path), featOf(b.path)) + (a.subId === b.subId ? SAME_FEED : 0)) / (1 + SAME_FEED);

  const chosen: RankArticle[] = [];
  while (remaining.size) {
    const pos = chosen.length + 1;
    let pick: RankArticle | null = null;
    // 探索の枠：関心の外側（近さ 0.25 未満）で、鮮度とフィードの点が最も高いもの
    if (p.exploreEvery > 0 && pos % p.exploreEvery === 0) {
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
    if (!pick && p.diversity === "dpp") {
      pick = dppPick(remaining.values(), chosen.slice(-p.window), (x) => scoreOf(x.path) / top, (x, y) => similarity(x, y), p.lambda);
    }
    if (!pick) {
      const recent = chosen.slice(-p.window);
      let best = -Infinity;
      for (const a of remaining.values()) {
        let sim = 0;
        for (const b of recent) {
          const s = jaccard(featOf(a.path), featOf(b.path)) + (a.subId === b.subId ? SAME_FEED : 0);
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
