import { describe, expect, it } from "vitest";
import { isExternalSite, mayBeChallenge, parseSites, siteOf } from "../src/web/blocked";

describe("sites opened in the external browser", () => {
  it("compares sites by host name", () => {
    expect(siteOf("https://www.example.org/a?b=1#c")).toBe("example.org");
    expect(siteOf(" Example.org ")).toBe("example.org");
    expect(["", "file:///etc/hosts", "http://"].map(siteOf)).toEqual(["", "", ""]);
  });

  it("reads the list in the settings, one site per line", () => {
    expect(parseSites("example.org\nhttps://www.example.org/news\n\nexample.com, example.net")).toEqual(["example.org", "example.com", "example.net"]);
  });

  it("covers subdomains but not look-alike names", () => {
    expect(isExternalSite("https://www.example.org/x", ["example.org"])).toBe(true);
    expect(isExternalSite("https://news.example.org/x", ["example.org"])).toBe(true);
    expect(isExternalSite("https://notexample.org/x", ["example.org"])).toBe(false);
    expect(isExternalSite("https://example.org/x", [])).toBe(false);
  });

  it("only looks for a verification page when the site refused", () => {
    expect([200, 403, 404, 503, undefined].map(mayBeChallenge)).toEqual([false, true, false, true, false]);
  });
});
