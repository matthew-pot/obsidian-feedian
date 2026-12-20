import { describe, expect, it } from "vitest";
import { readFileSync } from "fs";
import { ClosedPages, type Catalog, type CatalogFeed } from "../src/catalog/catalog";

const read = (p: string) => JSON.parse(readFileSync(new URL(p, import.meta.url), "utf8")) as Catalog;
const feed = (url: string, siteUrl: string | undefined, fulltext: CatalogFeed["fulltext"]): CatalogFeed => ({
  id: url, url, title: url, siteUrl, lang: "en", kind: "article", tags: ["news"], fulltext, status: "active",
});

describe("pages that must not be read", () => {
  const closed = new ClosedPages([
    feed("https://feeds.example.net/closed", "https://www.closed.example/news", "none"),
    feed("https://nosite.example/feed", undefined, "none"),
    feed("https://open.example/feed", "https://open.example/", "page"),
  ]);

  it("covers articles of a listed feed, wherever they are", () => {
    expect(closed.has("https://feeds.example.net/closed", "https://elsewhere.example/a")).toBe(true);
  });

  it("covers the site's articles that arrive through another feed", () => {
    expect(closed.has("https://search.example/?q=x", "https://closed.example/a")).toBe(true);
    expect(closed.has(undefined, "https://www.closed.example/a")).toBe(true);
    expect(closed.has(undefined, "https://www.nosite.example/a")).toBe(true);
  });

  it("leaves other sites alone, also when an address is missing or broken", () => {
    expect(closed.has("https://open.example/feed", "https://open.example/a")).toBe(false);
    expect(closed.has(undefined, "https://notclosed.example/a")).toBe(false);
    expect(closed.has(undefined, undefined)).toBe(false);
    expect(closed.has("", "not a url")).toBe(false);
  });

  it("closes sites whose terms forbid automated reading in the shipped catalog, and no site that also has an open feed", () => {
    const feeds = [...read("../catalog/feeds.json").feeds, ...read("../catalog/search-only.json").feeds];
    const shipped = new ClosedPages(feeds);
    for (const u of ["https://www.wired.com/story/x", "https://www.nikkei.com/article/x", "https://www.theverge.com/x", "https://www.nytimes.com/x"]) expect(shipped.has(undefined, u), u).toBe(true);
    expect(shipped.has(undefined, "https://www.theguardian.com/x")).toBe(false);
    expect(feeds.filter((f) => f.kind === "article" && f.fulltext !== "none" && shipped.has(f.url, f.siteUrl)).map((f) => f.url)).toEqual([]);
  });
});
