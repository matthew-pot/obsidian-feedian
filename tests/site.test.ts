// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { parseFeed } from "../src/feeds/parse";
import {
  articleLikeUrl,
  articleLinks,
  googleNewsMarket,
  googleNewsParams,
  googleNewsSiteUrl,
  googleSourceName,
  isGoogleNewsLink,
  mergeNews,
  pageMeta,
  parseSitemap,
  pickChildSitemaps,
  sitemapCandidates,
  stripSource,
  titleFromUrl,
} from "../src/feeds/site";

const GOOGLE = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0"><channel><title>"site:example.org" - Google News</title>
<item><title>Daily Update, December 14 - Example Institute</title>
<link>https://news.google.com/rss/articles/CBMiAAA?oc=5</link><guid isPermaLink="false">CBMiAAA</guid>
<pubDate>Tue, 15 Dec 2026 01:25:23 GMT</pubDate>
<description>&lt;a href="https://news.google.com/rss/articles/CBMiAAA?oc=5"&gt;Daily Update, December 14&lt;/a&gt;&amp;nbsp;&amp;nbsp;&lt;font color="#6f6f6f"&gt;Example Institute&lt;/font&gt;</description>
<source url="https://example.org">Example Institute</source></item>
<item><title>Weekly Map - Example Institute</title>
<link>https://news.google.com/rss/articles/CBMiBBB?oc=5</link><guid isPermaLink="false">CBMiBBB</guid>
<pubDate>Mon, 14 Dec 2026 00:28:21 GMT</pubDate><description>x</description>
<source url="https://example.org">Example Institute</source></item>
</channel></rss>`;

const BING = `<?xml version="1.0" encoding="utf-8"?>
<rss version="2.0" xmlns:News="https://www.bing.com/news/search?q=example&amp;format=rss"><channel><title>site:example.org</title>
<item><title>Daily Update, December 14</title>
<link>http://www.bing.com/news/apiclick.aspx?ref=FexRss&amp;aid=&amp;tid=1&amp;url=https%3a%2f%2fexample.org%2fresearch%2fdaily-update-december-14&amp;c=1</link>
<description>The first lines of the daily update.</description><pubDate>Mon, 14 Dec 2026 17:55:00 GMT</pubDate>
<News:Source>example.org</News:Source><News:Image>http://www.bing.com/th?id=ONUT.abc&amp;pid=News</News:Image></item>
<item><title>Special Report on Something</title>
<link>http://www.bing.com/news/apiclick.aspx?ref=FexRss&amp;url=https%3a%2f%2fexample.org%2fresearch%2fspecial-report-on-something&amp;c=2</link>
<description>Only Bing has this one.</description><pubDate>Sun, 13 Dec 2026 10:00:00 GMT</pubDate></item>
<item><title>Elsewhere</title>
<link>http://www.bing.com/news/apiclick.aspx?url=https%3a%2f%2fother.example%2fnews%2fa-b-c&amp;c=3</link>
<description>Another site.</description></item>
</channel></rss>`;

describe("news search for sites without a feed", () => {
  it("builds Google News search feeds for a market", () => {
    expect(googleNewsParams("en-US")).toEqual({ hl: "en-US", gl: "US", ceid: "US:en" });
    expect(googleNewsParams("ja-JP")).toEqual({ hl: "ja", gl: "JP", ceid: "JP:ja" });
    expect(googleNewsParams("zh-TW").ceid).toBe("TW:zh-Hant");
    expect(googleNewsParams("pt-BR").ceid).toBe("BR:pt-419");
    const url = googleNewsSiteUrl("example.org", "en-GB");
    expect(url).toBe("https://news.google.com/rss/search?q=site%3Aexample.org&hl=en-GB&gl=GB&ceid=GB%3Aen");
    expect(googleNewsMarket(url)).toBe("en-GB");
    expect(isGoogleNewsLink("https://news.google.com/rss/articles/CBMiAAA")).toBe(true);
    expect(isGoogleNewsLink("https://example.org/a")).toBe(false);
  });

  it("strips the source from Google titles", () => {
    expect(googleSourceName(GOOGLE)).toBe("Example Institute");
    expect(stripSource("Daily Update - Example Institute", "Example Institute")).toBe("Daily Update");
    expect(stripSource("A - B", "Example Institute")).toBe("A - B");
  });

  it("adds Bing's summary, original link and picture to the same Google article, and keeps Bing-only ones", () => {
    const items = mergeNews(parseFeed(GOOGLE, "https://news.google.com/rss/search"), "Example Institute", parseFeed(BING, "https://www.bing.com/news/search"), "example.org");
    expect(items.map((i) => i.title)).toEqual(["Daily Update, December 14", "Weekly Map", "Special Report on Something"]);
    const [daily, map, special] = items;
    expect(daily?.guid).toBe("CBMiAAA");
    expect(daily?.link).toBe("https://example.org/research/daily-update-december-14");
    expect(daily?.summary).toBe("The first lines of the daily update.");
    expect(daily?.thumbnail).toBe("https://www.bing.com/th?id=ONUT.abc&pid=News");
    // Bing に無い記事：Google のリンクのまま、説明は使わない
    expect(map?.link).toBe("https://news.google.com/rss/articles/CBMiBBB?oc=5");
    expect(map?.summary).toBe("");
    expect(special?.guid).toBe("https://example.org/research/special-report-on-something");
  });

  it("works with only one of the two searches", () => {
    expect(mergeNews(null, "", parseFeed(BING, "https://www.bing.com/news/search"), "example.org")).toHaveLength(2);
    expect(mergeNews(parseFeed(GOOGLE, "https://news.google.com/rss/search"), "Example Institute", null, "example.org")).toHaveLength(2);
  });
});

describe("sitemaps", () => {
  it("reads pages with dates and news titles", () => {
    const xml = `<?xml version="1.0"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:news="http://www.google.com/schemas/sitemap-news/0.9">
      <url><loc>https://example.org/2026/12/first-post-here</loc><lastmod>2026-12-14T10:00:00Z</lastmod></url>
      <url><loc>https://example.org/news/a-news-story</loc><news:news><news:publication_date>2026-12-15</news:publication_date><news:title>A news story</news:title></news:news></url>
    </urlset>`;
    const sm = parseSitemap(xml);
    expect(sm?.urls).toEqual([
      { loc: "https://example.org/2026/12/first-post-here", date: "2026-12-14T10:00:00Z", title: null },
      { loc: "https://example.org/news/a-news-story", date: "2026-12-15", title: "A news story" },
    ]);
    expect(parseSitemap("<html><body>no</body></html>")).toBeNull();
  });

  it("picks the newest post sitemaps from an index", () => {
    const sm = parseSitemap(`<?xml version="1.0"?><sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
      <sitemap><loc>https://example.org/category-sitemap.xml</loc><lastmod>2026-12-15</lastmod></sitemap>
      <sitemap><loc>https://example.org/post-sitemap1.xml</loc><lastmod>2025-01-01</lastmod></sitemap>
      <sitemap><loc>https://example.org/post-sitemap2.xml</loc><lastmod>2026-12-14</lastmod></sitemap>
    </sitemapindex>`);
    expect(pickChildSitemaps(sm?.sitemaps ?? [], 1)).toEqual(["https://example.org/post-sitemap2.xml"]);
  });

  it("looks in robots.txt first", () => {
    const list = sitemapCandidates("https://example.org", "User-agent: *\nSitemap: https://example.org/my-sitemap.xml\n");
    expect(list[0]).toBe("https://example.org/my-sitemap.xml");
    expect(list).toContain("https://example.org/sitemap.xml");
  });
});

describe("article links on a page", () => {
  it("tells article URLs from section pages", () => {
    expect(articleLikeUrl("https://example.org/2026/12/14/something", "example.org")).toBe(true);
    expect(articleLikeUrl("https://www.example.org/research/a-long-article-title", "example.org")).toBe(true);
    expect(articleLikeUrl("https://example.org/news/123456", "example.org")).toBe(true);
    expect(articleLikeUrl("https://example.org/about-us-and-team", "example.org")).toBe(true);
    expect(articleLikeUrl("https://example.org/category/world-news-today", "example.org")).toBe(false);
    expect(articleLikeUrl("https://example.org/research", "example.org")).toBe(false);
    expect(articleLikeUrl("https://other.example/a-long-article-title", "example.org")).toBe(false);
    expect(articleLikeUrl("https://example.org/files/report-2026-final.pdf", "example.org")).toBe(false);
  });

  it("lists article links in page order, without navigation and duplicates", () => {
    const html = `<html><body><nav><a href="/2026/12/menu-link-in-nav">A link in the navigation</a></nav>
      <main><a href="/research/first-article-title">First article title</a>
      <a href="/research/first-article-title#comments">First article title (comments)</a>
      <a href="/tag/some-tag-name">Some tag name here</a>
      <a href="https://example.org/research/second-article-title"><img src="x.jpg" alt="Second article picture"></a>
      <a href="/research/third-article-title">Go</a></main></body></html>`;
    expect(articleLinks(html, "https://example.org/")).toEqual(["https://example.org/research/first-article-title", "https://example.org/research/second-article-title"]);
  });
});

describe("article pages", () => {
  it("reads title, description, picture and date", () => {
    const html = `<html><head><title>Fallback | Site</title>
      <meta property="og:title" content="The Title">
      <meta property="og:description" content="What it is about.">
      <meta property="og:image" content="/img/cover.jpg">
      <meta property="og:site_name" content="Example Site">
      <meta property="og:type" content="article">
      <meta property="article:published_time" content="2026-12-14T09:30:00+09:00">
      </head><body></body></html>`;
    expect(pageMeta(html, "https://example.org/research/the-title")).toEqual({
      title: "The Title",
      description: "What it is about.",
      image: "https://example.org/img/cover.jpg",
      published: "2026-12-14T00:30:00.000Z",
      siteName: "Example Site",
      isArticle: true,
    });
  });

  it("reads JSON-LD articles and tells other pages apart", () => {
    const ld = `<html><head><title>T</title><script type="application/ld+json">{"@context":"https://schema.org","@graph":[{"@type":"WebSite"},{"@type":"NewsArticle","headline":"From LD","datePublished":"2026-12-13","image":[{"url":"https://example.org/a.jpg"}]}]}</script></head></html>`;
    const m = pageMeta(ld, "https://example.org/x/y-z-w");
    expect(m.isArticle).toBe(true);
    expect(m.published).toBe("2026-12-13T00:00:00.000Z");
    expect(m.image).toBe("https://example.org/a.jpg");
    expect(pageMeta("<html><head><title>Home</title></head></html>", "https://example.org/").isArticle).toBe(false);
  });

  it("makes a title from the URL when the page can't be read", () => {
    expect(titleFromUrl("https://example.org/research/daily-update-december-14.html")).toBe("Daily update december 14");
  });
});

describe("large sitemaps", () => {
  it("reads tens of thousands of pages without freezing", () => {
    const url = (i: number) => `<url><loc>https://example.org/news/${i}</loc><image:image><image:loc>https://example.org/${i}.jpg</image:loc></image:image><lastmod>2026-12-01</lastmod></url>`;
    const xml = `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">${Array.from({ length: 20000 }, (_, i) => url(i)).join("")}</urlset>`;
    const urls = parseSitemap(xml)?.urls ?? [];
    expect(urls).toHaveLength(20000);
    expect(urls[19999]).toEqual({ loc: "https://example.org/news/19999", date: "2026-12-01", title: null });
  }, 10000);
});
