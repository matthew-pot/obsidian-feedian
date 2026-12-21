// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { planFolders } from "../src/feeds/folders";
import { exportCsv, exportOpml, parseCsv, parseImport, parseImportFile } from "../src/feeds/subs-io";
import type { Subscription } from "../src/types";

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

  it("reads folders in JSON as a name, a list, or labelled objects", () => {
    const read = (o: object) => parseImport(JSON.stringify([{ url: "https://a.example/rss", title: "A", ...o }]))[0]?.folders;
    expect(read({ folder: "News, local" })).toEqual(["News, local"]);
    expect(read({ categories: ["Work", "Fun"] })).toEqual(["Work", "Fun"]);
    expect(read({ categories: [{ id: "x", label: "Work" }, { title: "Fun" }] })).toEqual(["Work", "Fun"]);
    expect(read({ category: { id: 3, title: "Fun" } })).toEqual(["Fun"]);
    expect(read({ categories: [] })).toBeUndefined();
    // 話題で振り分けるときも、知っている名前のフォルダすべてに入る
    expect(parseImport(JSON.stringify([{ url: "https://a.example/rss", categories: ["Work", "Tech", "Science"] }]))[0]).toMatchObject({ group: "technology", also: ["science"] });
  });

  it("reads CSV separated by commas, semicolons or tabs, with or without a header", () => {
    const rows = [["Title", "Feed URL", "Folder"], ["A, b; c", "https://a.example/rss?x=1,2;3", "Must Read"], ["B", "https://b.example/rss", "Tech"]];
    for (const sep of [",", ";", "\t"]) {
      const csv = rows.map((r) => r.map((c) => (/[,;]/.test(c) ? `"${c}"` : c)).join(sep)).join("\r\n");
      for (const text of [csv, `sep=${sep}\r\n${csv}`]) {
        expect(parseImport(text).map((s) => [s.title, s.url, s.folders])).toEqual([
          ["A, b; c", "https://a.example/rss?x=1,2;3", ["Must Read"]],
          ["B", "https://b.example/rss", ["Tech"]],
        ]);
      }
      expect(parseImport(`https://a.example/rss${sep}A\nhttps://b.example/rss${sep}B`).map((s) => [s.url, s.title])).toEqual([["https://a.example/rss", "A"], ["https://b.example/rss", "B"]]);
    }
    // 題に別の区切りがあっても、間違えない
    expect(parseImport("https://a.example/rss,A; b; c\nhttps://b.example/rss,B")[0]?.title).toBe("A; b; c");
    expect(parseImport(`url,title,folders\nhttps://a.example/rss,A,"Work, Fun"`)[0]?.folders).toEqual(["Work", "Fun"]);
  });

  it("recognizes Feedian's own CSV after a spreadsheet app saved it again", () => {
    const subs: Subscription[] = [
      { id: "a", url: "https://a.example/rss", title: "A", kind: "article", group: "word:Rust", also: ["Must Read"] },
      { id: "b", url: "https://b.example/rss", title: "B", kind: "article", group: "=x, y" },
    ];
    const rows = parseCsv(exportCsv(subs));
    const want = parseImport(exportCsv(subs));
    expect(want.map((s) => [s.group, s.also, s.folders])).toEqual([["word:Rust", ["Must Read"], undefined], ["=x, y", undefined, undefined]]);
    const save = (r: string[][], sep: string) => r.map((x) => x.map((c) => `"${c}"`).join(sep)).join("\r\n");
    for (const sep of [",", ";", "\t"]) expect(parseImport(save(rows, sep))).toEqual(want);
    expect(parseImport(save(rows.map((r) => [...r].reverse()), ";"))).toEqual(want);
    // watch の列が無い、古い版の書き出し
    expect(parseImport(save(rows.map((r) => r.slice(0, -1)), ","))).toEqual(want);
  });

  it("collects every folder of a feed, and none from Feedian's own OPML", () => {
    const feed = `<outline type="rss" text="A" xmlUrl="https://a.example/rss"/>`;
    const opml = `<opml version="1.0"><body><outline text="Work">${feed}</outline><outline text="Fun">${feed}</outline></body></opml>`;
    expect(parseImport(opml)).toMatchObject([{ url: "https://a.example/rss", folders: ["Work", "Fun"] }]);
    const own = exportOpml([{ id: "a", url: "https://a.example/rss", title: "A", kind: "article", group: "Work" }], (g) => g);
    expect(parseImport(own)).toEqual([{ url: "https://a.example/rss", title: "A", kind: "article", group: "Work" }]);
  });
});
