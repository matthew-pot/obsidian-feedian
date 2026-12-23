import { describe, expect, it } from "vitest";
import { ToolMissing, TranslateHealth, isBadReply } from "../src/translate-health";

const MIN = 60_000;

describe("TranslateHealth", () => {
  it("tells at once, and only once, when the command is missing", () => {
    const h = new TranslateHealth();
    expect(h.failed(new ToolMissing("Claude Code"), 0)).toBe(true);
    expect(h.failed(new ToolMissing("Claude Code"), 10 * MIN)).toBe(false);
  });
  it("waits longer after each failure, up to an hour", () => {
    const h = new TranslateHealth();
    let now = 0;
    for (const wait of [5, 10, 20, 40, 60, 60]) {
      h.failed(new Error("x"), now);
      expect(h.mayTry(now + wait * MIN - 1)).toBe(false);
      now += wait * MIN;
      expect(h.mayTry(now)).toBe(true);
    }
  });
  it("keeps quiet about one failure, even when several feeds fail together", () => {
    const h = new TranslateHealth();
    expect([1, 2, 3, 4].map((n) => h.failed(new Error("timeout"), n))).toEqual([false, false, false, false]);
    expect(h.failed(new Error("timeout"), 6 * MIN)).toBe(true);
  });
  it("starts over once a translation works", () => {
    const h = new TranslateHealth();
    h.failed(new ToolMissing("Codex"), 0);
    h.ok();
    expect(h.mayTry(1)).toBe(true);
    expect(h.failed(new ToolMissing("Codex"), 2)).toBe(true);
  });
  it("tells a malformed reply from a service that does not work", () => {
    expect(isBadReply(new Error("Claude Code: unexpected reply"))).toBe(true);
    expect(isBadReply(new SyntaxError("x"))).toBe(true);
    expect(isBadReply(new Error("Claude Code: timeout"))).toBe(false);
  });
});
