// 自動の取得の間合い：いつ取りに行くか、断られたあとどれだけ待つか。

/** 見回りの周期。これより短い間隔にはならない */
export const TICK_MS = 60_000;
/** 見回りのタイマーは少し前後にずれる。間隔が見回りの周期と同じとき、ずれだけで1回ぶん飛ばさないための余裕 */
const SLACK_MS = 5_000;
/** 断られたあとに待つ時間の上限 */
const MAX_WAIT_MS = 60 * 60_000;

/** 前回の取得を始めた時刻から、間隔の分だけたったか */
export function isDue(lastStarted: number | undefined, everyMinutes: number, now: number): boolean {
  return !lastStarted || now - lastStarted >= everyMinutes * 60_000 - SLACK_MS;
}

/** 断られたあと、次に取りに行ってよい時刻。相手が時刻を示せばそれに従い、示さなければ続けて断られるたびに待つ時間を倍にする（2分、4分、…、60分） */
export function waitUntil(refusals: number, now: number, retryAt?: number): number {
  const wait = retryAt === undefined ? 2 ** Math.min(refusals, 10) * 60_000 : retryAt - now;
  return now + Math.min(MAX_WAIT_MS, Math.max(TICK_MS, wait));
}
