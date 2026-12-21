import { describe, expect, it } from "vitest";
import real from "../catalog/feeds.json";
import searchOnly from "../catalog/search-only.json";
import { currentCatalog, suggestFeeds, type Catalog } from "../src/catalog/catalog";
import { CatalogSource, isPacked, packCatalog, unpackCatalog } from "../src/catalog/pack";

const catalog = (version: string, title = "題 — é ✓ 🎮"): Catalog => ({ version, feeds: [{ url: "https://example.com/feed", title, lang: "ja", kind: "article", tags: ["news"], fulltext: "page", status: "trial" }] });

describe("compressed catalog", () => {
  it("keeps everything Feedian reads, for every feed", () => {
    for (const c of [real, searchOnly] as unknown as Catalog[]) {
      const back = unpackCatalog(JSON.parse(JSON.stringify(packCatalog(c))));
      const unused = new Set(["id", "addedAt", "lastPublished", "failures"]);
      const want = c.feeds.map((f) => Object.fromEntries(Object.entries(f).filter(([k]) => !unused.has(k))));
      expect(back).toEqual({ version: c.version, feeds: want });
    }
  });
  it("suggests the same feeds as before", () => {
    const c = real as unknown as Catalog;
    const list = (x: Catalog) => suggestFeeds(currentCatalog(x), ["News", "VTuber", "Law"], { languages: ["en", "ja"], regions: ["US"], limit: 20 }).map((s) => s.feed.url);
    expect(list(unpackCatalog(packCatalog(c))!)).toEqual(list(c));
  });
  it("is less than a quarter of the plain list", () => {
    expect(packCatalog(real as unknown as Catalog).packed.length).toBeLessThan(JSON.stringify(real).length / 4);
  });
  it("reads lists saved by earlier versions, and refuses broken ones", () => {
    const c = catalog("2026-01-01");
    expect(unpackCatalog(c)).toBe(c);
    for (const bad of [null, undefined, 1, {}, { version: "1", packed: "%%%" }, { version: "1", packed: "AAAA" }, { version: "1" }]) expect(unpackCatalog(bad)).toBeNull();
  });
  it("uses the newer list, opens it once, and falls back to the bundled one", () => {
    const s = new CatalogSource(packCatalog(catalog("2026-05-01", "bundled")));
    const newer = packCatalog(catalog("2026-06-01", "newer"));
    expect(s.read(undefined).feeds[0]?.title).toBe("bundled");
    expect(s.read(undefined)).toBe(s.read(undefined));
    expect(s.read(newer).feeds[0]?.title).toBe("newer");
    expect(s.read(newer)).toBe(s.read(newer));
    expect(s.read(catalog("2026-04-01", "older")).feeds[0]?.title).toBe("bundled");
    expect(s.read({ version: "2027-01-01", packed: "broken" }).feeds[0]?.title).toBe("bundled");
  });
  it("saves only a list newer than the bundled one, compressed", () => {
    const s = new CatalogSource(catalog("2026-05-01"));
    const packed = s.keep(catalog("2026-06-01"));
    expect(isPacked(packed)).toBe(true);
    expect(s.keep(packed)).toBe(packed);
    for (const x of [undefined, null, {}, catalog("2026-05-01"), packCatalog(catalog("2026-04-01"))]) expect(s.keep(x)).toBeUndefined();
  });
});
