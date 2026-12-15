// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { runBusy } from "../src/view/busy";

describe("busy buttons", () => {
  it("shows progress without disabling, ignores a second press, and restores the label", async () => {
    const btn = document.createElement("button");
    btn.textContent = "Subscribe";
    let calls = 0;
    let finish = () => {};
    const job = () => {
      calls++;
      return new Promise<void>((r) => (finish = r));
    };
    const first = runBusy(btn, "Adding", job);
    await runBusy(btn, "Adding", job);
    expect(calls).toBe(1);
    expect(btn.disabled).toBe(false);
    expect(btn.getAttribute("aria-busy")).toBe("true");
    expect(btn.textContent).toBe("Adding");
    finish();
    await first;
    expect(btn.hasAttribute("aria-busy")).toBe(false);
    expect(btn.textContent).toBe("Subscribe");
  });

  it("goes back to normal when the job fails", async () => {
    const btn = document.createElement("button");
    btn.textContent = "Subscribe";
    await expect(runBusy(btn, "Adding", () => Promise.reject(new Error("x")))).rejects.toThrow("x");
    expect(btn.hasAttribute("aria-busy")).toBe(false);
    expect(btn.textContent).toBe("Subscribe");
  });
});
