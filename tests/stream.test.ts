import { describe, expect, it } from "vitest";
import { mergeStream, streamNeighbor } from "../src/view/stream-list";
import type { ArticleMeta } from "../src/types";

const a = (name: string) => ({ path: `Feeds/${name}.md` }) as ArticleMeta;
const paths = (list: ArticleMeta[] | null) => list?.map((m) => m.path.slice(6, -3));

describe("updating the one-column list", () => {
  it("keeps the articles already shown and appends new ones after them", () => {
    const old = [a("a"), a("b"), a("c"), a("d")];
    // 新しい記事 n は、新着順なら先頭に来るが、読んでいる位置を動かさないよう後ろに続ける
    expect(paths(mergeStream(old, 2, [a("n"), a("a"), a("b"), a("c"), a("d")]))).toEqual(["a", "b", "n", "c", "d"]);
  });
  it("drops articles not shown yet that are gone, but keeps shown ones", () => {
    const old = [a("a"), a("b"), a("c"), a("d")];
    expect(paths(mergeStream(old, 2, [a("b"), a("c")]))).toEqual(["a", "b", "c"]);
  });
  it("follows a new order for the articles not shown yet", () => {
    const old = [a("a"), a("b"), a("c"), a("d")];
    expect(paths(mergeStream(old, 1, [a("a"), a("d"), a("c"), a("b")]))).toEqual(["a", "d", "c", "b"]);
  });
  it("returns null when nothing changes", () => {
    const old = [a("a"), a("b"), a("c")];
    expect(mergeStream(old, 2, [a("a"), a("b"), a("c")])).toBeNull();
    expect(mergeStream(old, 3, [a("c")])).toBeNull();
  });
});

describe("moving sideways in one-column reading", () => {
  it("goes from all feeds to the first column with → and the last with ←", () => {
    expect(streamNeighbor(null, 5, 1)).toBe(0);
    expect(streamNeighbor(null, 5, -1)).toBe(4);
  });
  it("goes back to all feeds from the first column with ←", () => {
    expect(streamNeighbor(0, 5, -1)).toBe("all");
    expect(streamNeighbor(0, 1, -1)).toBe("all");
  });
  it("goes back to all feeds from the last column with →", () => {
    expect(streamNeighbor(4, 5, 1)).toBe("all");
    expect(streamNeighbor(0, 1, 1)).toBe("all");
  });
  it("moves between columns", () => {
    expect(streamNeighbor(1, 5, 1)).toBe(2);
    expect(streamNeighbor(1, 5, -1)).toBe(0);
  });
  it("stays put without columns", () => {
    expect(streamNeighbor(null, 0, 1)).toBeNull();
  });
});
