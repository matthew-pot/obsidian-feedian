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
    const pick = (regions: string[]) => suggestFeeds(catalog, ["politics"], { languages: ["en"], limit: 2, regions }).map((s) => s.feed.id);
    expect(pick(["IN"])[0]).toBe("in-pol");
    expect(pick(["US", "GB"]).sort()).toEqual(["uk-pol", "us-pol"]);
  });
});

import real from "../catalog/feeds.json";
describe("regions with the real catalog", () => {
  const pick = (regions: string[]) =>
    suggestFeeds(real as never, ["politics"], { languages: ["en"], limit: 4, regions }).map((s) => s.feed.region ?? "");
  it("English politics follows the chosen country", () => {
    expect(pick(["IN"]).filter((r) => r === "IN").length).toBeGreaterThanOrEqual(2);
    expect(pick(["US"]).filter((r) => r === "US").length).toBeGreaterThanOrEqual(2);
    expect(pick(["GB"]).filter((r) => r === "GB").length).toBeGreaterThanOrEqual(2);
    for (const r of ["US", "GB", "IN"]) expect(pick([r]).every((x) => x === r || x === "")).toBe(true);
    // 複数選べば、どちらの国のものも出る
    expect(new Set(pick(["US", "IN"]).filter(Boolean))).toEqual(new Set(["US", "IN"]));
  });
});

import { regionName } from "../src/catalog/regions";
describe("country names", () => {
  it("uses the everyday name, not the official one", () => {
    expect(regionName("US", "ja")).toBe("アメリカ");
    expect(regionName("GB", "ja")).toBe("イギリス");
    expect(regionName("HK", "ja")).toBe("香港");
    expect(regionName("KR", "ko")).toBe("한국");
    expect(regionName("HK", "zh-Hant")).toBe("香港");
  });
  it("uses US and UK in English, where space is short", () => {
    expect(regionName("US", "en")).toBe("US");
    expect(regionName("GB", "en")).toBe("UK");
    expect(regionName("HK", "en")).toBe("Hong Kong");
    expect(regionName("IN", "en")).toBe("India");
  });
  it("keeps the full name where the short one is an abbreviation", () => {
    expect(regionName("US", "es")).toBe("Estados Unidos");
    expect(regionName("US", "fr")).toBe("États-Unis");
    expect(regionName("US", "de")).toBe("Vereinigte Staaten");
  });
});

describe("priority by order", () => {
  it("boosts the first country most, later ones less, and never drops them", () => {
    const first = regionFactor("US", ["US", "IN", "GB"], true);
    const second = regionFactor("IN", ["US", "IN", "GB"], true);
    const third = regionFactor("GB", ["US", "IN", "GB"], true);
    expect(first).toBeGreaterThan(second);
    expect(second).toBeGreaterThan(third);
    expect(third).toBeGreaterThan(1);
  });
  it("gives more picks to the first country but still some to the second", () => {
    const picks = (regions: string[]) =>
      suggestFeeds(real as never, ["politics"], { languages: ["en"], limit: 4, regions }).map((s) => s.feed.region ?? "");
    const usFirst = picks(["US", "IN"]);
    const inFirst = picks(["IN", "US"]);
    expect(usFirst[0]).toBe("US");
    expect(inFirst[0]).toBe("IN");
    const count = (list: string[], r: string) => list.filter((x) => x === r).length;
    expect(count(usFirst, "US")).toBeGreaterThanOrEqual(count(usFirst, "IN"));
    expect(count(inFirst, "IN")).toBeGreaterThanOrEqual(count(inFirst, "US"));
  });
});

describe("direct matches first", () => {
  it("puts feeds that carry the chosen topic ahead of feeds reached through a related topic", async () => {
    const { isUnder } = await import("../src/catalog/catalog");
    const top = suggestFeeds(real as never, ["politics"], { languages: ["en"], limit: 8, regions: ["US", "IN"] });
    for (const s of top) expect(s.feed.tags.some((t) => isUnder(t, "politics-society"))).toBe(true);
  });
});

describe("languages added in 0.21.0", () => {
  it("suggests Russian feeds for a Russian tag", () => {
    const top = suggestFeeds(real as never, ["Политика"], { languages: ["ru"], limit: 5, regions: ["RU"] });
    expect(top.length).toBeGreaterThan(0);
    for (const s of top) expect(s.feed.lang).toBe("ru");
  });
  it("names the fields in the new languages", async () => {
    const { conceptLabel } = await import("../src/catalog/vocab");
    expect(conceptLabel("science", "ru")).toBe("Наука");
    expect(conceptLabel("sports", "sw")).toBe("Michezo");
    expect(conceptLabel("sports", "ms")).toBe("Sukan");
    expect(conceptLabel("politics-society", "tr")).toBe("Siyaset ve toplum");
  });
});
