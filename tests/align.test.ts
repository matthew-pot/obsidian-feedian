import { describe, expect, it } from "vitest";
import { translateAligned } from "../src/web/align";

const tr = (s: string) => s.replace(/^(\[\[\d+\]\] )?/, "$1訳:");

describe("keeping translations in order", () => {
  it("numbers the texts and removes the numbers", async () => {
    const asked: string[][] = [];
    const out = await translateAligned(["a", "b [x](#g1)"], (t) => (asked.push(t), Promise.resolve(t.map(tr))), true);
    expect(asked).toEqual([["[[1]] a", "[[2]] b [x](#g1)"]]);
    expect(out).toEqual(["訳:a", "訳:b [x](#g1)"]);
  });

  it("asks again in halves when a batch comes back shifted", async () => {
    const run = (t: string[]) => Promise.resolve(t.length > 2 ? [...t.slice(1), t[0] ?? ""].map(tr) : t.map(tr));
    expect(await translateAligned(["a", "b", "c", "d"], run, true)).toEqual(["訳:a", "訳:b", "訳:c", "訳:d"]);
  });

  it("notices a shift from the links when a model drops the numbers", async () => {
    const strip = (t: string[]) => t.map((s) => s.replace(/^\[\[\d+\]\] /, ""));
    const run = (t: string[]) => Promise.resolve(t.length > 1 ? strip(t).reverse() : t);
    expect(await translateAligned(["a", "b [x](#g0)"], run, true)).toEqual(["a", "b [x](#g0)"]);
    let calls = 0;
    expect(await translateAligned(["a", "b"], (t) => (calls++, Promise.resolve(strip(t))), true)).toEqual(["a", "b"]);
    expect(calls).toBe(1);
  });

  it("leaves translation services that keep the order alone", async () => {
    expect(await translateAligned(["a", "b"], (t) => Promise.resolve(t), false)).toEqual(["a", "b"]);
  });
});
