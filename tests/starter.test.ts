import { describe, expect, it } from "vitest";
import { readFileSync } from "fs";
import { offerStarter, STARTER_FIELDS } from "../src/starter";
import { currentCatalog, resolveTag, suggestFeeds, tagQuotas, type Catalog } from "../src/catalog/catalog";
import { CONTENT_LANGS, topField } from "../src/catalog/vocab";

const fresh = (): Parameters<typeof offerStarter>[0] => ({ interestTags: [], subscriptions: [], customColumns: [], columnOrder: [], autoRegister: true, starterOffered: false, freeColumn: false });

describe("the first columns", () => {
  it("are set up once, with a free column beside them", () => {
    const s = fresh();
    expect(offerStarter(s, "en")).toBe(true);
    expect(s.interestTags).toEqual(["News", "Technology", "Science", "Business & economy"]);
    expect(s.columnOrder).toEqual(["news", "technology", "science", "business"]);
    expect(s.freeColumn).toBe(true);
    // 全部外した人に、もう一度入れない
    s.interestTags = [];
    expect(offerStarter(s, "en")).toBe(false);
    expect(s.interestTags).toEqual([]);
  });

  it("leave the settings of people who already chose something alone", () => {
    const feed = { id: "a", url: "https://example.com/feed", title: "A", kind: "article" as const, group: "science" };
    for (const own of [{ interestTags: ["tennis"] }, { customColumns: ["law"] }, { subscriptions: [feed] }, { autoRegister: false }]) {
      const s = { ...fresh(), ...own };
      const before = structuredClone(s);
      expect(offerStarter(s, "en")).toBe(false);
      expect(s).toEqual(before);
    }
  });

  it("are understood in every content language", () => {
    for (const lang of CONTENT_LANGS) {
      const s = fresh();
      offerStarter(s, lang);
      expect(s.interestTags.map((x) => resolveTag(x)), lang).toEqual([...STARTER_FIELDS]);
    }
  });

  it("all get feeds in English and Japanese, and no other column appears", () => {
    const catalog = currentCatalog(JSON.parse(readFileSync("catalog/feeds.json", "utf8")) as Catalog);
    for (const [lang, region] of [["en", "US"], ["en", "GB"], ["en", "IN"], ["ja", "JP"]] as const) {
      const s = fresh();
      offerStarter(s, lang);
      const exclude = new Set<string>();
      const tags: string[][][] = [];
      const groups = s.interestTags.map((tag, i) => {
        const list = suggestFeeds(catalog, [tag], { languages: [lang], regions: [region], limit: tagQuotas(4, 3)[i]!, exclude });
        for (const x of list) exclude.add(x.feed.url);
        expect(list, `${lang}-${region} ${tag}`).toHaveLength(tagQuotas(4, 3)[i]!);
        tags.push(list.map((x) => x.feed.tags));
        return [...new Set(list.map((x) => topField(x.concept)))];
      });
      expect(groups, `${lang}-${region}`).toEqual(STARTER_FIELDS.map((id) => [id]));
      // 狭い話題だけを扱うフィード（工作機械、3Dプリントなど）ではなく、総合的なものから始める
      expect(tags[0]!.filter((x) => x.includes("general-news")).length, `${lang}-${region} news`).toBeGreaterThanOrEqual(3);
      for (const x of tags[1]!) for (const narrow of ["manufacturing", "additive-manufacturing", "mechanical-engineering", "automation", "robotics", "xr"]) expect(x, `${lang}-${region}`).not.toContain(narrow);
    }
  });

  it("a broad tag prefers general outlets, a narrow one still finds its own", () => {
    const feed = (id: string, tags: string[], more = {}) => ({ id, url: `https://${id}.example/feed`, title: id, lang: "en", region: "", kind: "article" as const, tags, fulltext: "feed" as const, status: "active" as const, ...more });
    const c: Catalog = { version: "t", feeds: [feed("general-a", ["technology"]), feed("general-b", ["technology"]), feed("general-c", ["technology"]), feed("lathes", ["technology", "mechanical-engineering"]), feed("rare", ["technology"], { perDay: 0.1 })] };
    const pick = (tag: string, limit: number) => suggestFeeds(c, [tag], { languages: ["en"], limit }).map((x) => x.feed.id);
    expect(pick("technology", 3).sort()).toEqual(["general-a", "general-b", "general-c"]);
    expect(pick("mechanical engineering", 1)).toEqual(["lathes"]);
  });
});
