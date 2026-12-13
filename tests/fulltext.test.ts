import { describe, it, expect, vi } from "vitest";
vi.mock("obsidian", () => ({ requestUrl: vi.fn(), htmlToMarkdown: (s: string) => s }));
vi.mock("../src/store", () => ({ cleanHtml: (s: string) => s }));
vi.mock("@mozilla/readability", () => ({ Readability: class {} }));
const { looksPartial } = await import("../src/fulltext");

const long = "This is a full paragraph of the article with plenty of words. ".repeat(40);
describe("looksPartial", () => {
  it("treats short bodies as excerpts", () => {
    expect(looksPartial("Short teaser about the story.")).toBe(true);
    expect(looksPartial("日本語の短い要約です。".repeat(20))).toBe(true);
  });
  it("treats long bodies as full text", () => {
    expect(looksPartial(long)).toBe(false);
    expect(looksPartial("日本語の本文がここに長く続きます。".repeat(60))).toBe(false);
  });
  it("treats a trailing read-more link as an excerpt", () => {
    expect(looksPartial(`${long}\n\n[Read the full story](https://example.com/a)`)).toBe(true);
    expect(looksPartial(`${long} […]`)).toBe(true);
    expect(looksPartial(`${long}\n\n[続きを読む](https://example.com/a)`)).toBe(true);
  });
});
