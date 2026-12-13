import { describe, expect, it } from "vitest";
import { guessRegions, regionFactor } from "../src/catalog/regions";
import { suggestFeeds, type CatalogFeed } from "../src/catalog/catalog";

const feed = (id: string, region: string, tags: string[]): CatalogFeed => ({
  id, url: `https://${id}.example/feed`, title: id, lang: "en", region, kind: "article", tags, fulltext: "feed", status: "active",
});

describe("regions", () => {
  it("guesses the country from the device locale, then the time zone", () => {
    expect(guessRegions(["en-IN"], "UTC")).toEqual(["IN"]);
    expect(guessRegions(["en"], "Europe/London")).toEqual(["GB"]);
    expect(guessRegions(["en"], "UTC")).toEqual([]);
  });
  it("weights regional topics by country, international sources not at all", () => {
    expect(regionFactor("", ["US"], true)).toBe(1);
    expect(regionFactor("GB", [], true)).toBe(1);
    expect(regionFactor("US", ["US", "IN"], true)).toBeGreaterThan(1);
    expect(regionFactor("GB", ["US"], true)).toBeLessThan(regionFactor("GB", ["US"], false));
  });
  it("prefers politics from the chosen countries, including ones you do not live in", () => {
    const catalog = { version: "t", feeds: [feed("us-pol", "US", ["politics-society"]), feed("uk-pol", "GB", ["politics-society"]), feed("in-pol", "IN", ["politics-society"])] };
    const pick = (regions: string[]) => suggestFeeds(catalog, ["politics"], { languages: [{ lang: "en", weight: 100 }], limit: 2, regions }).map((s) => s.feed.id);
    expect(pick(["IN"])[0]).toBe("in-pol");
    expect(pick(["US", "GB"]).sort()).toEqual(["uk-pol", "us-pol"]);
  });
});
