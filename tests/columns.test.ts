import { describe, it, expect } from "vitest";
import { columnKeyFor, columnLabel, makeColumnMatcher, makeNoteMatcher, scoreNoteMatches, VIDEO_COLUMN, type NoteMatch } from "../src/view/columns";
import type { ArticleMeta } from "../src/types";

const art = (title: string, summary = ""): ArticleMeta =>
  ({ path: title, title, subId: "s", feedTitle: "", url: "", published: 0, lang: "", thumbnail: "", thumbPage: "", summary, titleTr: "", summaryTr: "", trLang: "", read: false, saved: false, fulltext: "", video: "" });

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

describe("note columns", () => {
  it("takes the articles on any topic of the note's tags, scoring the more and heavier matches higher", () => {
    const match = makeNoteMatcher([
      { tag: "medieval", concept: "history", weight: 0.9 },
      { tag: "建築", concept: "architecture", weight: 0.5 },
    ]);
    const hist = { tags: ["history"], kind: "article" as const };
    const none = { tags: [], kind: "article" as const };
    expect(match(art("Ancient Rome"), hist)).toMatchObject({ tag: "medieval", concept: "history" });
    expect(match(art("Tennis results"), none)).toBe(null);
  });
  it("scores a match on a broad topic lower than one on a rare topic (information content)", () => {
    const senses = [
      { tag: "t", concept: "history", weight: 0.5 },
      { tag: "t", concept: "architecture", weight: 0.5 },
    ];
    const match = makeNoteMatcher(senses);
    const hits = new Map<string, NoteMatch>();
    // 歴史の記事は 8 本、建築の記事は 1 本。記事は全部で 16 本
    for (let i = 0; i < 8; i++) hits.set(`h${i}`, match(art(`h${i}`), { tags: ["history"], kind: "article" })!);
    hits.set("a", match(art("a"), { tags: ["architecture"], kind: "article" })!);
    scoreNoteMatches(hits, 16);
    expect(hits.get("a")!.score).toBeGreaterThan(hits.get("h0")!.score);
    expect(hits.get("h0")!.score).toBeCloseTo(0.5 * Math.log2(16 / 8));
    expect(columnLabel("note:Ideas/Q.md", "en", "Videos")).toBe("Q");
    expect(columnLabel("tag:medieval", "en", "Videos")).toBe("medieval");
  });
});

describe("two-kanji words", () => {
  it("does not match a two-kanji word inside a longer word, but does at its start", () => {
    const match = makeColumnMatcher(["productivity"]);
    const src = { tags: [], kind: "article" as const };
    expect(match({ ...art("Hiring"), titleTr: "新製品を特集中です" }, src)).toBe(null);
    expect(match(art("集中力を高める方法"), src)).toBe("productivity");
  });
});
