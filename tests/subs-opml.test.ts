// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { exportOpml, groupFor, parseImport } from "../src/feeds/subs-io";
import type { Subscription } from "../src/types";

const subs: Subscription[] = [
  { id: "a1", url: "https://example.com/feed.xml?a=1&b=2", title: 'Tom & Jerry <"news">', siteUrl: "https://example.com/", lang: "en", kind: "article", group: "science", fulltext: "page" },
  { id: "a2", url: "https://www.youtube.com/feeds/videos.xml?playlist_id=UULFabcdefghijklmnopqrstuv", title: "Videos", kind: "video", group: "" },
  { id: "a3", url: "x:list:123", title: "An X list", kind: "article", group: "X", fulltext: "none" },
];

describe("OPML export and import", () => {
  const label = (g: string) => (g === "science" ? "Science" : g);

  it("writes OPML 2.0 with a folder per column, escaped attributes, and no X subscriptions", () => {
    const opml = exportOpml(subs, label, new Date("2026-12-14T00:00:00Z"));
    expect(opml.startsWith('<?xml version="1.0" encoding="UTF-8"?>\n<opml version="2.0"')).toBe(true);
    expect(opml).toContain('<outline text="Science" title="Science">');
    expect(opml).toContain('xmlUrl="https://example.com/feed.xml?a=1&amp;b=2"');
    expect(opml).toContain('text="Tom &amp; Jerry &lt;&quot;news&quot;&gt;"');
    expect(opml).not.toContain("x:list");
    // XML として読める
    const doc = new DOMParser().parseFromString(opml, "application/xml");
    expect(doc.getElementsByTagName("parsererror").length).toBe(0);
  });

  it("writes a feed in several columns to each folder, and reads it back as one", () => {
    const two: Subscription[] = [{ id: "b1", url: "https://example.org/feed", title: "Example", kind: "article", group: "science", also: ["law"] }];
    const opml = exportOpml(two, label);
    expect(opml.match(/xmlUrl=/g)).toHaveLength(2);
    expect(parseImport(opml)).toEqual([{ url: "https://example.org/feed", title: "Example", kind: "article", group: "science", also: ["law"] }]);
  });

  it("round-trips Feedian's own OPML, keeping columns, kind and full-text setting", () => {
    expect(parseImport(exportOpml(subs, label))).toEqual([
      { url: "https://example.com/feed.xml?a=1&b=2", title: 'Tom & Jerry <"news">', siteUrl: "https://example.com/", lang: "en", kind: "article", group: "science", fulltext: "page" },
      { url: "https://www.youtube.com/feeds/videos.xml?playlist_id=UULFabcdefghijklmnopqrstuv", title: "Videos", kind: "video", group: "" },
    ]);
  });

  it("reads OPML from other readers: nested folders, folder names as columns, unknown folders dropped", () => {
    const opml = `<?xml version="1.0"?>
<opml version="1.0"><head><title>Export</title></head><body>
  <outline text="Tech" title="Tech">
    <outline text="Gadgets">
      <outline type="rss" text="A" xmlUrl="https://a.example/rss" htmlUrl="https://a.example/"/>
    </outline>
    <outline type="rss" text="B" title="B title" xmlUrl="https://b.example/atom.xml"/>
  </outline>
  <outline text="Misc stuff"><outline type="rss" text="C" xmlUrl="https://c.example/feed"/></outline>
  <outline type="rss" text="D" xmlUrl="https://d.example/feed" category="/Sports"/>
  <outline type="rss" text="E" xmlUrl="javascript:alert(1)"/>
  <outline type="rss" text="B again" xmlUrl="https://b.example/atom.xml"/>
</body></opml>`;
    const list = parseImport(opml);
    expect(list.map((s) => [s.url, s.title, s.group])).toEqual([
      // いちばん内側のフォルダ（Gadgets）で決める
      ["https://a.example/rss", "A", groupFor("Gadgets")],
      ["https://b.example/atom.xml", "B title", groupFor("Tech")],
      ["https://c.example/feed", "C", ""],
      ["https://d.example/feed", "D", groupFor("Sports")],
    ]);
    expect(list[0]?.siteUrl).toBe("https://a.example/");
    // 元のフォルダの名前も残す（category 属性はフォルダではない）
    expect(list.map((s) => s.folders)).toEqual([["Gadgets"], ["Tech"], ["Misc stuff"], undefined]);
  });

  it("reports a file that is not OPML", () => {
    expect(() => parseImport("<html><body>no</body></html>")).toThrow("invalid OPML");
    expect(() => parseImport("<opml><body>")).toThrow("invalid OPML");
  });
});
