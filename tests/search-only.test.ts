import { describe, expect, it } from "vitest";
import { readFileSync } from "fs";
import { isCatalog, searchCatalog, searchOnlyCatalog, suggestFeeds, type Catalog, type CatalogFeed } from "../src/catalog/catalog";
import { CONCEPTS } from "../src/catalog/vocab";

const read = (p: string) => JSON.parse(readFileSync(new URL(p, import.meta.url), "utf8")) as Catalog;
const main = read("../catalog/feeds.json");
const list = read("../catalog/search-only.json");
const hosts = (c: Catalog) => c.feeds.map((f) => `${f.title} ${f.url} ${f.siteUrl ?? ""}`).join("\n");

describe("search-only outlets", () => {
  it("is a readable list with known topics", () => {
    expect(isCatalog(list)).toBe(true);
    for (const f of list.feeds) expect(f.tags.length && f.tags.every((t) => CONCEPTS.has(t)), f.url).toBe(true);
  });

  it("keeps them out of feeds.json, which every version subscribes from", () => {
    const only = new Set(list.feeds.map((f) => f.url));
    expect(main.feeds.filter((f) => only.has(f.url) || f.ownership === "state")).toEqual([]);
    expect(hosts(main)).not.toMatch(/foxnews\.com|\bsankei\b|japan-forward\.com|\/\/www\.nippon\.com|al ?jazeera|rthk|sixthtone/i);
  });

  it("finds them by name", () => {
    const all = { ...main, feeds: [...main.feeds, ...searchOnlyCatalog(list).feeds] };
    for (const [q, host] of [["Fox News", "foxnews"], ["産経", "sankei"], ["JAPAN Forward", "japan-forward"], ["nippon.com", "nippon.com"], ["Al Jazeera", "aljazeera"]] as const) {
      const hits = searchCatalog(all, q, { languages: ["en", "ja"], regions: ["US", "JP"] });
      expect(hits.slice(0, 3).some((h) => `${h.feed.url} ${h.feed.siteUrl}`.includes(host)), q).toBe(true);
    }
  });

  it("never suggests them", () => {
    const only = new Set(list.feeds.map((f) => f.url));
    for (const [lang, region] of [["en", "US"], ["ja", "JP"], ["zh-Hans", "CN"], ["ar", "QA"], ["zh-Hant", "HK"], ["id", "ID"]] as const) {
      const got = suggestFeeds(main, ["News"], { languages: [lang], regions: [region], limit: 40 });
      expect(got.length, lang).toBeGreaterThan(2);
      expect(got.some((s) => only.has(s.feed.url)), lang).toBe(false);
    }
  });

  it("skips ways to follow a site that this version does not know, and rejects a broken list", () => {
    const f = list.feeds[0] as CatalogFeed;
    expect(searchOnlyCatalog({ version: "1", feeds: [f, { ...f, watch: "page" }, { ...f, watch: "later" as "page" }] }).feeds).toHaveLength(2);
    for (const bad of [null, {}, { version: "1", feeds: [{ url: "x" }] }, { version: "1", feeds: [null] }]) expect(isCatalog(bad)).toBe(false);
  });
});
