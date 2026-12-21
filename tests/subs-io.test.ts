import { describe, expect, it } from "vitest";
import { exportCsv, exportJson, groupFor, parseCsv, parseImport } from "../src/feeds/subs-io";
import type { Subscription } from "../src/types";

const subs: Subscription[] = [
  { id: "a1", url: "https://example.com/feed.xml", title: "Example, \"quoted\" news", siteUrl: "https://example.com/", lang: "en", kind: "article", group: "science", fulltext: "page", etag: "x", lastError: "HTTP 500" },
  { id: "a2", url: "https://www.youtube.com/feeds/videos.xml?playlist_id=UULFabcdefghijklmnopqrstuv", title: "=Video channel", kind: "video", group: "" },
];

describe("subscriptions export and import", () => {
  it("round-trips through JSON, without ids or fetch state", () => {
    const json = exportJson(subs, new Date("2026-12-14T00:00:00Z"));
    expect(json).toContain('"format": "feedian-subscriptions"');
    expect(json).not.toContain("etag");
    expect(json).not.toContain("a1");
    expect(parseImport(json)).toEqual([
      { url: "https://example.com/feed.xml", title: 'Example, "quoted" news', siteUrl: "https://example.com/", lang: "en", kind: "article", group: "science", fulltext: "page" },
      { url: "https://www.youtube.com/feeds/videos.xml?playlist_id=UULFabcdefghijklmnopqrstuv", title: "=Video channel", kind: "video", group: "" },
    ]);
  });

  it("round-trips through CSV with quotes, commas and a BOM, and guards against formulas", () => {
    const csv = exportCsv(subs);
    expect(csv.startsWith("﻿url,title,site_url,lang,kind,group,fulltext,watch\r\n")).toBe(true);
    expect(csv).toContain('"Example, ""quoted"" news"');
    // 表計算ソフトで数式にならないよう ' を付け、読み込むときに外す
    expect(csv).toContain("'=Video channel");
    const back = parseImport(csv);
    expect(back.map((s) => s.title)).toEqual(['Example, "quoted" news', "=Video channel"]);
    expect(back[0]).toMatchObject({ url: "https://example.com/feed.xml", lang: "en", group: "science", fulltext: "page" });
  });

  it("keeps a feed that is in several columns as one subscription", () => {
    const two: Subscription[] = [{ id: "b1", url: "https://example.org/feed", title: "Example", kind: "article", group: "science", also: ["law", "word:Example"] }];
    for (const text of [exportJson(two), exportCsv(two)]) {
      expect(parseImport(text)).toEqual([{ url: "https://example.org/feed", title: "Example", kind: "article", group: "science", also: ["law", "word:Example"] }]);
    }
  });

  it("parses CSV cells with line breaks inside quotes", () => {
    expect(parseCsv('a,"b\nc",d\r\ne,f,g\n')).toEqual([
      ["a", "b\nc", "d"],
      ["e", "f", "g"],
    ]);
  });

  it("reads other shapes: a plain list of objects, other column names, and CSV without a header", () => {
    expect(parseImport(JSON.stringify([{ xmlUrl: "https://a.example/rss", text: "A", htmlUrl: "https://a.example/", category: "Tech" }]))).toEqual([
      { url: "https://a.example/rss", title: "A", siteUrl: "https://a.example/", kind: "article", group: "technology", folders: ["Tech"] },
    ]);
    expect(parseImport("Feed URL,Name\nhttps://b.example/feed,B\n")).toMatchObject([{ url: "https://b.example/feed", title: "B" }]);
    expect(parseImport("https://c.example/feed,C\nhttps://d.example/atom.xml\n").map((s) => s.url)).toEqual(["https://c.example/feed", "https://d.example/atom.xml"]);
  });

  it("skips rows without an http(s) address and merges the same address", () => {
    const list = parseImport("url\njavascript:alert(1)\nnot a url\nhttps://e.example/feed\nhttps://e.example/feed\n");
    expect(list.map((s) => s.url)).toEqual(["https://e.example/feed"]);
  });

  it("turns another reader's folder names into Feedian columns, and drops unknown ones", () => {
    expect(groupFor("Tech")).toBe("technology");
    expect(groupFor("テクノロジー")).toBe("technology");
    expect(groupFor("")).toBe("");
    expect(groupFor("Misc stuff")).toBe("");
    // 細かい話題は上の分野の列にする
    expect(groupFor("tennis")).toBe(groupFor("sports"));
    expect(parseImport("url,category\nhttps://f.example/feed,Misc stuff\n")[0]?.group).toBe("");
  });

  it("keeps the columns of Feedian's own files as they are", () => {
    const own: Subscription[] = [{ id: "x1", url: "x:list:123", title: "A list", kind: "article", group: "X", fulltext: "none" }];
    expect(parseImport(exportJson(own))).toEqual([{ url: "x:list:123", title: "A list", kind: "article", group: "X", fulltext: "none" }]);
    expect(parseImport(exportCsv(own))[0]?.group).toBe("X");
    // ほかの形の X 以外の x: は通さない
    expect(parseImport("url\nx:anything\n")).toEqual([]);
  });

  it("reports broken JSON", () => {
    expect(() => parseImport("{ broken")).toThrow("invalid JSON");
    expect(() => parseImport('{"nothing": 1}')).toThrow();
  });
});
