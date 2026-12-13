import { describe, expect, it } from "vitest";
import { parseArray, claudeTranslate } from "../src/ai";

describe("Claude Code translation", () => {
  it("reads a JSON array reply, with or without a code fence", () => {
    expect(parseArray('["a","b"]', 2)).toEqual(["a", "b"]);
    expect(parseArray('```json\n["a", "b"]\n```', 2)).toEqual(["a", "b"]);
  });
  it("rejects replies of the wrong shape", () => {
    expect(() => parseArray('["a"]', 2)).toThrow();
    expect(() => parseArray("PWNED", 1)).toThrow();
    expect(() => parseArray("[1, 2]", 2)).toThrow();
  });
  it("is unavailable on mobile", async () => {
    await expect(claudeTranslate(["x"], "ja", { path: "", model: "" })).rejects.toThrow(/desktop/);
  });
});
