// カタログの確認で使う取得。一時的な失敗（429・5xx・接続の失敗・時間切れ）は、間をおいてやり直す。
// YouTube のフィードはよく 503 を返すが、少し待つと取れることが多い（2026-12 に確認）。
// 403・404 などはやり直さない（取得を拒んでいるか、無いものなので）。

const WAITS = [2000, 8000, 20000, 45000];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const transient = (status) => status === 429 || status >= 500;

/** fetch と同じ。一時的な失敗なら WAITS の間隔でやり直し、最後の応答（または誤り）を返す */
export async function fetchRetry(url, init = {}, waits = WAITS) {
  for (let i = 0; ; i++) {
    try {
      const r = await fetch(url, { ...init, signal: AbortSignal.timeout(20000) });
      if (!transient(r.status) || i >= waits.length) return r;
      // Retry-After（秒）があれば、30秒までは従う
      const after = Number(r.headers.get("retry-after"));
      await r.body?.cancel();
      await sleep(after > 0 ? Math.min(after * 1000, 30000) : waits[i]);
    } catch (e) {
      if (i >= waits.length) throw e;
      await sleep(waits[i]);
    }
  }
}
