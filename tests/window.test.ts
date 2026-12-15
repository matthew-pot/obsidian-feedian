import { describe, expect, it } from "vitest";
import { clampOffset, columnsFor, offsetToShow } from "../src/view/window";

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

describe("the number of columns", () => {
  it("follows the width, without a maximum", () => {
    expect([100, 743, 744, 996, 1248, 2004, 3440].map((w) => columnsFor(w))).toEqual([1, 2, 3, 4, 5, 8, 13]);
  });

  it("shows at least the number the user set, however narrow", () => {
    expect([100, 744, 1248].map((w) => columnsFor(w, 6))).toEqual([6, 6, 6]);
    expect(columnsFor(2004, 6)).toBe(8);
  });
});
