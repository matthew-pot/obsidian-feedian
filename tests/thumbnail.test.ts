// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { articleImages, firstImage, pageImage, pageImageCandidates, siteLogos, usableImage } from "../src/thumbnail";
import { parseFeed } from "../src/feeds/parse";

const URL_ = "https://example.com/news/1";

describe("page image", () => {
  it("prefers og:image and resolves it against the page", () => {
    const html = `<html><head><meta property="og:image" content="/img/hero.jpg"><meta name="twitter:image" content="https://cdn.example.com/t.jpg"></head><body></body></html>`;
    expect(pageImage(html, URL_)).toBe("https://example.com/img/hero.jpg");
  });

  it("falls back to twitter:image, image_src and JSON-LD", () => {
    expect(pageImage(`<head><meta name="twitter:image" content="https://cdn.example.com/t.jpg"></head>`, URL_)).toBe("https://cdn.example.com/t.jpg");
    expect(pageImage(`<head><link rel="image_src" href="https://cdn.example.com/s.png"></head>`, URL_)).toBe("https://cdn.example.com/s.png");
    const ld = { "@context": "https://schema.org", "@graph": [{ "@type": "WebPage" }, { "@type": "NewsArticle", image: [{ url: "https://cdn.example.com/ld.webp" }] }] };
    expect(pageImage(`<head><script type="application/ld+json">${JSON.stringify(ld)}</script></head>`, URL_)).toBe("https://cdn.example.com/ld.webp");
  });

  it("skips icons and logos given as og:image and uses the article's first real picture", () => {
    const html = `<head><meta property="og:image" content="https://example.com/favicon.ico"></head><body><article><img src="/emoji/smile.png"><img src="/a/photo.jpg" width="640"></article></body>`;
    expect(pageImage(html, URL_)).toBe("https://example.com/a/photo.jpg");
  });

  it("returns null when the page has no picture", () => {
    expect(pageImage("<html><body><p>text</p></body></html>", URL_)).toBeNull();
    expect(pageImage("", URL_)).toBeNull();
  });
});

describe("first image in a feed's body", () => {
  it("skips tracking pixels, small icons and emoji", () => {
    const html = `<img src="https://feeds.feedburner.com/~r/x/~4/abc" width="1" height="1"><img src="https://s.w.org/images/core/emoji/14.0.0/72x72/1f600.png"><img src="/i/icon.png" width="16" height="16"><img src="/i/photo.jpg">`;
    expect(firstImage(html, URL_)).toBe("https://example.com/i/photo.jpg");
  });

  it("reads lazy-loaded images from data-src", () => {
    expect(firstImage(`<img src="data:image/gif;base64,R0lGOD" data-src="/lazy.jpg">`, URL_)).toBe("https://example.com/lazy.jpg");
  });

  it("accepts only http(s) pictures", () => {
    expect(usableImage("https://cdn.example.com/a.jpg")).toBe(true);
    expect(usableImage("javascript:alert(1)")).toBe(false);
    expect(usableImage("https://example.com/logo.svg")).toBe(false);
  });
});

describe("feed images", () => {
  it("takes media:content without a type when the address is a picture", () => {
    const xml = `<?xml version="1.0"?><rss version="2.0" xmlns:media="http://search.yahoo.com/mrss/"><channel><title>T</title><item><title>A</title><link>https://example.com/a</link><media:content url="https://cdn.example.com/a.jpg"/></item></channel></rss>`;
    expect(parseFeed(xml, "https://example.com/feed").items[0]?.thumbnail).toBe("https://cdn.example.com/a.jpg");
  });

  it("resolves relative enclosure addresses", () => {
    const xml = `<?xml version="1.0"?><rss version="2.0"><channel><title>T</title><item><title>A</title><link>https://example.com/a</link><enclosure url="/img/a.png" type="image/png"/></item></channel></rss>`;
    expect(parseFeed(xml, "https://example.com/feed").items[0]?.thumbnail).toBe("https://example.com/img/a.png");
  });
});

describe("fallbacks when a picture cannot be shown", () => {
  it("lists og:image first, then meaningful pictures in the article, without duplicates", () => {
    const html = `<head><meta property="og:image" content="https://cdn.example.com/og.jpg"></head><body>
      <header><img src="/brand/logo.png" width="200"></header>
      <article><p><img src="/a/inline.jpg"></p><figure><img src="/a/hero.jpg" width="1200" height="675"></figure>
      <div class="author-box"><img src="/people/me.jpg" width="120"></div><img src="https://cdn.example.com/og.jpg"></article>
      <aside><img src="/ads/banner.jpg" width="300"></aside></body>`;
    expect(pageImageCandidates(html, URL_)).toEqual(["https://cdn.example.com/og.jpg", "https://example.com/a/hero.jpg", "https://example.com/a/inline.jpg"]);
  });

  it("takes the largest picture from srcset", () => {
    const doc = new DOMParser().parseFromString(`<img srcset="/s.jpg 320w, /l.jpg 1280w, /m.jpg 640w" src="/s.jpg">`, "text/html");
    expect(articleImages(doc.body, URL_)).toEqual(["https://example.com/l.jpg"]);
  });

  it("does not use the author's photo from JSON-LD as the article's picture", () => {
    const ld = { "@type": "NewsArticle", author: { "@type": "Person", image: "https://example.com/face.jpg" }, publisher: { logo: { url: "https://example.com/brand.png" } } };
    const html = `<head><script type="application/ld+json">${JSON.stringify(ld)}</script></head>`;
    expect(pageImageCandidates(html, URL_)).toEqual([]);
    expect(siteLogos(html, URL_)[0]).toBe("https://example.com/brand.png");
  });

  it("finds the site's logo: publisher logo, then large icons, and /favicon.ico last", () => {
    const html = `<head><link rel="icon" href="/i-32.png" sizes="32x32"><link rel="apple-touch-icon" href="/touch.png"><link rel="icon" href="/i-192.png" sizes="192x192"></head>`;
    expect(siteLogos(html, URL_)).toEqual(["https://example.com/i-192.png", "https://example.com/touch.png", "https://example.com/i-32.png", "https://example.com/favicon.ico"]);
    expect(siteLogos("", URL_)).toEqual(["https://example.com/favicon.ico"]);
  });
});
