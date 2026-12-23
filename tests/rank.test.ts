import { describe, expect, it } from "vitest";
import { RelatedEngine } from "../src/related/engine";
import { baseLevel, buildSeeds, dppPick, eventWeight, feedAffinity, orderArticles, scoreArticles, DEFAULT_PARAMS, type RankArticle, type RankContext } from "../src/rank/rank";

const H = 3600_000;
const NOW = Date.UTC(2026, 11, 13, 12);

/** 記事とノートを入れたエンジンと、並べ替えの文脈を作る */
function setup(over: Partial<RankContext> = {}) {
  const e = new RelatedEngine();
  const add = (id: string, kind: "article" | "note", title: string, text: string) => e.upsert({ id, kind, title, text, lang: "en" });
  // 関心の中心：睡眠と記憶
  add("note-sleep", "note", "Sleep log", "sleep memory hippocampus consolidation dreams");
  add("note-study", "note", "Study plan", "memory flashcards spaced repetition sleep");
  add("a-sleep1", "article", "Sleep boosts memory", "sleep memory hippocampus consolidation study");
  add("a-sleep2", "article", "Dreams and memory", "dreams sleep memory consolidation night");
  add("a-sleep3", "article", "Napping and memory", "nap sleep memory hippocampus afternoon");
  // 関心の外
  add("a-car1", "article", "Electric cars", "battery electric cars charging range");
  add("a-car2", "article", "Car batteries", "battery cars charging lithium range");
  add("a-cook", "article", "Bread baking", "bread flour yeast oven baking");
  const ctx: RankContext = {
    now: NOW,
    spread: (s) => e.spread(s),
    baseline: (p) => e.baseline(p),
    features: (p) => e.features(p),
    seedNodes: (p) => (e.hasDoc(p) ? [`d:${p}`] : []),
    tagSeeds: new Map(),
    noteUses: new Map([["note-sleep", [NOW - 2 * H]], ["note-study", [NOW - 30 * H]]]),
    interactions: [],
    impressions: {},
    feedStats: new Map(),
    feedGapHours: new Map(),
    ...over,
  };
  return { e, ctx };
}

const art = (path: string, ageH: number, subId = "f1", read = false): RankArticle => ({ path, subId, published: NOW - ageH * H, read });

