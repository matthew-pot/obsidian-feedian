import { describe, expect, it } from "vitest";
import { SimilarIndex, type ArticleInput } from "../src/related/similar";
import { DEFAULT_PARAMS, scoreArticles, type RankArticle, type RankContext } from "../src/rank/rank";

const H = 3600_000;
const NOW = Date.UTC(2026, 5, 10, 12);
const filler: ArticleInput[] = ["bread oven flour", "violin concerto orchestra", "glacier hiking trail", "chess opening theory", "tomato garden soil", "marathon training shoes", "pottery kiln glaze", "sailing regatta harbor"].map((t, i) => ({
  id: `f${i}`,
  title: t,
  body: `${t} explained for a general audience, with several examples about ${t}.`,
  lang: "en",
  feed: `feed${i}`,
  published: NOW - 40 * H,
}));
const docs: ArticleInput[] = [
  ...filler,
  { id: "liked", title: "Comet Zephyr brightens near the Sun", body: "Astronomers say Comet Zephyr is brightening faster than expected near perihelion. The comet tail grew overnight.", lang: "en", feed: "sky", published: NOW - 30 * H },
  { id: "same-event", title: "Comet Zephyr brightens as it nears perihelion", body: "Comet Zephyr is brightening near perihelion, astronomers say. Its tail grew overnight.", lang: "en", feed: "news", published: NOW - 20 * H },
  { id: "topic", title: "Telescope tips for watching a comet tail", body: "A small telescope shows a comet tail and coma. Astronomers suggest dark skies after sunset.", lang: "en", feed: "guide", published: NOW - 20 * H },
  { id: "other", title: "New chess opening theory for beginners", body: "The opening theory explained with examples for club players and beginners.", lang: "en", feed: "games", published: NOW - 20 * H },
];

function setup(index: SimilarIndex, over: Partial<RankContext> = {}): RankContext {
  return {
    now: NOW,
    // ネットワークは空にして、直接比べた近さだけを見る
    spread: () => new Map(),
    baseline: () => 1,
    features: () => new Set(),
    seedNodes: () => [],
    vector: (p) => index.vector(p),
    match: (v) => index.match(v),
    tagSeeds: new Map(),
    noteUses: new Map(),
    interactions: [{ p: "liked", f: "sky", k: "good", t: NOW - 25 * H }],
    impressions: {},
    feedStats: new Map(),
    feedGapHours: new Map(),
    ...over,
  };
}
const build = (list = docs) => {
  const x = new SimilarIndex();
  for (const d of list) x.upsert(d);
  return x;
};
const articles = (ids: string[]): RankArticle[] => ids.map((id) => ({ path: id, subId: id, published: NOW - 20 * H, read: false }));

describe("similarity index for ranking", () => {
  it("gives a weight vector that finds the article itself and its subject", () => {
    const x = build();
    const v = x.vector("liked", 10);
    expect(v.length).toBeGreaterThan(0);
    expect(v.length).toBeLessThanOrEqual(10);
    const m = x.match(v);
    expect(m.get("liked")).toBeGreaterThan(0.5);
    expect(m.get("topic") ?? 0).toBeGreaterThan(m.get("other") ?? 0);
  });
});

describe("content interest in the order", () => {
  it("ranks the subject of a Good article above unrelated ones, without the network", () => {
    const x = build();
    const s = scoreArticles(articles(["topic", "other"]), setup(x));
    expect(s.get("topic")!.interest).toBeGreaterThan(s.get("other")!.interest);
  });

  it("lowers an article that reports the same event as one already read (known), not the subject itself", () => {
    const x = build();
    const list = articles(["same-event", "topic", "other"]);
    const on = scoreArticles(list, setup(x));
    const off = scoreArticles(list, setup(x), { ...DEFAULT_PARAMS, known: 1 });
    expect(on.get("same-event")!.score).toBeCloseTo(off.get("same-event")!.score * DEFAULT_PARAMS.known);
    expect(on.get("topic")!.score).toBeCloseTo(off.get("topic")!.score);
  });

  it("keeps using a Good article after it is deleted, through its stored weights", () => {
    const full = build();
    const stored = full.vector("liked", 24);
    const x = build(docs.filter((d) => d.id !== "liked"));
    const s = scoreArticles(articles(["topic", "other"]), setup(x, { vector: (p) => (p === "liked" ? stored : x.vector(p)) }));
    expect(s.get("topic")!.interest).toBeGreaterThan(s.get("other")!.interest);
  });

  it("can be switched off", () => {
    const x = build();
    const s = scoreArticles(articles(["topic", "other"]), setup(x), { ...DEFAULT_PARAMS, content: { ...DEFAULT_PARAMS.content, fuse: "none" }, known: 1 });
    expect(s.get("topic")!.interest).toBe(0);
  });
});
