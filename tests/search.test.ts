import { describe, expect, it } from "vitest";
import { readFileSync } from "fs";
import { searchCatalog, type Catalog } from "../src/catalog/catalog";

const catalog = JSON.parse(readFileSync(new URL("../catalog/feeds.json", import.meta.url), "utf8")) as Catalog;
const ja = { languages: [{ lang: "ja", weight: 60 }, { lang: "en", weight: 40 }], regions: ["JP", "US"] };

describe("searchCatalog", () => {
  it("finds feeds by topic in any language", () => {
    for (const q of ["料理", "cooking", "Kochen"]) {
      const hits = searchCatalog(catalog, q, ja);
      expect(hits.length, q).toBeGreaterThan(0);
      expect(hits[0]?.concept, q).toBe("food-cooking");
    }
  });

  it("keeps multi-word topics whole", () => {
    const hits = searchCatalog(catalog, "Machine Learning", ja);
    expect(hits.length).toBeGreaterThan(0);
    expect(hits.slice(0, 5).every((h) => h.concept === "machine-learning" || h.feed.tags.includes("machine-learning"))).toBe(true);
  });

  it("finds feeds by name and domain", () => {
    expect(searchCatalog(catalog, "gigazine", ja)[0]?.feed.title).toMatch(/GIGAZINE/i);
    expect(searchCatalog(catalog, "polygon.com", ja).some((h) => /Polygon/i.test(h.feed.title))).toBe(true);
  });

  it("puts the languages you read first, but still shows others", () => {
    const hits = searchCatalog(catalog, "science", { languages: [{ lang: "ja", weight: 100 }], regions: ["JP"] });
    expect(hits[0]?.feed.lang).toBe("ja");
    expect(hits.some((h) => h.feed.lang !== "ja")).toBe(true);
  });

  it("returns nothing for an empty query", () => {
    expect(searchCatalog(catalog, "  ", ja)).toEqual([]);
  });
});
