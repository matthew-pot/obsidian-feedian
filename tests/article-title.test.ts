import { describe, expect, it } from "vitest";
import { articleTitle, safeName, titleIsCut } from "../src/names";

const long = "A long headline about nothing in particular: why it keeps going, and going, and what happens at the end?";

describe("titles longer than a file name", () => {
  it("knows which titles a file name cuts", () => {
    expect(titleIsCut(long)).toBe(true);
    expect(titleIsCut("Short: is it?")).toBe(false);
    expect(titleIsCut("x".repeat(80))).toBe(false);
    expect(titleIsCut("")).toBe(false);
  });
  it("shows the whole title, also when the file name has a number added", () => {
    expect(safeName(long).length).toBeLessThanOrEqual(80);
    expect(articleTitle(safeName(long), long)).toBe(long);
    expect(articleTitle(`${safeName(long)} 2`, long)).toBe(long);
  });
  it("keeps the file name when the note was renamed, or has no full title", () => {
    expect(articleTitle("My own name", long)).toBe("My own name");
    expect(articleTitle("Short", "")).toBe("Short");
  });
});
