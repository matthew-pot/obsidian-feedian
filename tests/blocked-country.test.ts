import { readFileSync } from "fs";
import { describe, expect, it } from "vitest";
import { searchCatalog, suggestFeeds, tagQuotas, type Catalog } from "../src/catalog/catalog";
import { STARTER_FIELDS } from "../src/starter";

const real = JSON.parse(readFileSync("catalog/feeds.json", "utf8")) as Catalog;
const feed = (id: string, blockedIn?: string[]) => ({
  id, url: `https://${id}.example/feed`, title: id, lang: "en", region: "", kind: "article" as const, tags: ["technology"], fulltext: "page" as const, status: "active" as const, ...(blockedIn ? { blockedIn } : {}),
});
const small: Catalog = { version: "1", feeds: [feed("open"), feed("closed", ["CN"])] };
const ids = (regions?: string[]) => suggestFeeds(small, ["technology"], { languages: ["en"], limit: 5, regions }).map((s) => s.feed.id).sort();

describe("feeds that cannot be read in the reader's country", () => {
  it("are left out only when that country comes first", () => {
    expect(ids(["CN"])).toEqual(["open"]);
    expect(ids(["CN", "US"])).toEqual(["open"]);
    expect(ids(["US", "CN"])).toEqual(["closed", "open"]);
    expect(ids([])).toEqual(["closed", "open"]);
    expect(ids()).toEqual(["closed", "open"]);
  });

  it("are still found by searching", () => {
    expect(searchCatalog(small, "closed", { languages: ["en"], regions: ["CN"] }).map((h) => h.feed.id)).toContain("closed");
  });

  it("are marked in the catalog, YouTube included", () => {
    const yt = real.feeds.filter((f) => f.url.includes("youtube.com/"));
    expect(yt.length).toBeGreaterThan(0);
    expect(yt.every((f) => f.blockedIn?.includes("CN"))).toBe(true);
  });

  it("leave enough for the first columns of a reader in mainland China", () => {
    for (const [i, tag] of STARTER_FIELDS.entries()) {
      const list = suggestFeeds(real, [tag], { languages: ["zh-Hans"], regions: ["CN"], limit: tagQuotas(STARTER_FIELDS.length, 3)[i]! });
      expect(list.length, tag).toBeGreaterThanOrEqual(1);
      expect(list.some((s) => s.feed.blockedIn?.includes("CN")), tag).toBe(false);
    }
  });
});
