// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { parseXSource, signatureBase, oauthHeader, fetchXPosts, compareIds, toItem, XError, type XFetcher } from "../src/feeds/x";

describe("parseXSource", () => {
  it("reads home, lists, accounts and saved forms", () => {
    expect(parseXSource("https://x.com/home")).toEqual({ kind: "home" });
    expect(parseXSource("x.com")).toEqual({ kind: "home" });
    expect(parseXSource("https://twitter.com/i/lists/1234567890")).toEqual({ kind: "list", id: "1234567890" });
    expect(parseXSource("https://x.com/NASA?s=20")).toEqual({ kind: "user", username: "NASA" });
    expect(parseXSource("@nhk_news")).toEqual({ kind: "user", username: "nhk_news" });
    expect(parseXSource("x:list:42")).toEqual({ kind: "list", id: "42" });
    expect(parseXSource("x:user:783214")).toEqual({ kind: "user", id: "783214" });
  });
  it("ignores other addresses and X pages that are not sources", () => {
    expect(parseXSource("https://example.com/feed")).toBeNull();
    expect(parseXSource("https://x.com/explore")).toBeNull();
    expect(parseXSource("https://x.com/settings/account")).toBeNull();
    expect(parseXSource("hello")).toBeNull();
  });
});

describe("OAuth 1.0a", () => {
  // X（Twitter）の公式文書「Creating a signature」の例
  const creds = {
    apiKey: "xvz1evFS4wEEPTGEFPHBog",
    apiSecret: "kAcSOqF21Fu85e7zjz7ZN2U4ZRhfV3WpwPAoE3Z7kBw",
    accessToken: "370773112-GmHxMAgYyLbNEtIKZeRNFsMKPR9EyMZeS9weJAEb",
    accessSecret: "LswwdoUaIvS8ltyTt5jkRh4J50vUPVVHtR2YPi5kE",
  };
  it("builds the documented signature base string", () => {
    const base = signatureBase("post", "https://api.twitter.com/1.1/statuses/update.json", {
      status: "Hello Ladies + Gentlemen, a signed OAuth request!",
      include_entities: "true",
      oauth_consumer_key: creds.apiKey,
      oauth_nonce: "kYjzVBB8Y0ZFabxSWbWovY3uYSQ2pTgmZeNu2VS4cg",
      oauth_signature_method: "HMAC-SHA1",
      oauth_timestamp: "1318622958",
      oauth_token: creds.accessToken,
      oauth_version: "1.0",
    });
    expect(base.startsWith("POST&https%3A%2F%2Fapi.twitter.com%2F1.1%2Fstatuses%2Fupdate.json&include_entities%3Dtrue%26oauth_consumer_key")).toBe(true);
    expect(base).toContain("status%3DHello%2520Ladies%2520%252B%2520Gentlemen%252C%2520a%2520signed%2520OAuth%2520request%2521");
  });
  it("produces the documented signature", async () => {
    const h = await oauthHeader(
      "POST",
      "https://api.twitter.com/1.1/statuses/update.json",
      { status: "Hello Ladies + Gentlemen, a signed OAuth request!", include_entities: "true" },
      creds,
      { nonce: "kYjzVBB8Y0ZFabxSWbWovY3uYSQ2pTgmZeNu2VS4cg", timestamp: "1318622958" },
    );
    expect(h).toContain('oauth_signature="hCtSmYh%2BiHYCEqBWrE7C7hYmtUk%3D"');
  });
});

const creds = { apiKey: "k", apiSecret: "s", accessToken: "t", accessSecret: "u" };
const tw = (id: string, text = `post ${id}`) => ({ id, text, author_id: "1", created_at: "2026-12-13T10:00:00.000Z" });
const page = (ids: string[], next?: string) => ({
  status: 200,
  json: { data: ids.map((i) => tw(i)), includes: { users: [{ id: "1", name: "NASA", username: "NASA" }] }, meta: { newest_id: ids[0], next_token: next } },
});

