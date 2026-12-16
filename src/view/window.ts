// 列の表示範囲（全 total 列のうち、off 番目から visible 列を見せる）の計算

/** 先頭の位置を、動ける範囲に収める */
export function clampOffset(off: number, visible: number, total: number): number {
  return Math.min(Math.max(0, total - visible), Math.max(0, off));
}

/** 列 c が見えるように、必要なだけずらした先頭の位置。すでに見えていれば動かさない */
export function offsetToShow(c: number, off: number, visible: number, total: number): number {
  if (c < off) return clampOffset(c, visible, total);
  if (c >= off + visible) return clampOffset(c - visible + 1, visible, total);
  return clampOffset(off, visible, total);
}

/** 自動で並べるときの1列の最小の幅と、列の間の隙間（px） */
const COL_MIN = 240;
const GAP = 12;

/** 画面の幅 width に並べる列の数。入るだけ並べる。least があれば、幅が足りなくても（列を細くして）少なくともその数を並べる */
export function columnsFor(width: number, least = 0): number {
  return Math.max(1, least, Math.floor((width + GAP) / (COL_MIN + GAP)));
}

/** 列 from を、列 target の前（after なら後ろ）に動かした、新しい列の順。order に無い列は最後に足してから動かす */
export function placeColumn(order: readonly string[], from: string, target: string, after: boolean): string[] {
  const keys = [...order];
  for (const k of [from, target]) if (!keys.includes(k)) keys.push(k);
  keys.splice(keys.indexOf(from), 1);
  keys.splice(keys.indexOf(target) + (after ? 1 : 0), 0, from);
  return keys;
}
