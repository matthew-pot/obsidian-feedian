// まとめて訳した結果が、頼んだ順に並んでいるかを確かめる。
// AI は、短い文章が並ぶと、前後の文章を混ぜて一つずれた一覧を返すことがある（件数は合うので、数だけでは分からない）。

const MARK = /^\s*\[\[(\d+)\]\]\s*/;
/** リンクや強調の印（src/web/page.ts）の番号 */
const links = (s: string) => [...s.matchAll(/#g(\d+)/g)].map((m) => m[1]).sort().join(",");

/**
 * texts を訳す。AI（numbered）には各文章の頭に番号を付けて渡し、返ってきた番号とリンクの印が元と合うか確かめる。
 * 合わないものがあれば、半分ずつに分けて訳し直す。一つずつでも合わなければ、その訳をそのまま返す
 */
export async function translateAligned(texts: string[], run: (texts: string[]) => Promise<string[]>, numbered: boolean): Promise<string[]> {
  if (!texts.length) return [];
  if (!numbered) return run(texts);
  if (texts.length === 1) return (await run(texts)).map((s) => s.replace(MARK, ""));
  const out = await run(texts.map((s, i) => `[[${i + 1}]] ${s}`));
  const marks = out.map((s) => MARK.exec(s)?.[1]);
  // 番号をすべて落とすモデルもある。そのときはリンクの印だけで確かめる
  const kept = marks.some(Boolean);
  const plain = out.map((s) => s.replace(MARK, ""));
  if (texts.every((s, i) => (!kept || marks[i] === String(i + 1)) && links(s) === links(plain[i] ?? ""))) return plain;
  const half = Math.ceil(texts.length / 2);
  const [a, b] = await Promise.all([translateAligned(texts.slice(0, half), run, true), translateAligned(texts.slice(half), run, true)]);
  return [...a, ...b];
}
