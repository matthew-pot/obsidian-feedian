// @vitest-environment jsdom
import { describe, it, expect } from "vitest";
import { rankFound, resolveSource, type FoundFeed } from "../src/feeds/discover";

const iso = (daysAgo: number) => new Date(Date.now() - daysAgo * 86400000).toUTCString();
const rss = (title: string, ages: number[]) =>
  `<?xml version="1.0"?><rss version="2.0"><channel><title>${title}</title><link>https://ex.com/</link>${ages
    .map((a, i) => `<item><title>A${i}</title><link>https://ex.com/${i}</link><pubDate>${iso(a)}</pubDate><description>x</description></item>`)
    .join("")}</channel></rss>`;
const src = (o: Partial<{ site: string; feed: string; youtube: string; name: string; why: string }>) => ({ site: "", feed: "", youtube: "", name: "", why: "", ...o });

describe("resolveSource", () => {
  it("finds a feed at a common path when the page has no link", async () => {
    const pages: Record<string, string> = { "https://ex.com/": "<html><head></head></html>", "https://ex.com/feed": rss("Ex", [0, 1, 2]) };
    const f = await resolveSource(src({ site: "https://ex.com/", why: "good" }), (u) => Promise.resolve(pages[u] ? { status: 200, text: pages[u] } : { status: 404, text: "" }));
    expect(f?.url).toBe("https://ex.com/feed");
    expect(f?.title).toBe("Ex");
    expect(f?.why).toBe("good");
  });
  it("follows the page's alternate link first", async () => {
    const pages: Record<string, string> = {
      "https://ex.com/": `<html><head><link rel="alternate" type="application/rss+xml" href="/news.xml"></head></html>`,
      "https://ex.com/news.xml": rss("News", [0, 3]),
    };
    const f = await resolveSource(src({ site: "https://ex.com/" }), (u) => Promise.resolve(pages[u] ? { status: 200, text: pages[u] } : { status: 404, text: "" }));
    expect(f?.url).toBe("https://ex.com/news.xml");
  });
  it("skips feeds that stopped updating", async () => {
    const pages: Record<string, string> = { "https://ex.com/feed": rss("Old", [400, 500]) };
    const f = await resolveSource(src({ feed: "https://ex.com/feed" }), (u) => Promise.resolve(pages[u] ? { status: 200, text: pages[u] } : { status: 404, text: "" }));
    expect(f).toBeNull();
  });
  it("turns a YouTube handle into the feed without Shorts", async () => {
    const id = "UCLA_DiR1FfKNvjuUpBHmylQ";
    const uploads = `https://www.youtube.com/feeds/videos.xml?playlist_id=UULF${id.slice(2)}`;
    const atom = `<?xml version="1.0"?><feed xmlns="http://www.w3.org/2005/Atom" xmlns:yt="http://www.youtube.com/xml/schemas/2015"><title>Videos</title><entry><id>yt:video:a</id><yt:videoId>a</yt:videoId><title>V</title><link rel="alternate" href="https://www.youtube.com/watch?v=a"/><published>${new Date().toISOString()}</published></entry></feed>`;
    const pages: Record<string, string> = { "https://www.youtube.com/@NASA": `<link rel="alternate" href="https://www.youtube.com/feeds/videos.xml?channel_id=${id}">`, [uploads]: atom };
    const f = await resolveSource(src({ youtube: "@NASA", name: "NASA" }), (u) => Promise.resolve(pages[u] ? { status: 200, text: pages[u] } : { status: 404, text: "" }));
    expect(f?.url).toBe(uploads);
    expect(f?.kind).toBe("video");
    expect(f?.title).toBe("NASA");
  });
});

describe("rankFound", () => {
  it("puts articles in the query's language first and videos last, keeping the order otherwise", () => {
    const f = (url: string, language: string, kind: FoundFeed["kind"] = "article"): FoundFeed => ({ url, title: url, siteUrl: "", language, kind, perDay: 1, why: "" });
    const list = [f("video-ja", "ja", "video"), f("en-1", "en-US"), f("unknown", ""), f("ja-1", "ja"), f("ja-2", "ja")];
    expect(rankFound(list, (l) => l.startsWith("ja")).map((x) => x.url)).toEqual(["ja-1", "ja-2", "en-1", "unknown", "video-ja"]);
    expect(list[0]?.url).toBe("video-ja");
  });
});