describe("ranking", () => {
  it("decays activation as a power of time (ACT-R)", () => {
    const recent = baseLevel([{ t: NOW - 1 * H, w: 1 }], NOW);
    const old = baseLevel([{ t: NOW - 100 * H, w: 1 }], NOW);
    const often = baseLevel([{ t: NOW - 100 * H, w: 1 }, { t: NOW - 90 * H, w: 1 }, { t: NOW - 80 * H, w: 1 }], NOW);
    expect(recent).toBeGreaterThan(old);
    expect(often).toBeGreaterThan(old);
  });

  it("puts articles near recent notes first", () => {
    const { ctx } = setup();
    const list = [art("a-car1", 1), art("a-sleep1", 5), art("a-cook", 1)];
    const scores = scoreArticles(list, ctx);
    expect(scores.get("a-sleep1")!.score).toBeGreaterThan(scores.get("a-car1")!.score);
    expect(scores.get("a-sleep1")!.interest).toBeCloseTo(1);
  });

  it("learns from opened and from disliked articles", () => {
    const base = setup({ noteUses: new Map() }).ctx;
    const liked = { ...base, interactions: [{ p: "a-car1", f: "f1", k: "read" as const, t: NOW - H }] };
    const s1 = scoreArticles([art("a-car2", 3), art("a-sleep2", 3)], liked);
    expect(s1.get("a-car2")!.score).toBeGreaterThan(s1.get("a-sleep2")!.score);
    // Bad を付けた記事に似たものは下がる
    const mixed = {
      ...base,
      interactions: [
        { p: "a-sleep1", f: "f1", k: "read" as const, t: NOW - H },
        { p: "a-car1", f: "f1", k: "bad" as const, t: NOW - H },
      ],
    };
    const s2 = scoreArticles([art("a-car2", 3), art("a-sleep2", 3)], mixed);
    expect(s2.get("a-car2")!.interest).toBeLessThan(s2.get("a-sleep2")!.interest);
  });

  it("learns from Good and Bad, counting only the last rating of an article", () => {
    const base = setup({ noteUses: new Map() }).ctx;
    const ev = (p: string, k: "good" | "bad" | "unrate" | "save" | "read", h: number) => ({ p, f: "f1", k, t: NOW - h * H });
    // Bad はすぐ閉じたより強い否定：読んだ記事が1本あっても、Bad の話題は下がる
    const bad = { ...base, interactions: [ev("a-sleep1", "read", 3), ev("a-car1", "bad", 1)] };
    const s1 = scoreArticles([art("a-car2", 3), art("a-sleep2", 3)], bad);
    expect(s1.get("a-car2")!.interest).toBeLessThan(s1.get("a-sleep2")!.interest);
    expect(buildSeeds(bad, DEFAULT_PARAMS).negCoef).toBeGreaterThan(buildSeeds({ ...base, interactions: [ev("a-sleep1", "read", 3), { ...ev("a-car1", "read", 1), k: "bounce" as const }] }, DEFAULT_PARAMS).negCoef);
    // Bad を取り消すと、否定は残らない
    const undone = { ...base, interactions: [ev("a-car1", "bad", 2), ev("a-car1", "unrate", 1)] };
    expect(buildSeeds(undone, DEFAULT_PARAMS).neg.size).toBe(0);
    // Bad から Good に付け直すと、Good だけが数えられる
    const changed = { ...base, interactions: [ev("a-car1", "bad", 2), ev("a-car1", "good", 1)] };
    const seeds = buildSeeds(changed, DEFAULT_PARAMS);
    expect(seeds.neg.size).toBe(0);
    expect(seeds.pos.size).toBeGreaterThan(0);
  });

  it("counts a save like Good, but not once the article is rated Bad", () => {
    const base = setup({ noteUses: new Map() }).ctx;
    const ev = (k: "save" | "bad", h: number) => ({ p: "a-car1", f: "f1", k, t: NOW - h * H });
    expect(buildSeeds({ ...base, interactions: [ev("save", 1)] }, DEFAULT_PARAMS).pos.size).toBeGreaterThan(0);
    // 保存したあと Bad：保存の分は数えず、否定だけが残る
    const seeds = buildSeeds({ ...base, interactions: [ev("save", 2), ev("bad", 1)] }, DEFAULT_PARAMS);
    expect(seeds.pos.size).toBe(0);
    expect(seeds.neg.size).toBeGreaterThan(0);
  });

  it("lets one Bad weigh less the more positive evidence there is", () => {
    const base = setup({ noteUses: new Map() }).ctx;
    const bad = { p: "a-sleep1", f: "f1", k: "bad" as const, t: NOW - H };
    const opens = (hours: number[]) => ["a-car1", "a-car2"].flatMap((p) => hours.map((h) => ({ p, f: "f1", k: "open" as const, t: NOW - h * H })));
    const coef = (hours: number[]) => buildSeeds({ ...base, interactions: [...opens(hours), bad] }, DEFAULT_PARAMS).negCoef;
    expect(coef([1, 2, 3])).toBeGreaterThan(0);
    expect(coef([1, 2, 3])).toBeLessThan(coef([1]));
  });

  it("shrinks thin evidence: one read does not outweigh the interest tags", () => {
    const { e, ctx: base } = setup({ noteUses: new Map() });
    const tag = e.termNodes("hippocampus", null);
    expect(tag.length).toBeGreaterThan(0);
    const ctx = { ...base, tagSeeds: new Map(tag.map((n) => [n, 1])), interactions: [{ p: "a-car1", f: "f1", k: "open" as const, t: NOW - 48 * H }] };
    const s = scoreArticles([art("a-car2", 3), art("a-sleep3", 3)], ctx);
    expect(s.get("a-sleep3")!.score).toBeGreaterThan(s.get("a-car2")!.score);
  });

  it("keeps learned interest after the article itself is deleted", () => {
    const { e, ctx: base } = setup({ noteUses: new Map() });
    e.upsert({ id: "a-car3", kind: "article", title: "Charging networks", text: "battery cars charging stations range", lang: "en" });
    const snapshot = e.specificFeatures("a-car1", 8);
    expect(snapshot.length).toBeGreaterThan(0);
    e.remove("a-car1");
    const ctx = {
      ...base,
      seedNodes: (p: string) => (e.hasDoc(p) ? [`d:${p}`] : e.existing(p === "a-car1" ? snapshot : [])),
      interactions: [{ p: "a-car1", f: "f1", k: "read" as const, t: NOW - H }],
    };
    const s = scoreArticles([art("a-car2", 3), art("a-sleep2", 3)], ctx);
    expect(s.get("a-car2")!.score).toBeGreaterThan(s.get("a-sleep2")!.score);
  });

  it("does not use reading time, not even in records of earlier versions", () => {
    const ev = (k: "open" | "read" | "bounce", s?: 1) => eventWeight({ p: "x", f: "f", k, t: 0, ...(s ? { s } : {}) });
    expect(ev("read")).toBe(ev("open"));
    expect(ev("bounce")).toBe(0);
    // 1列表示で流れてきただけの記事
    expect(ev("read", 1)).toBe(0);
    expect(ev("open", 1)).toBe(0);
  });

  it("weights opens lower in the list more (position bias), up to a cap", () => {
    const ev = (r: number) => eventWeight({ p: "x", f: "f", k: "open", t: 0, r });
    expect(ev(0)).toBe(1);
    expect(ev(1)).toBeGreaterThan(1);
    expect(ev(50)).toBe(2);
  });

  it("estimates feeds from what was seen, and stays neutral without data", () => {
    const { ctx } = setup();
    const none = feedAffinity(["a", "b"], ctx, DEFAULT_PARAMS);
    expect(none.get("a")).toBeCloseTo(1);
    const stats = new Map([["liked", { shown: 20, opened: 10 }], ["ignored", { shown: 20, opened: 0 }]]);
    const aff = feedAffinity(["liked", "ignored", "new"], { ...ctx, feedStats: stats }, DEFAULT_PARAMS);
    expect(aff.get("liked")!).toBeGreaterThan(aff.get("new")!);
    expect(aff.get("new")!).toBeGreaterThan(aff.get("ignored")!);
  });

  it("lowers a feed whose articles were rated Bad, and restores it when the rating is undone", () => {
    const { ctx } = setup({ noteUses: new Map() });
    const ev = (p: string, f: string, k: "bad" | "unrate", h: number) => ({ p, f, k, t: NOW - h * H });
    const bad = feedAffinity(["a", "b"], { ...ctx, interactions: [ev("x1", "a", "bad", 2), ev("x2", "a", "bad", 1)] }, DEFAULT_PARAMS);
    expect(bad.get("a")!).toBeLessThan(bad.get("b")!);
    const undone = feedAffinity(["a", "b"], { ...ctx, interactions: [ev("x1", "a", "bad", 2), ev("x1", "a", "unrate", 1)] }, DEFAULT_PARAMS);
    expect(undone.get("a")!).toBeCloseTo(undone.get("b")!);
  });

  it("lets articles from slow feeds stay fresh longer", () => {
    const { ctx } = setup();
    const withGap = { ...ctx, feedGapHours: new Map([["weekly", 168], ["hourly", 1]]) };
    const s = scoreArticles([art("a-sleep1", 72, "weekly"), art("a-sleep2", 72, "hourly")], withGap);
    expect(s.get("a-sleep1")!.fresh).toBeGreaterThan(s.get("a-sleep2")!.fresh);
  });

  it("prefers fresh articles and fades ones seen without opening", () => {
    const { ctx } = setup();
    const s = scoreArticles([art("a-sleep1", 1), art("a-sleep3", 72)], ctx);
    expect(s.get("a-sleep1")!.fresh).toBeGreaterThan(s.get("a-sleep3")!.fresh);
    const seen = scoreArticles([art("a-sleep1", 1)], { ...ctx, impressions: { "a-sleep1": 3 } });
    expect(seen.get("a-sleep1")!.score).toBeLessThan(s.get("a-sleep1")!.score);
  });

  it("orders unread first, avoids runs of the same topic, and leaves room for the unexpected", () => {
    const { ctx } = setup();
    const list = [art("a-sleep1", 2), art("a-sleep2", 2), art("a-sleep3", 2), art("a-car1", 2, "f2"), art("a-cook", 2, "f3"), art("a-car2", 1, "f2", true)];
    const order = orderArticles(list, scoreArticles(list, ctx), ctx, { ...DEFAULT_PARAMS, exploreEvery: 3 });
    expect(order[0]?.startsWith("a-sleep")).toBe(true);
    // 3件目は関心の外側の枠
    expect(["a-car1", "a-cook"]).toContain(order[2]);
    // 既読は最後
    expect(order[order.length - 1]).toBe("a-car2");
  });
});

