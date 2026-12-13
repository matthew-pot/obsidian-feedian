import { describe, expect, it } from "vitest";
import { sharesOf } from "../src/view/shares";

describe("language shares", () => {
  it("always add up to 100", () => {
    expect(sharesOf([60, 40])).toEqual([60, 40]);
    expect(sharesOf([60, 100])).toEqual([38, 62]);
    expect(sharesOf([100, 50])).toEqual([67, 33]);
    expect(sharesOf([1, 1, 1])).toEqual([34, 33, 33]);
  });
});
