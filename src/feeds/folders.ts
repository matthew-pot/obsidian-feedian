// ほかのリーダーのフォルダを、そのまま Feedian の列にする。Obsidian に依存しない。
//
// 「Tech」のように分野そのものを指す名前は、その分野の列に入れる。「Marketing」のような細かい話題や
// 「Must Read」のような自由な名前は、上の分野にまとめず、その名前の列にする。

import { TERM_INDEX, normalizeTerm, topField } from "../catalog/vocab";

/** 今ある列（鍵と、画面に出ている名前） */
export interface ColumnName {
  key: string;
  label: string;
}

export interface FolderPlan {
  /** フォルダ名 → 列の鍵 */
  keys: Map<string, string>;
  /** 新しくできる列（フォルダの順） */
  added: ColumnName[];
}

/** フォルダ名を列の鍵にする。"note:" などで始まる名前は特別な列と読まれるので、区切りを外す */
function keyOf(name: string): string {
  return name.replace(/^(word|note|tag):\s*/i, "$1 ").trim();
}

export function planFolders(folders: readonly string[], existing: readonly ColumnName[]): FolderPlan {
  const byLabel = new Map<string, string>();
  for (const c of existing) if (c.key && !byLabel.has(normalizeTerm(c.label))) byLabel.set(normalizeTerm(c.label), c.key);
  const have = new Set(existing.map((c) => c.key));
  const keys = new Map<string, string>();
  const added: ColumnName[] = [];
  for (const name of folders) {
    if (keys.has(name)) continue;
    // 記号だけの名前は、そろえると空になる。別の名前と混ざらないように、そのまま比べる
    const term = normalizeTerm(name) || name;
    const id = TERM_INDEX.get(term);
    // 同じ名前の列があれば、そこに入れる（大文字小文字や区切りの違いは問わない）
    const key = byLabel.get(term) ?? (id && topField(id) === id ? id : keyOf(name));
    keys.set(name, key);
    byLabel.set(term, key);
    if (have.has(key)) continue;
    have.add(key);
    added.push({ key, label: name });
  }
  return { keys, added };
}
