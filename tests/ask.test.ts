import { describe, expect, it } from "vitest";
import { addAskEntry, ARTICLE_LIMIT, ASK_END, ASK_START, askInput, askNoteEntry, askSystemPrompt, HISTORY_LIMIT, splitAskSection } from "../src/ask";

const NOTE = "---\nfeedian: article\n---\n\nBody text.\n";

describe("ask section in the note", () => {
  it("creates the section with a heading, then appends with a rule", () => {
    const once = addAskEntry(NOTE, "> Q1\n\nA1", "Asked AI");
    expect(once).toBe(`---\nfeedian: article\n---\n\nBody text.\n\n${ASK_START}\n## Asked AI\n\n> Q1\n\nA1\n${ASK_END}\n`);
    const twice = addAskEntry(once, "> Q2\n\nA2", "Asked AI");
    expect(twice).toContain("A1\n\n---\n\n> Q2\n\nA2\n" + ASK_END);
    expect(twice.match(/## Asked AI/g)).toHaveLength(1);
  });

  it("splits the section off, wherever it is", () => {
    const withAsk = addAskEntry(NOTE, "> Q\n\nA", "Asked AI");
    const { rest, section } = splitAskSection(withAsk);
    expect(rest).toBe(NOTE);
    expect(section.startsWith(ASK_START) && section.endsWith(ASK_END)).toBe(true);
    // 欄のあとに文章があっても残す
    expect(splitAskSection(withAsk + "\nAfter.\n").rest).toBe(NOTE + "After.\n");
    expect(splitAskSection(NOTE)).toEqual({ rest: NOTE, section: "" });
  });
});

describe("ask prompt", () => {
  const article = { title: "T", feed: "F", url: "https://example.com/a", published: Date.UTC(2026, 11, 1), body: "Hello" };

  it("wraps the article, the conversation and the question", () => {
    const input = askInput(article, [{ q: "q0", a: "a0" }], "Why?");
    expect(input).toContain("<article>\nTitle: T\nSource: F\nURL: https://example.com/a\nPublished: 2026-12-01\n\nHello\n</article>");
    expect(input).toContain("<conversation>\nQ: q0\nA: a0\n</conversation>");
    expect(input.endsWith("<question>\nWhy?\n</question>")).toBe(true);
  });

  it("cuts long articles and old turns", () => {
    const long = askInput({ ...article, body: "x".repeat(ARTICLE_LIMIT + 10) }, [], "q");
    expect(long).toContain("x".repeat(ARTICLE_LIMIT) + "\n[…]");
    const turns = Array.from({ length: HISTORY_LIMIT + 2 }, (_, i) => ({ q: `q${i}`, a: `a${i}` }));
    const input = askInput(article, turns, "q");
    expect(input).not.toContain("Q: q0\n");
    expect(input).toContain(`Q: q${HISTORY_LIMIT + 1}`);
  });

  it("names the answer language and the web rule", () => {
    expect(askSystemPrompt("ja", false)).toContain("Answer in Japanese");
    expect(askSystemPrompt("ja", false)).toContain("cannot use the web");
    expect(askSystemPrompt("en", true)).toContain("may search the web");
  });

  it("quotes every line of the question in the note", () => {
    expect(askNoteEntry({ q: "a\nb", a: " ans " }, "Claude Code · sonnet", "2026-12-18 10:00")).toBe("> a\n> b\n\nans\n\n*Claude Code · sonnet · 2026-12-18 10:00*");
  });
});
