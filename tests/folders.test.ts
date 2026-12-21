// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { planFolders } from "../src/feeds/folders";
import { exportOpml, parseImport, parseImportFile } from "../src/feeds/subs-io";

describe("folders of other readers as columns", () => {
  it("keeps names and order, and uses a field's column only for the field itself", () => {
    const { keys, added } = planFolders(["Must Read", "Tech", "Marketing", "仕事"], []);
    expect([...keys]).toEqual([["Must Read", "Must Read"], ["Tech", "technology"], ["Marketing", "Marketing"], ["仕事", "仕事"]]);
    expect(added.map((c) => c.label)).toEqual(["Must Read", "Tech", "Marketing", "仕事"]);
  });

  it("puts a folder into an existing column of the same name", () => {
    const { keys, added } = planFolders(["must-read", "Law", "Science"], [
      { key: "Must Read", label: "Must Read" },
      { key: "law", label: "Law" },
      { key: "science", label: "My science" },
    ]);
    expect([...keys.values()]).toEqual(["Must Read", "law", "science"]);
    expect(added).toEqual([]);
  });

  it("merges spellings of one name, keeps symbol-only names apart, and never makes a note or tag column", () => {
    const { keys, added } = planFolders(["Work", "work", "tag:x", "note: y", "__", "//"], []);
    expect([...keys.values()]).toEqual(["Work", "Work", "tag x", "note y", "__", "//"]);
    expect(added).toHaveLength(5);
  });

  it("keeps the order of the folders in the file, even when a feed is in several", () => {
    const feed = (n: string) => `<outline type="rss" text="${n}" xmlUrl="https://${n}.example/rss"/>`;
    const opml = `<opml version="1.0"><body><outline text="One">${feed("a")}</outline><outline text="Two">${feed("b")}</outline><outline text="Three">${feed("a")}</outline></body></opml>`;
    expect(parseImportFile(opml).folders).toEqual(["One", "Two", "Three"]);
  });

  it("collects every folder of a feed, and none from Feedian's own OPML", () => {
    const feed = `<outline type="rss" text="A" xmlUrl="https://a.example/rss"/>`;
    const opml = `<opml version="1.0"><body><outline text="Work">${feed}</outline><outline text="Fun">${feed}</outline></body></opml>`;
    expect(parseImport(opml)).toMatchObject([{ url: "https://a.example/rss", folders: ["Work", "Fun"] }]);
    const own = exportOpml([{ id: "a", url: "https://a.example/rss", title: "A", kind: "article", group: "Work" }], (g) => g);
    expect(parseImport(own)).toEqual([{ url: "https://a.example/rss", title: "A", kind: "article", group: "Work" }]);
  });
});
