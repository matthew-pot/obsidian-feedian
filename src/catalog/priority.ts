// 並べた順（序数）を優先順位として使うための重み。言語・国・地域・タグで共通。

/**
 * 序数（並べた順）の優先順位から重みを作る。言語・国・地域・タグで共通。
 * 統計力学のボルツマン重み exp(−β·E) で、順位のエネルギーを E = ln(順位) としたもの：重み = 順位^−β。
 * 順位しか分からないとき、平均の log 順位だけを制約にした最大エントロピー分布（Jaynes 1957）がこの形になる。
 * β は逆温度で、優先の厳しさ。β = 0 なら順位を無視して等しく、β が大きいほど1番目に集まる。下位が 0 になることはない。
 */
export const PRIORITY_BETA = {
  /** 国の上乗せと、国ごとに違う分野の配分（2か国なら 2:1） */
  regions: 1,
  /** タグは数が多くなりがちなので、ゆるやかに（1、0.71、0.58、0.5…、9番目で 1/3） */
  tags: 0.5,
} as const;

export function rankWeight(index: number, beta: number): number {
  return Math.pow(index + 1, -beta);
}

/**
 * 読む言語の配分は、利用者がスライダーで決める。値は「2言語のときの1番目の割合（%）」で持つ（人に分かる数で保存する）。
 * 51 ならほぼ均等（51:49）、90 なら1番目に集中（90:10）。並び順の意味は保つので、50（順位を無視）にはしない。
 * 既定の 67 は β = 1（1、1/2、1/3…）で、国・地域の配分（2:1）と同じ規則。0.9 の既定（比重 100 と 50）とも同じ。
 * 3言語以上でも同じ β を使う：β = log₂(割合 / (100 − 割合))。
 */
export const LANGUAGE_LEAD = { min: 51, max: 90, default: 67 } as const;

export function clampLead(lead: number): number {
  return Math.min(LANGUAGE_LEAD.max, Math.max(LANGUAGE_LEAD.min, Math.round(Number.isFinite(lead) ? lead : LANGUAGE_LEAD.default)));
}

export function betaFromLead(lead: number): number {
  const p = clampLead(lead) / 100;
  return Math.log2(p / (1 - p));
}

/**
 * 0.9 までの比重（大きい順）から、いちばん近い配分を見積もる。重み = 順位^−β に合わせ、
 * 2番目以降の各言語から求めた β の平均をとる（60 と 40 なら 60:40）。1言語なら null。
 */
export function leadFromWeights(weights: readonly number[]): number | null {
  const w = weights.filter((x) => x > 0);
  if (w.length < 2) return null;
  const betas = w.slice(1).map((x, i) => Math.log(w[0]! / x) / Math.log(i + 2));
  const beta = betas.reduce((a, b) => a + b, 0) / betas.length;
  const ratio = Math.pow(2, beta);
  return clampLead((100 * ratio) / (1 + ratio));
}