describe("DPP with a sliding window", () => {
  // 特徴の集合どうしの Jaccard を類似度にする
  const feats: Record<string, string[]> = {
    a: ["x", "y", "z"],
    dup: ["x", "y", "z"],
    near: ["x", "y", "w"],
    other: ["p", "q", "r"],
  };
  const sim = (u: string, v: string) => {
    if (u === v) return 1;
    const A = new Set(feats[u]), B = new Set(feats[v]);
    const inter = [...A].filter((x) => B.has(x)).length;
    return inter / (A.size + B.size - inter);
  };
  it("keeps a near-duplicate away even when it is the most relevant", () => {
    const rel: Record<string, number> = { dup: 1, near: 0.9, other: 0.8 };
    expect(dppPick(["dup", "near", "other"], ["a"], (x) => rel[x] ?? 0, sim, 0.72)).toBe("other");
  });
  it("picks by relevance alone when the window is empty or lambda is 1", () => {
    const rel: Record<string, number> = { dup: 1, near: 0.9, other: 0.8 };
    expect(dppPick(["near", "dup", "other"], [], (x) => rel[x] ?? 0, sim, 0.72)).toBe("dup");
    expect(dppPick(["near", "dup", "other"], ["a"], (x) => rel[x] ?? 0, sim, 1)).toBe("dup");
  });
  it("orders a column with dpp and keeps every article", () => {
    const list = [0, 1, 2, 3, 4, 5].map((i) => ({ path: `p${i}`, subId: i % 2 ? "f1" : "f2", published: i, read: false }));
    const ctx2 = { features: (p: string) => new Set([p.slice(0, 1), p]) } as unknown as RankContext;
    const scores = new Map(list.map((a, i) => [a.path, { path: a.path, score: 1 - i / 10, interest: 1, fresh: 1 }]));
    const order = orderArticles(list, scores, ctx2, { ...DEFAULT_PARAMS, diversity: "dpp", exploreEvery: 0 });
    expect([...order].sort()).toEqual(list.map((a) => a.path).sort());
    expect(order[0]).toBe("p0");
  });
});
