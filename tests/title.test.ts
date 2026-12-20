// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { parseFeed, titleText } from "../src/feeds/parse";

describe("article titles with HTML in them", () => {
  it("drops text styling and decodes entities", () => {
    expect(titleText("The <i><em>Example: Film </em></i>Ending")).toBe("The Example: Film Ending");
    expect(titleText("Salt &amp; Pepper: the cook&#8217;s guide")).toBe("Salt & Pepper: the cook’s guide");
    expect(titleText('A <span class="x">styled</span> word<br/>')).toBe("A styled word");
  });
  it("keeps signs that belong to the title", () => {
    for (const s of ["List<T> in C#", "1 < 2 and 3 > 2", "AT&T buys R&D", "a <script> tag explained"]) expect(titleText(s)).toBe(s);
    expect(titleText("List<T> &amp; friends")).toBe("List<T> & friends");
  });
  it("is used for feeds, and keeps the identifier as it was", () => {
    const xml = "<rss version=\"2.0\"><channel><title>T</title><item><title><![CDATA[About <em>this</em>]]></title></item></channel></rss>";
    const item = parseFeed(xml, "https://ex.com/feed").items[0];
    expect(item?.title).toBe("About this");
    expect(item?.guid).toBe("About <em>this</em>");
  });
});