describe("fetchXPosts", () => {
  it("asks home and accounts only for posts after since_id", async () => {
    const urls: string[] = [];
    const f: XFetcher = (r) => (urls.push(r.url), Promise.resolve(page(["105", "104"])));
    const r = await fetchXPosts({ kind: "home", me: "9" }, { max: 100, sinceId: "103", title: "Home", siteUrl: "https://x.com/home" }, creds, f);
    expect(urls[0]).toContain("/users/9/timelines/reverse_chronological?");
    expect(urls[0]).toContain("since_id=103");
    expect(urls[0]).toContain("max_results=100");
    expect(r.newestId).toBe("105");
    expect(r.feed.items.map((i) => i.guid)).toEqual(["105", "104"]);
  });
  it("reads a list a little at a time and stops at a known post", async () => {
    const urls: string[] = [];
    const pages = [page(["30", "29", "28", "27", "26", "25", "24", "23", "22", "21"], "p2"), page(["20", "19", "18"], "p3")];
    const f: XFetcher = (r) => (urls.push(r.url), Promise.resolve(pages.shift() ?? page([])));
    const known = new Set(["19", "18"]);
    const r = await fetchXPosts({ kind: "list", id: "7" }, { max: 100, isKnown: (id) => known.has(id), title: "L", siteUrl: "" }, creds, f);
    expect(urls[0]).toContain("max_results=10");
    expect(urls[1]).toContain("pagination_token=p2");
    expect(urls).toHaveLength(2);
    expect(r.feed.items.map((i) => i.guid)).toEqual(["30", "29", "28", "27", "26", "25", "24", "23", "22", "21", "20"]);
  });
  it("stops after one small page when a list has few new posts", async () => {
    const urls: string[] = [];
    const f: XFetcher = (r) => (urls.push(r.url), Promise.resolve(page(["12", "11", "10"], "p2")));
    const r = await fetchXPosts({ kind: "list", id: "7" }, { max: 100, isKnown: (id) => id !== "12", title: "L", siteUrl: "" }, creds, f);
    expect(urls).toHaveLength(1);
    expect(r.feed.items.map((i) => i.guid)).toEqual(["12"]);
  });
  it("reports X's error", async () => {
    const f: XFetcher = () => Promise.resolve({ status: 402, json: { title: "CreditsDepleted" } });
    await expect(fetchXPosts({ kind: "user", id: "1" }, { max: 20, title: "", siteUrl: "" }, creds, f)).rejects.toThrow(/402: CreditsDepleted/);
  });
  it("passes on the time X gives when the rate limit is reached", async () => {
    const get = (status: number, headers?: Record<string, string>) =>
      fetchXPosts({ kind: "user", id: "1" }, { max: 20, title: "", siteUrl: "" }, creds, () => Promise.resolve({ status, json: {}, headers })).catch((e: unknown) => e);
    const limited = await get(429, { "X-Rate-Limit-Reset": "1800000000" });
    expect(limited).toBeInstanceOf(XError);
    expect((limited as XError).retryAt).toBe(1_800_000_000_000);
    expect(((await get(429)) as XError).retryAt).toBeUndefined();
    expect(((await get(503, { "x-rate-limit-reset": "1800000000" })) as XError).retryAt).toBeUndefined();
  });
});

describe("posts", () => {
  it("compares ids of different lengths", () => {
    expect(compareIds("99", "100")).toBeLessThan(0);
    expect(compareIds("1870000000000000001", "1870000000000000000")).toBeGreaterThan(0);
  });
  it("expands links, drops media links and shows images", () => {
    const it = toItem(
      {
        id: "5",
        text: "Launch today https://t.co/a\nPhoto https://t.co/m",
        author_id: "1",
        attachments: { media_keys: ["m1"] },
        entities: { urls: [{ url: "https://t.co/a", expanded_url: "https://nasa.gov/launch" }, { url: "https://t.co/m", media_key: "m1" }] },
      },
      new Map([["1", { id: "1", name: "NASA", username: "NASA" }]]),
      new Map([["m1", { media_key: "m1", type: "photo", url: "https://pbs.twimg.com/a.jpg" }]]),
      true,
    );
    expect(it.title).toBe("NASA：Launch today https://nasa.gov/launch");
    expect(it.link).toBe("https://x.com/NASA/status/5");
    expect(it.html).toContain('<a href="https://nasa.gov/launch">');
    expect(it.html).not.toContain("t.co");
    expect(it.thumbnail).toBe("https://pbs.twimg.com/a.jpg");
  });
});
