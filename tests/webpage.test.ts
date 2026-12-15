// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { applyPage, collectPage, pageCall, restorePage } from "../src/web/page";

const set = (html: string) => {
  document.body.innerHTML = html;
  delete (window as unknown as Record<string, unknown>).__feedianTr;
};
const by = (f: (s: string) => string) => applyPage(collectPage().map((i) => ({ id: i.id, text: f(i.text) })));

describe("translating a page in Web viewer", () => {
  beforeEach(() => set(""));

  it("collects article text once and leaves out navigation, inputs and code", () => {
    set(`<nav>Menu entry</nav><h1>Big title</h1><p>First paragraph.</p><pre>let x</pre><p>Run <code>npm</code></p>
      <form><textarea>secret</textarea><button>Send</button></form><p>123</p><p translate="no">Brand</p><footer>Foot</footer>`);
    expect(collectPage().map((i) => i.text)).toEqual(["Big title", "First paragraph.", "Run"]);
    expect(collectPage()).toEqual([]);
  });

  it("splits at line breaks", () => {
    set("<div>One line.<br><br>Another line.</div>");
    expect(collectPage().map((i) => i.text)).toEqual(["One line.", "Another line."]);
  });

  it("keeps links, also when the translation changes their order, and restores the original", () => {
    const html = `<p>See <a href="/a">the report</a> by <b>Jane</b>.</p>`;
    set(html);
    const link = document.querySelector("a");
    by((s) => {
      expect(s).toBe("See [the report](#g1) by [Jane](#g3).");
      return "[ジェーン](#g3)による[報告書](#g1)を参照。";
    });
    expect(document.body.innerHTML).toBe(`<p><b>ジェーン</b>による<a href="/a">報告書</a>を参照。</p>`);
    expect(document.querySelector("a")).toBe(link);
    const kept = restorePage();
    expect(document.body.innerHTML).toBe(html);
    applyPage(kept);
    expect(document.body.textContent).toBe("ジェーンによる報告書を参照。");
    restorePage();
    expect(document.body.innerHTML).toBe(html);
  });

  it("adds text nodes when the translation needs more, and removes them again", () => {
    const html = `<p><a href="/a">Alpha</a> <a href="/b">Beta</a></p><p>Next one</p>`;
    set(html);
    by((s) => (s === "Next one" ? "次" : "まず[ア](#g0)、次に[ベ](#g2)です"));
    expect(document.body.textContent).toBe("まずア、次にベです次");
    expect(collectPage()).toEqual([]);
    restorePage();
    expect(document.body.innerHTML).toBe(html);
  });

  it("does not cut a sentence at an element that only holds a space", () => {
    const html = `<p>Developed<span>\u00a0</span>by <a href="/a">a board</a></p>`;
    set(html);
    const before = document.body.innerHTML;
    by((s) => {
      expect(s).toBe("Developed by [a board](#g3)");
      return "[委員会](#g3)が開発";
    });
    expect(document.body.textContent?.trim()).toBe("委員会が開発");
    restorePage();
    expect(document.body.innerHTML).toBe(before);
  });

  it("falls back to piece by piece when markers are lost", () => {
    set(`<p>See <a href="/a">the report</a> now</p>`);
    by(() => "印が無い訳文");
    expect(document.body.textContent).toBe("See the report now");
    const again = collectPage();
    expect(again.map((i) => i.text)).toEqual(["See", "the report", "now"]);
    applyPage(again.map((i) => ({ id: i.id, text: "訳" })));
    expect(document.body.innerHTML).toBe(`<p>訳 <a href="/a">訳</a> 訳</p>`);
  });

  it("inserts translations as text, never as HTML", () => {
    set("<p>Hello there</p>");
    by(() => "<img src=x onerror=alert(1)>");
    expect(document.querySelector("img")).toBeNull();
  });

  it("makes untranslated text available again after going back", () => {
    set("<p>Hello there</p>");
    expect(collectPage()).toHaveLength(1);
    restorePage();
    expect(collectPage()).toHaveLength(1);
  });

  it("runs as a self-contained script", () => {
    set("<p>Hello there</p>");
    const run = (code: string) => JSON.parse((0, eval)(code) as string) as unknown;
    expect(run(pageCall(collectPage))).toEqual([{ id: 0, text: "Hello there" }]);
    expect(run(pageCall(applyPage, [{ id: 0, text: "こんにちは" }]))).toBeNull();
    expect(document.body.textContent).toBe("こんにちは");
  });
});
