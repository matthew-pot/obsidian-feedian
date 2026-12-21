import { describe, expect, it } from "vitest";
import { suggestFeeds, type CatalogFeed } from "../src/catalog/catalog";
import real from "../catalog/feeds.json";
import searchOnly from "../catalog/search-only.json";

const feed = (id: string, region: string, tradition: string): CatalogFeed => ({
  id, url: `https://${id}.example/feed`, title: id, lang: "en", region, kind: "article", tags: ["religion"], fulltext: "feed", status: "active", tradition,
});

describe("religion feeds", () => {
  it("do not all come from one religion when their scores are close", () => {
    const catalog = {
      version: "t",
      feeds: [feed("c1", "", "christianity/catholic"), feed("c2", "", "christianity/catholic"), feed("c3", "", "christianity/evangelical"), feed("j", "", "judaism"), feed("b", "", "buddhism")],
    };
    const ids = suggestFeeds(catalog, ["religion"], { languages: ["en"], limit: 3 }).map((s) => s.feed.id);
    expect(ids).toEqual(["c1", "j", "b"]);
  });
  it("move to another branch before a second feed of the same one", () => {
    const catalog = { version: "t", feeds: [feed("c1", "", "christianity/catholic"), feed("c2", "", "christianity/catholic"), feed("e", "", "christianity/evangelical")] };
    const ids = suggestFeeds(catalog, ["religion"], { languages: ["en"], limit: 2 }).map((s) => s.feed.id);
    expect(ids).toEqual(["c1", "e"]);
  });
  it("keep the country weight within a religion", () => {
    const catalog = { version: "t", feeds: [feed("intl", "", "judaism"), feed("us1", "US", "christianity/catholic"), feed("us2", "US", "christianity/catholic")] };
    const ids = suggestFeeds(catalog, ["religion"], { languages: ["en"], limit: 2, regions: ["US"] }).map((s) => s.feed.id);
    expect(ids[0]).toBe("us1");
    expect(ids).toContain("intl");
  });
  it("start with news about all religions, then one feed per religion", () => {
    const catalog = { version: "t", feeds: [feed("c", "US", "christianity/catholic"), feed("n", "US", "nonreligious"), feed("i", "", "interfaith"), feed("i2", "", "interfaith"), feed("j", "", "judaism")] };
    const ids = suggestFeeds(catalog, ["religion"], { languages: ["en"], limit: 3, regions: ["US"] }).map((s) => s.feed.id);
    expect(ids[0]).toBe("i");
    expect(ids).not.toContain("i2");
  });
});

describe("religion feeds in the real catalog", () => {
  const religionOf = (s: { feed: CatalogFeed }) => (s.feed.tradition ?? "").split("/")[0];
  it("every feed in the topic says which religion it covers", () => {
    const feeds = (real as { feeds: CatalogFeed[] }).feeds.filter((f) => f.tags.includes("religion"));
    expect(feeds.length).toBeGreaterThan(10);
    for (const f of feeds) expect(f.tradition, f.url).toBeTruthy();
  });
  it("suggests three different religions in each English-speaking country", () => {
    for (const regions of [["US"], ["GB"], ["IN"], ["AU"], ["NG"], ["SG"]]) {
      const list = suggestFeeds(real as never, ["religion"], { languages: ["en"], limit: 3, regions });
      expect(list.length, regions[0]).toBe(3);
      expect(new Set(list.map(religionOf)).size, regions[0]).toBe(3);
    }
  });
  it("keeps state-run and official religious outlets to search", () => {
    const urls = new Set((real as { feeds: CatalogFeed[] }).feeds.map((f) => f.url));
    for (const f of (searchOnly as { feeds: CatalogFeed[] }).feeds.filter((x) => x.tags.includes("religion"))) expect(urls.has(f.url), f.url).toBe(false);
    expect([...urls].some((u) => u.includes("vaticannews.va"))).toBe(false);
  });
});
