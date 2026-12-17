import { describe, expect, it } from "vitest";
import { shortcutSections } from "../src/shortcut-list";
import { DICTS } from "../src/i18n";

describe("keyboard shortcut list", () => {
  it("uses the platform's modifier for Go To", () => {
    expect(shortcutSections(true)[0]!.rows[0]!.keys).toEqual([["⌘K"]]);
    expect(shortcutSections(false)[0]!.rows[0]!.keys).toEqual([["Ctrl+K"]]);
  });

  it("does not give one key two meanings in the same section", () => {
    for (const sec of shortcutSections(false)) {
      const seen = new Map<string, string>();
      for (const row of sec.rows)
        for (const seq of row.keys) {
          const k = seq.join(" ");
          // O は開く・閉じるの両方（Feedly と同じ切り替え）
          if (k !== "O") expect(seen.get(k) ?? row.label, k).toBe(row.label);
          seen.set(k, row.label);
        }
    }
  });

  it("is translated into every UI language", () => {
    const keys = shortcutSections(false).flatMap((s) => [s.heading, ...s.rows.map((r) => r.label)]);
    const more = ["shortcuts.title", "shortcuts.note", "shortcuts.then", "notice.undo", "notice.allRead", "notice.hidden", "goto.placeholder", "cmd.goSaved", "view.savedArticles"] as const;
    expect(Object.keys(DICTS)).toHaveLength(12);
    for (const [lang, dict] of Object.entries(DICTS)) for (const k of [...keys, ...more]) expect(dict[k], `${lang} ${k}`).toBeTruthy();
  });
});
