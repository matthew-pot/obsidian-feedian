// カードの吹き出しを出す位置。

interface Box {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

const EDGE = 8;
const GAP = 6;
const MIN_WIDTH = 240;
const MAX_WIDTH = 360;
/** カードに重ねる幅：カードの4分の1まで */
const OVERLAP = 0.25;
const MAX_OVERLAP = 80;

/** カードの右端（右に入らなければ左端）に少しだけ重ね、媒体の名前とアイコンの行（metaTop から下）は隠さないよう、そのすぐ上にそろえる。
 *  左右のどちらにも入らなければ、カードの下（入らなければ上）に出す。heightAt は、その幅にしたときの吹き出しの高さを返す */
export function placeTip(card: Box, metaTop: number, win: { width: number; height: number }, heightAt: (width: number) => number): { left: number; top: number; width: number } {
  const cardWidth = card.right - card.left;
  const overlap = Math.min(MAX_OVERLAP, cardWidth * OVERLAP);
  const want = Math.min(MAX_WIDTH, Math.max(280, cardWidth));
  const right = win.width - EDGE - (card.right - overlap);
  const left = card.left + overlap - EDGE;
  // 右に十分な幅があれば右。無ければ、広いほう
  const room = right >= want ? right : Math.max(right, left);
  if (room >= MIN_WIDTH) {
    const width = Math.min(want, room);
    const height = heightAt(width);
    const top = Math.max(EDGE, Math.min(metaTop - 2, win.height - EDGE) - height);
    return { left: room === right ? card.right - overlap : card.left + overlap - width, top, width };
  }
  const width = Math.min(Math.max(cardWidth, 280), win.width - EDGE * 2);
  const height = heightAt(width);
  const below = card.bottom + GAP;
  return {
    left: Math.min(Math.max(EDGE, card.left), win.width - width - EDGE),
    top: below + height > win.height - EDGE ? Math.max(EDGE, card.top - height - GAP) : below,
    width,
  };
}
