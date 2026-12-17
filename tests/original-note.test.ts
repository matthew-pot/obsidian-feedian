import { describe, expect, it } from "vitest";
import { originalNote } from "../src/original-note";

describe("originalNote", () => {
  it("embeds the page and links back to the article note", () => {
    const md = originalNote({ url: "https://example.com/a?x=1&y=2", title: "Title", path: "Feeds/Site/Title.md" }, "Read the original");
    expect(md).toContain("feedian: original");
    expect(md).toContain('<iframe src="https://example.com/a?x=1&amp;y=2"');
    expect(md).toContain("[Read the original](https://example.com/a?x=1&y=2)");
    expect(md).toContain("[[Feeds/Site/Title|Title]]");
  });

  it("escapes characters that would break the iframe, link or YAML", () => {
    const md = originalNote({ url: 'https://example.com/p(1)"><b>', title: "A [b] | c", path: "F/A b c.md" }, "Original");
    const iframe = md.split("\n").find((l) => l.startsWith("<iframe"))!;
    expect(iframe).not.toContain("<b>");
    expect(iframe).toContain('src="https://example.com/p(1)&quot;&gt;&lt;b&gt;"');
    expect(md).toContain("(https://example.com/p%281%29\"%3E%3Cb%3E)");
    expect(md).toContain("[[F/A b c|A  b    c]]");
    expect(md).toContain('url: "https://example.com/p(1)\\"><b>"');
  });
});
