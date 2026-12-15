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
