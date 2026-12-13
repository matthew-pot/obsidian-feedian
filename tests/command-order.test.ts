import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { COMMAND_ORDER, compareCommands } from "../src/command-order";

// main.ts で登録しているコマンドの id（addCommand の id と viewCmd の第1引数）
const source = readFileSync(new URL("../src/main.ts", import.meta.url), "utf8");
const registered = [...source.matchAll(/addCommand\(\{\s*id: "([a-z-]+)"|viewCmd\("([a-z-]+)"/g)].map((m) => m[1] ?? m[2]);

describe("command order", () => {
  it("lists every registered command exactly once", () => {
    expect(registered.length).toBeGreaterThan(30);
    expect([...COMMAND_ORDER].sort()).toEqual([...new Set(registered)].sort());
    expect(new Set(COMMAND_ORDER).size).toBe(COMMAND_ORDER.length);
  });

  it("puts the most-used commands first and unknown ones last", () => {
    const list = [
      { id: "unknown", name: "A" },
      { id: "export-subscriptions-csv", name: "B" },
      { id: "open-reader", name: "C" },
    ].sort(compareCommands);
    expect(list.map((c) => c.id)).toEqual(["open-reader", "export-subscriptions-csv", "unknown"]);
  });
});
