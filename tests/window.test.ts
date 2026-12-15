import { describe, expect, it } from "vitest";
import { clampOffset, offsetToShow } from "../src/view/window";

describe("the range of visible columns", () => {
  it("shifts right just enough to show a hidden column", () => {
    expect(offsetToShow(5, 0, 5, 8)).toBe(1);
    expect(offsetToShow(7, 0, 5, 8)).toBe(3);
  });

  it("shifts left just enough to show a hidden column", () => {
    expect(offsetToShow(2, 3, 5, 8)).toBe(2);
    expect(offsetToShow(0, 3, 5, 8)).toBe(0);
  });

  it("stays put when the column is already visible", () => {
    for (const c of [1, 3, 5]) expect(offsetToShow(c, 1, 5, 8)).toBe(1);
  });

  it("never leaves the columns", () => {
    expect(clampOffset(-1, 5, 8)).toBe(0);
    expect(clampOffset(9, 5, 8)).toBe(3);
    expect(clampOffset(2, 5, 4)).toBe(0);
  });
});
