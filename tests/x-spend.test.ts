import { describe, expect, it } from "vitest";
import { billedItems, XMeter, type XSpend } from "../src/feeds/x-spend";

const API = "https://api.x.com/2";
const HOME = `${API}/users/9/timelines/reverse_chronological?max_results=100`;
const at = (s: string) => Date.parse(s);
const posts = (n: number, from = 0) => ({ data: Array.from({ length: n }, (_, i) => ({ id: String(from + i) })) });

describe("billedItems", () => {
  const total = (url: string, json: unknown) => billedItems(url, json).reduce((s, [, usd]) => s + usd, 0);
  it("prices posts, media, users and lists", () => {
    expect(total(HOME, { ...posts(2), includes: { media: [{ media_key: "m" }] } })).toBeCloseTo(0.015);
    expect(total(`${API}/lists/7/tweets?max_results=1`, posts(1))).toBeCloseTo(0.005);
    expect(total(`${API}/users/7/tweets`, posts(1))).toBeCloseTo(0.005);
    expect(total(`${API}/users?ids=1%2C2`, posts(2))).toBeCloseTo(0.02);
    expect(total(`${API}/users/me`, { data: { id: "1" } })).toBeCloseTo(0.01);
    expect(total(`${API}/users/by/username/nasa`, { data: { id: "1" } })).toBeCloseTo(0.01);
    expect(total(`${API}/lists/7`, { data: { id: "7" } })).toBeCloseTo(0.005);
  });
  it("counts nothing when nothing was returned", () => {
    expect(billedItems(HOME, { meta: {} })).toEqual([]);
    expect(billedItems(HOME, null)).toEqual([]);
  });
});

describe("XMeter", () => {
  it("counts the same post once a day (UTC)", () => {
    const m = new XMeter({});
    m.add(HOME, posts(1), at("2026-12-21T10:00Z"));
    m.add(HOME, posts(1), at("2026-12-21T23:59Z"));
    expect(m.usd(at("2026-12-21T23:59Z"))).toBeCloseTo(0.005);
    m.add(HOME, posts(1), at("2026-12-22T00:01Z"));
    expect(m.usd(at("2026-12-22T00:01Z"))).toBeCloseTo(0.01);
  });
  it("stops at the limit, tells once for each limit, and starts again next month", () => {
    const store: { xSpend?: XSpend } = {};
    const m = new XMeter(store);
    const now = at("2026-12-21T10:00Z");
    m.add(HOME, posts(199), now);
    expect(m.reached(1, now)).toBe(false);
    m.add(HOME, posts(2, 199), now);
    expect(m.reached(1, now)).toBe(true);
    expect([m.shouldTell(1, now), m.shouldTell(1, now)]).toEqual([true, false]);
    expect(new XMeter(store).reached(1, now)).toBe(true);
    expect(m.reached(2, now)).toBe(false);
    expect(m.reached(0, now)).toBe(false);
    expect(m.reached(1, at("2027-01-01T00:00Z"))).toBe(false);
  });
});
