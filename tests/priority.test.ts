import { describe, expect, it } from "vitest";
import { languageOrder, rankedLanguages, suggestFeeds, tagQuotas, tagWeight, type CatalogFeed } from "../src/catalog/catalog";
import { moveItem } from "../src/view/ranked-list";
import { leadFromWeights } from "../src/catalog/priority";

const feed = (id: string, lang: string, tags: string[]): CatalogFeed => ({
  id, url: `https://${id}.example/feed`, title: id, lang, kind: "article", tags, fulltext: "feed", status: "active",
});

describe("languages in order of priority", () => {
  it("weights languages by their place in the list", () => {
    // 既定の配分は 51:49、スライダーの 67 なら 2:1 に近く、90 なら 9:1
    const share = (lead: number) => {
      const w = rankedLanguages(["ja", "en"], lead).map((l) => l.weight);
      return Math.round((100 * w[0]!) / (w[0]! + w[1]!));
    };
    expect(share(51)).toBe(51);
    expect(share(67)).toBe(67);
    expect(share(90)).toBe(90);
    // 範囲の外は端にそろえる（50 では順位が意味を失うので 51 から）
    expect(share(50)).toBe(51);
    expect(share(99)).toBe(90);
    expect(rankedLanguages(["ja", "en", "ja"]).map((l) => l.lang)).toEqual(["ja", "en"]);
  });
  it("estimates the balance from 0.9 weights", () => {
    expect(leadFromWeights([60, 40])).toBe(60);
    expect(leadFromWeights([100, 50])).toBe(67);
    expect(leadFromWeights([50, 50])).toBe(51);
    expect(leadFromWeights([100])).toBeNull();
  });
  it("moves 0.9 settings (sliders) to a list ordered by weight", () => {
    expect(languageOrder([{ lang: "en", weight: 40 }, { lang: "ja", weight: 60 }])).toEqual(["ja", "en"]);
    // 同じ比重なら並んでいた順、比重 0 は外す
    expect(languageOrder([{ lang: "en", weight: 50 }, { lang: "ko", weight: 0 }, { lang: "ja", weight: 50 }])).toEqual(["en", "ja"]);
    expect(languageOrder(["ja", "en"])).toEqual(["ja", "en"]);
    expect(languageOrder(undefined)).toEqual([]);
  });
  it("gives the first language more of the catalog picks", () => {
    const feeds = [0, 1, 2, 3, 4, 5].flatMap((i) => [feed(`ja${i}`, "ja", ["machine-learning"]), feed(`en${i}`, "en", ["machine-learning"])]);
    const pick = (languages: string[]) => suggestFeeds({ version: "t", feeds }, ["machine learning"], { languages, languageLead: 67, limit: 6 }).map((s) => s.feed.lang);
    expect(pick(["ja", "en"]).filter((l) => l === "ja").length).toBe(4);
    expect(pick(["en", "ja"]).filter((l) => l === "en").length).toBe(4);
  });
});

describe("tags in order of priority", () => {
  it("weights earlier tags more, gently", () => {
    expect(tagWeight(0)).toBe(1);
    expect(tagWeight(1)).toBeLessThan(1);
    expect(tagWeight(8)).toBeCloseTo(1 / 3);
  });
  it("puts feeds for the first tag first", () => {
    const feeds = [feed("ml", "en", ["machine-learning"]), feed("games", "en", ["board-games"])];
    const top = (tags: string[]) => suggestFeeds({ version: "t", feeds }, tags, { languages: ["en"], limit: 2 })[0]?.feed.id;
    expect(top(["machine learning", "board games"])).toBe("ml");
    expect(top(["board games", "machine learning"])).toBe("games");
  });
});

describe("reordering", () => {
  it("moves an item to a new place", () => {
    expect(moveItem(["a", "b", "c"], 0, 2)).toEqual(["b", "c", "a"]);
    expect(moveItem(["a", "b", "c"], 2, 0)).toEqual(["c", "a", "b"]);
    expect(moveItem(["a", "b", "c"], 1, 1)).toEqual(["a", "b", "c"]);
  });
});

describe("auto-subscribe counts by tag priority", () => {
  it("keeps the total and gives earlier tags more", () => {
    expect(tagQuotas(3, 3)).toEqual([4, 3, 2]);
    expect(tagQuotas(1, 3)).toEqual([3]);
    expect(tagQuotas(0, 3)).toEqual([]);
    for (const n of [2, 5, 12]) {
      const q = tagQuotas(n, 3);
      expect(q.reduce((a, x) => a + x, 0)).toBe(n * 3);
      expect(Math.min(...q)).toBeGreaterThanOrEqual(1);
      for (let i = 1; i < q.length; i++) expect(q[i]).toBeLessThanOrEqual(q[i - 1]!);
    }
  });
});
