import { describe, expect, it } from "vitest";
import { withMenuEntries, type ElectronHost, type MenuEntry } from "../src/web/menu";

const setup = () => {
  const built: MenuEntry[][] = [];
  const remote = { other: 1, Menu: { buildFromTemplate: (t: MenuEntry[]) => built.push(t) } };
  const host: ElectronHost = { remote };
  return { built, remote, host };
};

describe("adding entries to the web viewer's menu", () => {
  it("adds them after Obsidian's own entries, and only while the menu is made", () => {
    const { built, remote, host } = setup();
    withMenuEntries(host, [{ label: "Translate" }], () => {
      expect((host.remote as typeof remote).other).toBe(1);
      host.remote?.Menu?.buildFromTemplate?.([{ label: "Reload" }]);
    });
    expect(built).toEqual([[{ label: "Reload" }, { type: "separator" }, { label: "Translate" }]]);
    expect(host.remote).toBe(remote);
  });

  it("puts everything back when making the menu fails", () => {
    const { remote, host } = setup();
    expect(() => withMenuEntries(host, [{ label: "x" }], () => { throw new Error("no"); })).toThrow("no");
    expect(host.remote).toBe(remote);
  });

  it("still opens the menu when nothing can be added", () => {
    const { remote } = setup();
    for (const host of [undefined, {}, { remote: {} }, Object.freeze({ remote })]) {
      let opened = 0;
      withMenuEntries(host, [{ label: "x" }], () => void opened++);
      expect(opened).toBe(1);
    }
  });
});
