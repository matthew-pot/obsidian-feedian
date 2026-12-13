import { describe, expect, it } from "vitest";
import { logLikelihood, nameSenses, tagMeanings, type TagNote } from "../src/related/tag-meaning";
import { conceptCounts, salientConcepts, tokenize } from "../src/related/terms";

// 小さな Vault。生産性のノートが多く、歴史のノートが少しある
const note = (id: string, tags: string[], concepts: string[], links: string[] = []): TagNote => ({ id, tags, concepts: new Set(concepts), links });
const vault = (): TagNote[] => [
  ...Array.from({ length: 30 }, (_, i) => note(`p${i}`, i % 3 === 0 ? ["inbox"] : [], ["productivity"])),
  note("h1", ["medieval", "inbox"], ["history"]),
  note("h2", ["medieval"], ["history", "law"]),
  note("h3", ["medieval"], ["history"]),
  note("r1", ["歴史"], ["history"]),
  note("r2", ["歴史"], ["history"]),
  // タグがなく、リンク先のノートだけが手がかりになるタグ
  note("t1", ["someday"], [], ["a1", "a2", "a3"]),
  note("t2", ["someday"], [], ["a4", "a5", "a6"]),
  ...["a1", "a2", "a3", "a4", "a5", "a6"].map((id) => note(id, [], ["architecture"])),
];

describe("tag meanings", () => {
  it("reads a topic from the tag's name, also inside a longer tag", () => {
    expect(nameSenses("歴史")).toEqual(["history"]);
    expect(nameSenses("労働経済学")).toEqual(["economics"]);
    expect(nameSenses("inbox")).toEqual([]);
    expect(nameSenses("日本史")).toEqual(["history"]);
    expect(nameSenses("経済史").sort()).toEqual(["business", "history"]);
    expect(nameSenses("歴")).toEqual([]);
  });
  it("infers a topic from the words of the notes that carry the tag", () => {
    const m = tagMeanings(vault());
    expect(m.get("medieval")?.[0]).toMatchObject({ concept: "history", source: "notes" });
  });
  it("gives no meaning to a tag that sorts notes of every topic", () => {
    expect(tagMeanings(vault()).get("inbox")).toBeUndefined();
  });
  it("uses the linked notes, their words and tags, when the tagged notes say little", () => {
    expect(tagMeanings(vault()).get("someday")?.map((s) => s.concept)).toContain("architecture");
  });
});

describe("facets and salience", () => {
  it("does not take a scope (world, local) as the meaning of a tag", () => {
    const notes: TagNote[] = [
      ...Array.from({ length: 30 }, (_, i) => note(`p${i}`, [], ["productivity"])),
      ...["h1", "h2", "h3"].map((id) => note(id, ["medieval"], ["history", "world-news"])),
    ];
    const m = tagMeanings(notes).get("medieval")?.map((s) => s.concept);
    expect(m).toContain("history");
    expect(m).not.toContain("world-news");
  });
  it("counts a topic as the note's subject only when it comes up twice", () => {
    const counts = conceptCounts("The history of the iPhone. Apple sold phones.", tokenize("The history of the iPhone. Apple sold phones.", "en"));
    expect(counts.get("history")).toBe(1);
    expect(salientConcepts(counts).has("history")).toBe(false);
    const twice = conceptCounts("歴史の本\\n歴史の本\\n古代の歴史", tokenize("歴史の本\\n歴史の本\\n古代の歴史", "ja"));
    expect(salientConcepts(twice).has("history")).toBe(true);
  });
});

describe("significance (Dunning G²)", () => {
  it("is zero when the tag's notes look like the rest, and grows with the evidence", () => {
    expect(logLikelihood(1, 10, 10, 100)).toBeCloseTo(0);
    expect(logLikelihood(4, 10, 2, 100)).toBeGreaterThan(logLikelihood(2, 5, 1, 50));
    // 2×2 の表 [[10, 0], [0, 10]]：G² = 2·20·ln 2
    expect(logLikelihood(10, 10, 0, 10)).toBeCloseTo(40 * Math.log(2));
  });
  it("needs more than two notes when the topic is common in the vault", () => {
    // 2個のノートの両方に出てくるが、Vault のノートの1/4 にも出てくる話題：偶然とみなす
    const common: TagNote[] = [
      ...Array.from({ length: 30 }, (_, i) => note(`p${i}`, [], i % 4 === 0 ? ["music"] : ["productivity"])),
      note("x1", ["mixtape"], ["music"]),
      note("x2", ["mixtape"], ["music"]),
    ];
    expect(tagMeanings(common).get("mixtape")).toBeUndefined();
    // Vault でほかに出てこない話題でも、2個だけでは偶然とみなし、3個あれば意味とみなす
    const rare = (k: number): TagNote[] => [
      ...Array.from({ length: 30 }, (_, i) => note(`p${i}`, [], ["productivity"])),
      ...Array.from({ length: k }, (_, i) => note(`x${i}`, ["mixtape"], ["music"])),
    ];
    expect(tagMeanings(rare(2)).get("mixtape")).toBeUndefined();
    expect(tagMeanings(rare(3)).get("mixtape")?.[0]).toMatchObject({ concept: "music", source: "notes" });
  });
});
