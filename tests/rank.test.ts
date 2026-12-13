import { describe, expect, it } from "vitest";
import { RelatedEngine } from "../src/related/engine";
import { baseLevel, orderArticles, scoreArticles, DEFAULT_PARAMS, type RankArticle, type RankContext } from "../src/rank/rank";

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
    features: (p) => e.features(p),
    tagSeeds: new Map(),
    noteUses: new Map([["note-sleep", [NOW - 2 * H]], ["note-study", [NOW - 30 * H]]]),
    interactions: [],
    impressions: {},
    ingested: new Map(),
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

  it("learns from reading and from bouncing", () => {
    const base = setup({ noteUses: new Map() }).ctx;
    const liked = { ...base, interactions: [{ p: "a-car1", f: "f1", k: "read" as const, t: NOW - H }] };
    const s1 = scoreArticles([art("a-car2", 3), art("a-sleep2", 3)], liked);
    expect(s1.get("a-car2")!.score).toBeGreaterThan(s1.get("a-sleep2")!.score);
    // すぐ閉じた記事に似たものは下がる
    const mixed = {
      ...base,
      interactions: [
        { p: "a-sleep1", f: "f1", k: "read" as const, t: NOW - H },
        { p: "a-car1", f: "f1", k: "bounce" as const, t: NOW - H },
      ],
    };
    const s2 = scoreArticles([art("a-car2", 3), art("a-sleep2", 3)], mixed);
    expect(s2.get("a-car2")!.interest).toBeLessThan(0.2);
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
    const order = orderArticles(list, scoreArticles(list, ctx), ctx, { ...DEFAULT_PARAMS, serendipityEvery: 3 });
    expect(order[0]!.startsWith("a-sleep")).toBe(true);
    // 3件目は関心の外側の枠
    expect(["a-car1", "a-cook"]).toContain(order[2]);
    // 既読は最後
    expect(order[order.length - 1]).toBe("a-car2");
  });
});
