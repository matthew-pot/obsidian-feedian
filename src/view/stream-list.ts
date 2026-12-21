// 1列モードで並べる記事の一覧の計算（画面に依らない部分）
import type { ArticleMeta } from "../types";

/**
 * 1列に並べる記事の一覧を、新しい一覧に合わせる。初めの shown 件（もう並べた記事）はそのまま残し、
 * そのあとを新しい一覧の残り（並べた記事を除く）にする。変わらなければ null
 */
export function mergeStream(old: ArticleMeta[], shown: number, list: ArticleMeta[]): ArticleMeta[] | null {
  const done = old.slice(0, shown);
  const seen = new Set(done.map((m) => m.path));
  const rest = list.filter((m) => !seen.has(m.path));
  const before = old.slice(shown);
  if (rest.length === before.length && rest.every((m, i) => m.path === before[i]!.path)) return null;
  return [...done, ...rest];
}

/**
 * 1列モードで ←→ を押したときの行き先。「全フィード」は最初の列の左、最後の列の右にあるとみなす（一周する）。
 * at はいま読んでいる列の番号（「全フィード」なら null）、count は列の数。
 * 返すのは列の番号か "all"。列が無ければ null。「全フィード」からは、→ で最初の列、← で最後の列へ
 */
export function streamNeighbor(at: number | null, count: number, d: 1 | -1): number | "all" | null {
  if (!count) return null;
  if (at === null) return d > 0 ? 0 : count - 1;
  const to = at + d;
  return to < 0 || to >= count ? "all" : to;
}
