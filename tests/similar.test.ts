import { describe, expect, it } from "vitest";
import { SimilarIndex, plainText, type ArticleInput } from "../src/related/similar";
import { wordsOf } from "../src/related/terms";

const day = (n: number) => Date.UTC(2026, 0, n);
/** 話題の違う記事。語の珍しさを測れるだけの数を入れておく */
const filler = (): ArticleInput[] =>
  ["bread oven flour", "violin concerto orchestra", "glacier hiking trail", "chess opening theory", "tomato garden soil", "marathon training shoes", "volcano lava island", "pottery kiln glaze", "sailing regatta harbor", "origami paper crane"].map(
    (t, i) => ({ id: `f${i}`, title: t, body: `${t} explained for a general audience, with several examples about ${t}.`, lang: "en", feed: `feed${i}`, published: day(1) }),
  );
const index = (...docs: ArticleInput[]) => {
  const x = new SimilarIndex();
  for (const d of [...filler(), ...docs]) x.upsert(d);
  return x;
};
const ids = (x: SimilarIndex, id: string) => x.query(id).map((h) => h.id);

const comet = { title: "Comet Zephyr brightens as it nears the Sun", body: "Astronomers say Comet Zephyr is brightening faster than expected near perihelion.", lang: "en", feed: "sky", published: day(3) };

describe("similar articles", () => {
  it("finds the same subject and says which words are shared, as they were written", () => {
    const x = index({ id: "a", ...comet }, { id: "b", title: "How to see Comet Zephyr this week", body: "The comet is visible after sunset. Bring binoculars.", lang: "en", feed: "guide", published: day(9) });
    const [hit] = x.query("a");
    expect(hit?.id).toBe("b");
    expect(hit?.shared).toContain("Zephyr");
  });

  it("shows nothing rather than a match on one word", () => {
    const x = index({ id: "a", ...comet }, { id: "b", title: "Zephyr trains return to the northern line", body: "Passengers welcomed the refurbished carriages on Monday.", lang: "en" });
    expect(ids(x, "a")).toEqual([]);
  });

  it("does not match on addresses, pictures or markup", () => {
    const junk = "![x](https://img.example.com/qwerty/zxcvb.png) [more](https://example.com/qwerty/zxcvb) https://example.com/qwerty/zxcvb <iframe src=\"https://example.com/qwerty\"></iframe>";
    expect(plainText(junk).trim()).toBe("more");
    const x = index({ id: "a", title: "Lanterns by the river", body: junk, lang: "en" }, { id: "b", title: "Bridges of stone", body: junk, lang: "en" });
    expect(ids(x, "a")).toEqual([]);
  });

  it("compares articles in different languages through their translations", () => {
    const x = index(
      { id: "ja", title: "彗星ゼフィールが太陽に接近、急速に増光", body: "彗星ゼフィールは予想より早く明るくなっている。", lang: "ja" },
      { id: "en", ...comet, translated: { title: "彗星ゼフィール、太陽接近で増光", summary: "", body: "", lang: "ja" } },
    );
    expect(ids(x, "ja")).toEqual(["en"]);
    expect(ids(x, "en")).toEqual(["ja"]);
  });

  it("leaves out the same article from another feed", () => {
    const x = index(
      { id: "a", ...comet, url: "https://example.com/comet?utm_source=x" },
      { id: "url", ...comet, title: "Zephyr the comet brightens near the Sun", url: "https://example.com/comet" },
      { id: "title", ...comet, title: `${comet.title} 2`, feed: "other" },
    );
    expect(ids(x, "a")).toEqual([]);
  });

  it("puts reports of the same event into one entry", () => {
    const quake = "A strong earthquake struck Port Marlow, damaging the harbor bridge and closing the ferry terminal.";
    const x = index(
      { id: "a", title: "Port Marlow rebuilds after the earthquake", body: "Port Marlow reopened its ferry terminal weeks after the earthquake.", lang: "en", published: day(20) },
      { id: "b", title: "Earthquake hits Port Marlow harbor bridge", body: quake, lang: "en", feed: "one", published: day(3) },
      { id: "c", title: "Port Marlow earthquake damages harbor bridge", body: quake, lang: "en", feed: "two", published: day(3) },
    );
    const hits = x.query("a");
    expect(hits).toHaveLength(1);
    expect([hits[0]?.id, ...(hits[0]?.also ?? [])].sort()).toEqual(["b", "c"]);
  });

  it("ignores what every article of a feed repeats", () => {
    const foot = "Subscribe to the Larkspur Gazette newsletter and follow Larkspur Gazette correspondents everywhere.";
    const titles = ["Beekeeping in winter", "Restoring a wooden canoe", "Night markets", "Choosing a telescope", "Repairing clocks", "Desert railways"];
    const x = index(...titles.map((title, i) => ({ id: `g${i}`, title: `Larkspur Gazette: ${title}`, body: `${title}. ${foot}`, lang: "en", feed: "gazette", published: day(i + 1) })));
    expect(ids(x, "g0")).toEqual([]);
  });

  it("follows changes and removals", () => {
    const x = index({ id: "a", ...comet }, { id: "b", ...comet, title: "Comet Zephyr visible this week", published: day(9) });
    expect(ids(x, "a")).toEqual(["b"]);
    x.remove("b");
    expect(ids(x, "a")).toEqual([]);
    expect(x.query("missing")).toEqual([]);
  });
});

describe("words for comparing", () => {
  it("keeps two-letter abbreviations and joins English plurals", () => {
    expect(wordsOf("AI robots and the EU; it is so", "en").map((w) => w.key)).toEqual(["ai", "robot", "eu"]);
    expect(wordsOf("galaxies glass status shoes", "en").map((w) => w.key)).toEqual(["galaxy", "glass", "status", "shoe"]);
  });
});
