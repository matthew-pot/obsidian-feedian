import { describe, expect, it } from "vitest";
import { placeTip } from "../src/view/tip";

const box = (left: number, top: number, width: number, height: number) => ({ left, top, right: left + width, bottom: top + height });
const win = { width: 1280, height: 800 };
const h = () => 120;

describe("placeTip", () => {
  it("laps over the right quarter of the card, just above its last line", () => {
    expect(placeTip(box(380, 300, 240, 68), 345, win, h)).toEqual({ left: 560, top: 223, width: 280 });
  });
  it("laps over the left quarter when there is no room on the right", () => {
    const p = placeTip(box(975, 300, 240, 68), 345, win, h);
    expect(p.left + p.width).toBe(1035);
  });
  it("covers only a part of the card, never the line with the icon, and stays in the window", () => {
    for (let left = 8; left <= 1030; left += 5)
      for (const top of [130, 400, 720]) {
        const card = box(left, top, 240, 68);
        const p = placeTip(card, top + 45, win, h);
        const lap = Math.min(p.left + p.width, card.right) - Math.max(p.left, card.left);
        expect(lap).toBe(60);
        expect(p.top + 120).toBeLessThan(top + 45);
        expect(p.left >= 8 && p.left + p.width <= win.width - 8 && p.top >= 8).toBe(true);
      }
  });
  it("falls back to below or above the card when one column fills the window", () => {
    const phone = { width: 390, height: 800 };
    expect(placeTip(box(10, 150, 370, 90), 210, phone, h)).toEqual({ left: 10, top: 246, width: 370 });
    expect(placeTip(box(10, 650, 370, 90), 710, phone, h).top).toBe(524);
  });
});
