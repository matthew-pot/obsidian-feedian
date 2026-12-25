// @vitest-environment jsdom
import { describe, it, expect, vi } from "vitest";
vi.mock("obsidian", () => ({ Events: class {}, normalizePath: (s: string) => s }));
const { excerptOf } = await import("../src/excerpt");
const { parseFeed } = await import("../src/feeds/parse");
const { onlySummaryChanged } = await import("../src/store");

const first = "The city opened a new bridge on Monday after four years of work.";
describe("excerptOf", () => {
  it("skips headings, pictures, bylines and tables", () => {
    expect(excerptOf(`# A new bridge\n\n![](https://example.com/a.jpg)\n\nBy A. Writer\n\n| a | b |\n|---|---|\n\n${first}`)).toBe(first);
  });
  it("removes links and emphasis but keeps the words", () => {
    expect(excerptOf("The **city** opened a [new bridge](https://example.com/b_(c)) on _Monday_ with snake_case intact.")).toBe("The city opened a new bridge on Monday with snake_case intact.");
  });
  it("joins paragraphs up to 300 characters", () => {
    const s = excerptOf(Array(10).fill(first).join("\n\n"));
    expect(s.length).toBeLessThanOrEqual(300);
    expect(s.startsWith(`${first} ${first}`)).toBe(true);
    expect(s.endsWith("…")).toBe(true);
  });
  it("counts Japanese characters as longer", () => {
    expect(excerptOf("新しい橋が月曜日に開通し、多くの人が訪れた。")).toBe("新しい橋が月曜日に開通し、多くの人が訪れた。");
  });
  it("gives nothing without prose or for garbled text", () => {
    expect(excerptOf("# Title\n\nShare")).toBe("");
    expect(excerptOf(`${first} \uFFFD\uFFFD\uFFFD\uFFFD`)).toBe("");
  });
});

describe("summary of a feed item", () => {
  it("uses the content when the description is only a picture", () => {
    const xml = `<rss version="2.0" xmlns:content="http://purl.org/rss/1.0/modules/content/"><channel><title>T</title><item><title>A</title><link>https://example.com/a</link><description>&lt;img src="https://example.com/a.jpg"&gt;</description><content:encoded>&lt;p&gt;${first}&lt;/p&gt;</content:encoded></item></channel></rss>`;
    expect(parseFeed(xml, "https://example.com/feed").items[0]?.summary).toBe(first);
  });
});

describe("onlySummaryChanged", () => {
  const a = { path: "a", title: "A", summary: "", summaryTr: "", summaryPage: "", read: false } as Parameters<typeof onlySummaryChanged>[0];
  it("tells a new summary from other changes", () => {
    expect(onlySummaryChanged(a, { ...a, summary: "x", summaryPage: "found" })).toBe(true);
    expect(onlySummaryChanged(a, { ...a, summary: "x", read: true })).toBe(false);
    expect(onlySummaryChanged(a, { ...a })).toBe(false);
  });
});
