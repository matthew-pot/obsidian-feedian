// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { Graph, labelPropagation, personalizedPageRank } from "../src/graph/graph";
import { parseFeed, discoverFeeds, discoverIcons, youtubeFeedUrl, youtubeNoShorts } from "../src/feeds/parse";
import { resolveTag, suggestFeeds, type Catalog } from "../src/catalog/catalog";
import { RelatedEngine } from "../src/related/engine";
import { tokenize } from "../src/related/terms";
import { readFileSync } from "fs";

describe("graph", () => {
  it("ranks near nodes higher and penalizes hubs", () => {
    const g = new Graph();
    g.addEdge("s", "k:rare", 1);
    g.addEdge("k:rare", "a", 1);
    g.addEdge("s", "k:hub", 1);
    for (let i = 0; i < 10; i++) g.addEdge("k:hub", `x${i}`, 1);
    g.addEdge("k:hub", "b", 1);
    const pr = personalizedPageRank(g, new Map([["s", 1]]), { stepWeight: (v) => (v.startsWith("k:") ? 1 / g.degree(v) : 1) });
    expect(pr.get("a")!).toBeGreaterThan(pr.get("b")!);
  });
  it("finds two communities", () => {
    const g = new Graph();
    g.addEdge("a", "b"); g.addEdge("b", "c"); g.addEdge("a", "c");
    g.addEdge("x", "y"); g.addEdge("y", "z"); g.addEdge("x", "z");
    const l = labelPropagation(g, ["a", "b", "c", "x", "y", "z"]);
    expect(l.get("a")).toBe(l.get("c"));
    expect(l.get("a")).not.toBe(l.get("x"));
  });
});

describe("feeds", () => {
  it("parses RSS with content:encoded", () => {
    const xml = `<?xml version="1.0"?><rss version="2.0" xmlns:content="http://purl.org/rss/1.0/modules/content/"><channel><title>T</title><link>https://ex.com/</link>
      <item><title>Hello</title><link>https://ex.com/a</link><guid>g1</guid><pubDate>Fri, 11 Dec 2026 10:00:00 GMT</pubDate>
      <description>short &lt;b&gt;sum&lt;/b&gt;</description><content:encoded><![CDATA[<p>Long body</p><img src="/i.png">]]></content:encoded></item></channel></rss>`;
    const f = parseFeed(xml, "https://ex.com/feed");
    expect(f.title).toBe("T");
    expect(f.items[0]?.html).toContain("Long body");
    expect(f.items[0]?.summary).toBe("short sum");
    expect(f.items[0]?.thumbnail).toBe("https://ex.com/i.png");
    expect(f.items[0]?.published).toBe("2026-12-11T10:00:00.000Z");
  });
  it("parses a YouTube Atom feed", () => {
    const xml = `<?xml version="1.0"?><feed xmlns="http://www.w3.org/2005/Atom" xmlns:yt="http://www.youtube.com/xml/schemas/2015" xmlns:media="http://search.yahoo.com/mrss/">
      <title>Chan</title><link rel="alternate" href="https://www.youtube.com/channel/UCx"/>
      <entry><id>yt:video:abc</id><yt:videoId>abc</yt:videoId><title>Vid</title><link rel="alternate" href="https://www.youtube.com/watch?v=abc"/>
      <published>2026-12-01T00:00:00+00:00</published><media:group><media:thumbnail url="https://i.ytimg.com/vi/abc/hqdefault.jpg"/><media:description>Line1
Line2</media:description></media:group></entry></feed>`;
    const f = parseFeed(xml, "https://www.youtube.com/feeds/videos.xml?channel_id=UCx");
    expect(f.items[0]?.videoId).toBe("abc");
    expect(f.items[0]?.thumbnail).toContain("ytimg");
    expect(f.items[0]?.summary).toBe("Line1 Line2");
  });
  it("discovers feeds and converts YouTube URLs", () => {
    expect(discoverFeeds(`<html><head><link rel="alternate" type="application/rss+xml" href="/feed"></head></html>`, "https://ex.com/x")).toEqual(["https://ex.com/feed"]);
    // チャンネルは、ショートとライブを除いた再生リスト（UULF）のフィードにする
    expect(youtubeFeedUrl("https://www.youtube.com/channel/UCLA_DiR1FfKNvjuUpBHmylQ")).toBe(
      "https://www.youtube.com/feeds/videos.xml?playlist_id=UULFLA_DiR1FfKNvjuUpBHmylQ",
    );
    expect(youtubeNoShorts("https://www.youtube.com/feeds/videos.xml?channel_id=UCLA_DiR1FfKNvjuUpBHmylQ")).toBe(
      "https://www.youtube.com/feeds/videos.xml?playlist_id=UULFLA_DiR1FfKNvjuUpBHmylQ",
    );
    expect(youtubeNoShorts("https://example.com/feed")).toBeNull();
  });
});

