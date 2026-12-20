// X の API の費用の見積もりと、月の上限。
// X は請求額を教えないので、応答に入っていたものの数から計算する（2026 年末の料金）。実際の請求とは少しずれる。
// 月と日は、X の二重課金の判定と同じく UTC で区切る。

/** data.json に残す、今月の見積もり */
export interface XSpend {
  /** "2026-12" の形 */
  month: string;
  usd: number;
  /** 上限に達したことを知らせたときの上限の額。同じ額では二度知らせない */
  told?: number;
}

const POST = 0.005;
const MEDIA = 0.005;
const USER = 0.01;
const LIST = 0.005;

const idOf = (v: unknown, key = "id"): string => {
  const id = v && typeof v === "object" ? (v as Record<string, unknown>)[key] : undefined;
  return typeof id === "string" ? id : "";
};

/** 1回の応答で課金されるもの：種類と id の組と、その値段 */
export function billedItems(url: string, json: unknown): [key: string, usd: number][] {
  const body = (json ?? {}) as { data?: unknown; includes?: { media?: unknown[]; users?: unknown[] } };
  const data = Array.isArray(body.data) ? (body.data as unknown[]) : body.data ? [body.data] : [];
  const path = new URL(url).pathname;
  const [kind, usd] = /\/(tweets|reverse_chronological)$/.test(path) ? (["post", POST] as const) : /\/lists\/[^/]+$/.test(path) ? (["list", LIST] as const) : (["user", USER] as const);
  return [
    ...data.map((d): [string, number] => [`${kind}:${idOf(d)}`, usd]),
    ...(body.includes?.media ?? []).map((m): [string, number] => [`media:${idOf(m, "media_key")}`, MEDIA]),
    ...(body.includes?.users ?? []).map((u): [string, number] => [`user:${idOf(u)}`, USER]),
  ];
}

/** 今月の費用を数える */
export class XMeter {
  private day = "";
  /** 今日もう数えたもの（X は同じ日に同じものへ二重に課金しない）。再起動すると忘れるので、その分は少し多めに数える */
  private today = new Set<string>();

  constructor(private readonly store: { xSpend?: XSpend }) {}

  private current(now: number): XSpend {
    const month = new Date(now).toISOString().slice(0, 7);
    if (this.store.xSpend?.month !== month) this.store.xSpend = { month, usd: 0 };
    return this.store.xSpend;
  }

  usd(now: number): number {
    return this.current(now).usd;
  }

  add(url: string, json: unknown, now: number): void {
    const day = new Date(now).toISOString().slice(0, 10);
    if (day !== this.day) {
      this.day = day;
      this.today.clear();
    }
    const spend = this.current(now);
    for (const [key, usd] of billedItems(url, json)) {
      if (this.today.has(key)) continue;
      this.today.add(key);
      spend.usd += usd;
    }
  }

  /** 上限に達したか。limit が 0 なら上限なし */
  reached(limit: number, now: number): boolean {
    return limit > 0 && this.usd(now) >= limit;
  }

  /** 上限に達したことを、まだ知らせていなければ true（知らせたことにする） */
  shouldTell(limit: number, now: number): boolean {
    if (!this.reached(limit, now)) return false;
    const spend = this.current(now);
    if (spend.told === limit) return false;
    spend.told = limit;
    return true;
  }
}
