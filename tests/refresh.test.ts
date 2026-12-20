import { describe, expect, it } from "vitest";
import { isDue, waitUntil, TICK_MS } from "../src/refresh";

const MIN = 60_000;

describe("isDue", () => {
  it("keeps the chosen interval although the timer drifts a little", () => {
    for (const every of [1, 2, 3, 60]) {
      const runs: number[] = [];
      let last: number | undefined;
      for (let i = 0; i <= every * 3; i++) {
        const now = 1_000_000 + i * TICK_MS + (i % 2 ? 0 : 40);
        if (!isDue(last, every, now)) continue;
        runs.push(i);
        last = now;
      }
      expect(runs).toEqual([0, every, every * 2, every * 3]);
    }
  });
  it("is due when never fetched, and always for a refresh by hand", () => {
    expect(isDue(undefined, 60, 1)).toBe(true);
    expect(isDue(1000, 0, 1000)).toBe(true);
    expect(isDue(1000, 1, 1000 + MIN / 2)).toBe(false);
  });
});

describe("waitUntil", () => {
  it("doubles the wait up to an hour", () => {
    expect([1, 2, 3, 5, 6, 50].map((n) => waitUntil(n, 0) / MIN)).toEqual([2, 4, 8, 32, 60, 60]);
  });
  it("follows the time the server gives, within a minute and an hour", () => {
    expect(waitUntil(1, 0, 9 * MIN)).toBe(9 * MIN);
    expect(waitUntil(1, 10 * MIN, 0)).toBe(11 * MIN);
    expect(waitUntil(1, 0, 600 * MIN)).toBe(60 * MIN);
  });
});
