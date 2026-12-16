// @vitest-environment jsdom
import { readFileSync } from "fs";
import { describe, expect, it } from "vitest";
import { searchCatalog, type Catalog } from "../src/catalog/catalog";
import { parseSources } from "../src/ai";
import { googleNewsSearchUrl, newsSources, siteNamedBy, type NewsSource } from "../src/feeds/find-site";

const many = (name: string, host: string, n: number): NewsSource[] => Array.from({ length: n }, () => ({ name, url: `https://${host}` }));
const scattered = (n: number): NewsSource[] => Array.from({ length: n }, (_, i) => ({ name: `Paper ${i}`, url: `https://p${i}.example.org` }));

describe("finding the site a query names", () => {
  it("takes the site whose articles fill the results, even when its name differs", () => {
    expect(siteNamedBy("ETM", [...many("Example Times Magazine", "www.example.org", 70), ...scattered(30)])?.url).toBe("https://www.example.org");
  });
  it("takes the site with that very name, however few its articles", () => {
    const list = [...many("Portal", "news.yahoo.co.jp", 60), ...many("Example Daily (ED)", "daily.example.org", 3)];
    expect(siteNamedBy("example daily", list)?.url).toBe("https://daily.example.org");
    expect(siteNamedBy("Verge", many("The Verge", "verge.example.org", 2))?.url).toBe("https://verge.example.org");
  });
  it("does not take a site for a topic", () => {
    expect(siteNamedBy("marathon training", [...many("Runner", "run.example.org", 43), ...scattered(57)])).toBeNull();
    expect(siteNamedBy("rare words", many("Blog", "blog.example.org", 9))).toBeNull();
    expect(siteNamedBy("bonsai", [...many("Portal", "news.yahoo.co.jp", 80), ...scattered(20)])).toBeNull();
    expect(siteNamedBy("anything", [])).toBeNull();
  });
  it("reads the sources of a news search", () => {
    const xml = '<rss><channel><item><title>A - Ex</title><source url="https://www.example.org">Ex</source></item><item><source>No address</source></item></channel></rss>';
    expect(newsSources(xml)).toEqual([{ name: "Ex", url: "https://www.example.org" }]);
    expect(newsSources("<html>not a feed")).toEqual([]);
    expect(googleNewsSearchUrl(" a & b ", "ja-JP")).toBe("https://news.google.com/rss/search?q=a%20%26%20b&hl=ja&gl=JP&ceid=JP%3Aja");
  });
  it("keeps the mark on a source the query names", () => {
    const [a, b] = parseSources('[{"site":"https://example.org","named":true},{"site":"https://example.com","named":"yes"}]');
    expect(a?.named).toBe(true);
    expect(b?.named).toBeUndefined();
  });
  it("tells catalog feeds that fit from ones that share only part of a topic", () => {
    const opts = { languages: ["en"], regions: [] };
    const catalog = JSON.parse(readFileSync("catalog/feeds.json", "utf8")) as Catalog;
    expect(searchCatalog(catalog, "machine learning", opts).some((h) => !h.loose)).toBe(true);
    expect(searchCatalog(catalog, "example society for climate change songs", opts).every((h) => h.loose)).toBe(true);
    expect(searchCatalog(catalog, "ISW", opts).every((h) => h.loose)).toBe(true); // this week, Kiswahili
    expect(searchCatalog(catalog, "polygon.com", opts).some((h) => !h.loose)).toBe(true);
  });
});
