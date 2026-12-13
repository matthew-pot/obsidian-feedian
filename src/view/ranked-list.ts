// 優先順位のある一覧（読む言語、関心のある国・地域）。
// 並べた順がそのまま優先順位なので、行の頭に順位の番号を出し、ドラッグか ↑↓ のボタンで並べ替えられるようにする。

import { setIcon } from "obsidian";

export interface RankedListOptions {
  items: readonly string[];
  /** 行に出す名前 */
  label: (item: string) => string;
  /** 行の右に添える文字（言語の割合など） */
  note?: (index: number) => string;
  /** これより少なくはできない（言語は最低一つ） */
  minItems?: number;
  text: { drag: string; up: string; down: string; remove: string };
  /** 並べ替えか削除のあとの一覧 */
  onChange: (items: string[]) => void;
}

/** 一覧の中で、from 番目を to 番目へ動かした新しい一覧 */
export function moveItem<T>(items: readonly T[], from: number, to: number): T[] {
  const out = [...items];
  if (from < 0 || from >= out.length) return out;
  const [x] = out.splice(from, 1);
  out.splice(Math.max(0, Math.min(to, out.length)), 0, x as T);
  return out;
}

export function renderRankedList(parent: HTMLElement, o: RankedListOptions): HTMLOListElement {
  const list = parent.createEl("ol", { cls: "feedian-rank-list" });
  const n = o.items.length;
  let dragFrom = -1;
  const clearMarks = () => list.querySelectorAll(".is-drop-before, .is-drop-after").forEach((e) => e.removeClass("is-drop-before", "is-drop-after"));

  o.items.forEach((item, i) => {
    const row = list.createEl("li", { cls: "feedian-rank-row" + (i === 0 ? " is-first" : "") });
    row.draggable = n > 1;
    const grip = row.createSpan({ cls: "feedian-rank-grip", attr: { "aria-label": o.text.drag } });
    setIcon(grip, "grip-vertical");
    row.createSpan({ cls: "feedian-rank-num", text: String(i + 1) });
    row.createSpan({ cls: "feedian-rank-label", text: o.label(item) });
    if (o.note) row.createSpan({ cls: "feedian-rank-note", text: o.note(i) });

    const button = (icon: string, label: string, disabled: boolean, run: () => void) => {
      const b = row.createEl("button", { cls: "clickable-icon feedian-rank-btn", attr: { "aria-label": label } });
      setIcon(b, icon);
      b.disabled = disabled;
      b.onclick = (e) => {
        e.stopPropagation();
        run();
      };
    };
    button("arrow-up", o.text.up, i === 0, () => o.onChange(moveItem(o.items, i, i - 1)));
    button("arrow-down", o.text.down, i === n - 1, () => o.onChange(moveItem(o.items, i, i + 1)));
    button("x", o.text.remove, n <= (o.minItems ?? 0), () => o.onChange(o.items.filter((_, k) => k !== i)));

    // ドラッグ：行の上半分に落とせばその前、下半分ならその後ろへ
    row.addEventListener("dragstart", (e) => {
      dragFrom = i;
      row.addClass("is-dragging");
      e.dataTransfer?.setData("text/plain", item);
      if (e.dataTransfer) e.dataTransfer.effectAllowed = "move";
    });
    row.addEventListener("dragend", () => {
      dragFrom = -1;
      row.removeClass("is-dragging");
      clearMarks();
    });
    const after = (e: DragEvent) => e.clientY > row.getBoundingClientRect().top + row.offsetHeight / 2;
    row.addEventListener("dragover", (e) => {
      if (dragFrom < 0) return;
      e.preventDefault();
      clearMarks();
      row.addClass(after(e) ? "is-drop-after" : "is-drop-before");
    });
    row.addEventListener("drop", (e) => {
      if (dragFrom < 0) return;
      e.preventDefault();
      let to = after(e) ? i + 1 : i;
      if (dragFrom < to) to--;
      const from = dragFrom;
      dragFrom = -1;
      clearMarks();
      if (to !== from) o.onChange(moveItem(o.items, from, to));
    });
  });
  return list;
}