describe("catalog", () => {
  const catalog = JSON.parse(readFileSync("catalog/feeds.json", "utf8")) as Catalog;
  it("resolves tags in any language", () => {
    expect(resolveTag("機械学習")).toBe("machine-learning");
    expect(resolveTag("Machine Learning")).toBe("machine-learning");
    expect(resolveTag("#AI")).toBe("ai-data");
    expect(resolveTag("Wissenschaft")).toBe("science");
  });
  it("suggests feeds by tag with language quotas", () => {
    const s = suggestFeeds(catalog, ["機械学習", "ゲーム"], { languages: ["ja", "en"], limit: 6 });
    expect(s.length).toBe(6);
    expect(s.some((x) => x.feed.lang === "ja")).toBe(true);
    expect(s.some((x) => x.feed.lang === "en")).toBe(true);
    expect(s.every((x) => x.feed.status !== "stopped")).toBe(true);
    expect(s.some((x) => x.feed.tags.includes("machine-learning"))).toBe(true);
  });
});

describe("related", () => {
  it("tokenizes Japanese", () => {
    const t = tokenize("睡眠と記憶の定着について研究が進んでいる", "ja");
    expect(t).toContain("睡眠");
    expect(t).toContain("記憶");
  });
  it("ranks notes sharing rare terms and follows links", () => {
    const e = new RelatedEngine();
    e.upsert({ id: "art", kind: "article", title: "Sleep and memory", text: "Sleep helps memory consolidation in the hippocampus. Researchers studied sleep.", lang: "en" });
    e.upsert({ id: "sleeplog", kind: "note", title: "Sleep log", text: "My sleep log. sleep hours and memory notes", links: ["study"], lang: "en" });
    e.upsert({ id: "study", kind: "note", title: "Study record", text: "Study hours, flashcards", links: ["sleeplog"], lang: "en" });
    e.upsert({ id: "other", kind: "note", title: "Board games", text: "Rules of board games and dice", lang: "en" });
    e.upsert({ id: "other2", kind: "note", title: "Dice", text: "dice rules", links: ["other"], lang: "en" });
    const r = e.query("art");
    expect(r.notes[0]?.id).toBe("sleeplog");
    expect(r.notes.map((n) => n.id)).not.toContain("other");
  });
});

import { parseFeedDate } from "../src/feeds/dates";
describe("feed dates in other languages", () => {
  it.each([
    ["Sen, 13 Des 2026 08:00:00 +0700", "2026-12-13"],
    ["13 Des 2026 08:00:00 +0700", "2026-12-13"],
    ["Mon, 05 Mai 2026 10:00:00 +0200", "2026-05-05"],
    ["mar., 03 févr. 2026 10:00:00 +0100", "2026-02-03"],
    ["Tue, 01 Dec 2026 10:00:00 GMT", "2026-12-01"],
    ["2026-12-01T10:00:00Z", "2026-12-01"],
  ])("%s", (s, day) => expect(new Date(parseFeedDate(s)).toISOString().slice(0, 10)).toBe(day));
});

