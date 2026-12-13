import { describe, it, expect } from "vitest";
import { columnKeyFor, makeColumnMatcher, VIDEO_COLUMN } from "../src/view/columns";
import type { ArticleMeta } from "../src/types";

const art = (title: string, summary = ""): ArticleMeta =>
  ({ path: title, title, subId: "s", feedTitle: "", url: "", published: 0, lang: "", thumbnail: "", summary, titleTr: "", summaryTr: "", trLang: "", read: false, saved: false, fulltext: "", video: "" });

describe("user columns", () => {
  it("turns input into a concept or a word", () => {
    expect(columnKeyFor("テニス")).toBe("tennis");
    expect(columnKeyFor("Tennis")).toBe("tennis");
    expect(columnKeyFor("語学")).toBe("language-learning");
    expect(columnKeyFor("Zelda")).toBe("word:Zelda");
  });
  it("puts an article in the first column that fits", () => {
    const m = makeColumnMatcher(["tennis", "law", VIDEO_COLUMN, "word:Zelda"]);
    const sports = { tags: ["sports"], kind: "article" as const };
    expect(m(art("錦織がウィンブルドンで勝利"), sports)).toBe("tennis");
    expect(m(art("Djokovic wins at Wimbledon"), sports)).toBe("tennis");
    expect(m(art("Football results"), sports)).toBeNull();
    // フィードのタグが下位の話題なら、見出しに関係なく入る
    expect(m(art("Ruling"), { tags: ["law"], kind: "article" })).toBe("law");
    expect(m(art("anything"), { tags: ["science"], kind: "video" })).toBe(VIDEO_COLUMN);
    expect(m(art("New trailer", "the next zelda game"), { tags: ["games"], kind: "article" })).toBe("word:Zelda");
  });
  it("matches Latin words only at word boundaries", () => {
    const m = makeColumnMatcher(["motorsport"]);
    const src = { tags: ["sports"], kind: "article" as const };
    expect(m(art("F1: Verstappen on pole"), src)).toBe("motorsport");
    expect(m(art("The F150 truck review"), src)).toBeNull();
  });
});
