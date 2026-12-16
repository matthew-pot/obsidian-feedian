// 記事のフォルダを、Obsidian の「除外するファイル」（設定 → ファイルとリンク）に入れたり外したりする。
// 除外したノートは検索・クイックスイッチャー・グラフ・リンクの候補に出なくなる。Feedian は Vault から直接読むので影響しない。
import type { App } from "obsidian";

/** Obsidian の設定画面がフォルダを除外するときの書き方（末尾に "/"） */
export function folderFilter(folder: string): string {
  return folder.replace(/^\/+|\/+$/g, "") + "/";
}

/**
 * 除外の一覧を、want（null なら外す）に合わせる。Feedian が前に足したもの（added）だけを外し、利用者が自分で入れたものは残す。
 * 返す added は、今回 Feedian が足した（これから外してよい）もの。もともと一覧にあったなら null
 */
export function nextFilters(filters: readonly string[], added: string | null, want: string | null): { filters: string[]; added: string | null } {
  let list = [...filters];
  if (added !== null && added !== want) list = list.filter((f) => f !== added);
  if (want === null) return { filters: list, added: null };
  if (list.includes(want)) return { filters: list, added: added === want ? want : null };
  return { filters: [...list, want], added: want };
}

interface VaultConfig {
  getConfig?: (key: string) => unknown;
  setConfig?: (key: string, value: unknown) => void;
}

/** 除外の一覧を合わせる。Obsidian の公開されていない設定を使うので、使えなければ何もしない（false を返す） */
export function syncIgnore(app: App, added: string | null, want: string | null): { ok: boolean; added: string | null } {
  const vault = app.vault as unknown as VaultConfig;
  if (typeof vault.getConfig !== "function" || typeof vault.setConfig !== "function") return { ok: false, added };
  const raw = vault.getConfig("userIgnoreFilters");
  const filters = Array.isArray(raw) ? raw.filter((f): f is string => typeof f === "string") : [];
  const next = nextFilters(filters, added, want);
  if (next.filters.length !== filters.length || next.filters.some((f, i) => f !== filters[i])) vault.setConfig("userIgnoreFilters", next.filters);
  return { ok: true, added: next.added };
}