import { I18n, dateLocale } from "../src/i18n";
import { formatDateTime, formatTime, timeAgo } from "../src/view/time";
describe("date notation follows Obsidian's language", () => {
  const old = Date.UTC(2026, 1, 3, 12);
  it("tells English from English (GB)", () => {
    expect(dateLocale("en")).toBe("en-US");
    expect(dateLocale("en-GB")).toBe("en-GB");
    expect(timeAgo(old, dateLocale("en"))).toBe("Feb 3, 2026");
    expect(timeAgo(old, dateLocale("en-GB"))).toBe("3 Feb 2026");
  });
  it("writes ISO dates for Japanese and Chinese, and periods for Korean", () => {
    const at = (lang: string) => {
      const i = new I18n(lang);
      return timeAgo(old, i.locale, i.dateStyle);
    };
    for (const lang of ["ja", "zh", "zh-TW", "zh-HK", "yue", "nan-TW", "mn"]) expect(at(lang)).toBe("2026-02-03");
    // モンゴル語は表示は英語のまま
    expect(new I18n("mn").t("popup.translate")).toBe("Translate");
    expect(at("ko")).toBe("2026. 02. 03.");
    expect(new I18n("yue").t("popup.translate")).toBe(new I18n("zh-TW").t("popup.translate"));
  });
  it("uses DD/MM/YYYY when Obsidian's language is not translated (the interface falls back to English)", () => {
    for (const lang of ["ru", "pl", "tr", "vi"]) {
      const i = new I18n(lang);
      expect(i.t("popup.translate")).toBe("Translate");
      expect(i.dateStyle).toBe("dmy");
      expect(timeAgo(old, i.locale, i.dateStyle)).toBe("03/02/2026");
      expect(timeAgo(Date.now() - 2 * 3600e3, i.locale, i.dateStyle)).toBe("2 hr ago");
    }
    expect(new I18n("en").dateStyle).toBe("locale");
    expect(new I18n("en-GB").dateStyle).toBe("locale");
  });
});

describe("times are 24-hour everywhere", () => {
  const evening = new Date(2026, 11, 13, 21, 5).getTime();
  const morning = new Date(2026, 11, 13, 9, 5).getTime();
  it.each(["en", "en-GB", "ja", "ko", "zh", "ar", "hi", "ru", "mn"])("%s", (lang) => {
    const i = new I18n(lang);
    expect(formatTime(evening)).toBe("21:05");
    expect(formatTime(morning)).toBe("09:05");
    const s = formatDateTime(evening, i.locale, i.dateStyle);
    expect(s.endsWith(" 21:05")).toBe(true);
    expect(s).not.toMatch(/AM|PM|午後|오후|下午|م\b/);
  });
  it("puts the time after the date", () => {
    expect(formatDateTime(evening, "ja", "iso")).toBe("2026-12-13 21:05");
    expect(formatDateTime(evening, "ko", "ko")).toBe("2026. 12. 13. 21:05");
    expect(formatDateTime(evening, "en-US", "locale")).toBe("Dec 13, 2026 21:05");
  });
});

describe("discoverIcons", () => {
  it("prefers a small square icon, then other icons, then apple-touch-icon", () => {
    const html = `<head>
      <link rel="apple-touch-icon" href="/apple.png">
      <link rel="icon" sizes="192x192" href="/big.png">
      <link rel="shortcut icon" href="/favicon.ico">
      <link rel="icon" type="image/png" sizes="32x32" href="https://cdn.ex.com/32.png">
      <link rel="stylesheet" href="/style.css">
    </head>`;
    expect(discoverIcons(html, "https://ex.com/news/")).toEqual([
      "https://cdn.ex.com/32.png",
      "https://ex.com/favicon.ico",
      "https://ex.com/big.png",
      "https://ex.com/apple.png",
    ]);
  });
  it("returns nothing when the page has no icon", () => {
    expect(discoverIcons("<head><title>x</title></head>", "https://ex.com/")).toEqual([]);
  });
});

describe("katakana words", () => {
  it("keeps a katakana word whole, so a fragment does not match other words", () => {
    expect(tokenize("プラグインの使い方", "ja")).toContain("プラグイン");
    expect(tokenize("プラグインの使い方", "ja")).not.toContain("イン");
    // 間に別の文字があれば、つながない
    expect(tokenize("ローカル・ファースト", "ja")).not.toContain("ローカルファースト");
  });
});
