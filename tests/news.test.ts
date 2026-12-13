// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { isNewsFeedUrl, newsFeedQuery, newsFeedUrl, newsLanguage, newsMarket, unwrapNewsLink } from "../src/feeds/news";
import { parseFeed } from "../src/feeds/parse";

describe("keyword news", () => {
  it("picks a Bing market from the language and the regions", () => {
    expect(newsMarket("ja", ["JP"])).toBe("ja-JP");
    expect(newsMarket("en", ["JP", "GB", "US"])).toBe("en-GB");
    expect(newsMarket("en", [])).toBe("en-US");
    expect(newsMarket("pt-BR", ["BR"])).toBe("pt-BR");
    // 中国本土の市場は結果が空なので、簡体字はシンガポール
    expect(newsMarket("zh-Hans", ["CN"])).toBe("zh-SG");
    expect(newsMarket("zh-Hant", ["HK"])).toBe("zh-HK");
    expect(newsMarket("zh-Hant", ["SG"])).toBe("zh-TW");
    expect(newsMarket("fr", ["CA"])).toBe("fr-CA");
    expect(newsMarket("fr", ["US"])).toBe("fr-FR");
  });

  it("reads the language of the keywords among the reading languages", () => {
    expect(newsLanguage("天文", "ja", ["en", "ja"], "en")).toBe("ja");
    expect(newsLanguage("천문", "ko", ["en", "ja"], "en")).toBe("en");
    // ラテン文字だけの短い語は言語を推定できないので、読む言語のうちラテン文字の言語
    expect(newsLanguage("astronomy", "", ["ja", "en"], "ja")).toBe("en");
    expect(newsLanguage("astronomy", "", ["ja"], "ja")).toBe("en");
    expect(newsLanguage("天文", "", ["ja", "en"], "en")).toBe("ja");
    expect(newsLanguage("x", "", [], "de")).toBe("de");
  });

  it("builds and recognizes a news feed URL", () => {
    const url = newsFeedUrl(" 量子 コンピューター ", "ja-JP");
    expect(isNewsFeedUrl(url)).toBe(true);
    expect(newsFeedQuery(url)).toEqual({ query: "量子 コンピューター", market: "ja-JP" });
    expect(url).toContain("sortbydate");
    expect(isNewsFeedUrl("https://www.bing.com/search?q=x&format=rss")).toBe(false);
    expect(isNewsFeedUrl("https://example.com/news/search?format=rss")).toBe(false);
  });

  it("unwraps Bing's click-through links to the original article", () => {
    const link = "http://www.bing.com/news/apiclick.aspx?ref=FexRss&aid=&tid=abc&url=https%3a%2f%2fexample.com%2fstory%2f1&c=1&mkt=en-us";
    expect(unwrapNewsLink(link)).toBe("https://example.com/story/1");
    expect(unwrapNewsLink("https://example.com/a")).toBe("https://example.com/a");
    expect(unwrapNewsLink("http://www.bing.com/news/apiclick.aspx?url=javascript%3aalert(1)")).toContain("bing.com");
  });

  it("parses a Bing News feed with stable ids, the source and the image", () => {
    const item = (tid: string) => `<?xml version="1.0" encoding="utf-8" ?><rss version="2.0" xmlns:News="https://www.bing.com/news/search?q=x&amp;format=rss"><channel><title>x - BingNews</title><link>https://www.bing.com/news/search?q=x</link>
      <item><title>Telescope sees a new comet</title><link>http://www.bing.com/news/apiclick.aspx?ref=FexRss&amp;aid=&amp;tid=${tid}&amp;url=https%3a%2f%2fexample.com%2fcomet&amp;c=1&amp;mkt=en-us</link>
      <description>Astronomers found a comet.</description><pubDate>Mon, 07 Dec 2026 08:50:00 GMT</pubDate>
      <News:Source>Example Times</News:Source><News:Image>http://www.bing.com/th?id=OVFT.x&amp;pid=News</News:Image></item></channel></rss>`;
    const a = parseFeed(item("t1"), "https://www.bing.com/news/search?q=x&format=rss").items[0]!;
    const b = parseFeed(item("t2"), "https://www.bing.com/news/search?q=x&format=rss").items[0]!;
    expect(a.link).toBe("https://example.com/comet");
    // 取得のたびに変わる値（tid）があっても、同じ記事は同じ識別子
    expect(a.guid).toBe(b.guid);
    expect(a.author).toBe("Example Times");
    expect(a.thumbnail).toBe("https://www.bing.com/th?id=OVFT.x&pid=News");
  });
});
