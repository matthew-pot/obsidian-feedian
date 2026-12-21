// Web ビューアの右クリックのメニューに項目を足す。Obsidian に依存しない。
//
// このメニューは Obsidian が electron.remote.Menu.buildFromTemplate で作り、項目を足すための公開された口は無い。
// そこで、Obsidian がメニューを作るあいだ（同期の処理）だけ remote を差し替え、できた項目の後ろに足す。
// Obsidian の項目はすべて残る。形が変わっていたら何も足さず、いつものメニューを出す。

export interface MenuEntry {
  label?: string;
  type?: "separator";
  click?: () => void;
}

interface Remote {
  Menu?: { buildFromTemplate?: (template: MenuEntry[]) => unknown };
}

/** electron のモジュール（remote は Obsidian が付けたもの） */
export interface ElectronHost {
  remote?: Remote;
}

/** open が作るメニューの後ろに entries を足す。足せないときも、open は必ず1回呼ぶ */
export function withMenuEntries(host: ElectronHost | undefined, entries: MenuEntry[], open: () => void): void {
  const remote = host?.remote;
  if (!host || !entries.length || typeof remote?.Menu?.buildFromTemplate !== "function") return open();
  const Menu = {
    buildFromTemplate: (template: MenuEntry[]) => remote.Menu?.buildFromTemplate?.([...template, ...(template.length ? [{ type: "separator" as const }] : []), ...entries]),
  };
  try {
    host.remote = Object.create(remote, { Menu: { value: Menu } }) as Remote;
  } catch {
    // 書き換えられない作りなら、足さない
    return open();
  }
  try {
    open();
  } finally {
    host.remote = remote;
  }
}
