import { describe, expect, it } from "vitest";
import { feedGuesses, pastedFeedAddress } from "../src/feeds/paste";

describe("pasted address", () => {
  it("accepts web addresses, with or without a scheme", () => {
    expect(pastedFeedAddress("  https://example.com/blog/post-1  ")).toBe("https://example.com/blog/post-1");
    expect(pastedFeedAddress("example.com/feed")).toBe("https://example.com/feed");
    expect(pastedFeedAddress("www.example.co.jp")).toBe("https://www.example.co.jp/");
  });

  it("turns feed: addresses into https", () => {
    expect(pastedFeedAddress("feed://example.com/rss")).toBe("https://example.com/rss");
    expect(pastedFeedAddress("feed:https://example.com/atom.xml")).toBe("https://example.com/atom.xml");
  });

  it("ignores text that is not a single address", () => {
    expect(pastedFeedAddress("")).toBeNull();
    expect(pastedFeedAddress("machine learning")).toBeNull();
    expect(pastedFeedAddress("see https://example.com")).toBeNull();
    expect(pastedFeedAddress("tennis")).toBeNull();
    expect(pastedFeedAddress("javascript:alert(1)")).toBeNull();
    expect(pastedFeedAddress("file:///etc/hosts")).toBeNull();
  });
});

describe("feed guesses", () => {
  it("tries the site's top page first, then common feed paths", () => {
    const g = feedGuesses("https://example.com/2026/12/a-post");
    expect(g[0]).toBe("https://example.com/");
    expect(g).toContain("https://example.com/feed");
    expect(g).toContain("https://example.com/rss.xml");
    expect(g).toContain("https://example.com/rss/all.xml");
    expect(feedGuesses("https://example.com/")).not.toContain("https://example.com/");
  });
});
