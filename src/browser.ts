// 元の記事を開く先：Obsidian の中（コアプラグインの Web ビューア）か、OS の既定のブラウザか。

import { Platform, type App, type WorkspaceLeaf } from "obsidian";

/** auto：Obsidian に任せる（Web ビューアの「外部リンクを開く」の設定に従う）、internal：Web ビューア、external：既定のブラウザ */
export type OpenIn = "auto" | "internal" | "external";

interface WebViewer {
  enabled?: boolean;
  instance?: { name?: string; openUrl?: (url: string, newLeaf?: boolean) => void };
}

/** Web ビューア（型の定義に無いので、無い場合にも備える） */
function webViewer(app: App): WebViewer | undefined {
  return (app as unknown as { internalPlugins?: { plugins?: Record<string, WebViewer | undefined> } }).internalPlugins?.plugins?.["webviewer"];
}

export function webViewerOn(app: App): boolean {
  return webViewer(app)?.enabled === true;
}

/** Obsidian の画面に出ている Web ビューアの名前 */
export function webViewerName(app: App): string {
  return webViewer(app)?.instance?.name || "Web viewer";
}

function openExternal(url: string): void {
  const req = (window as unknown as { require?: (m: string) => unknown }).require;
  if (Platform.isDesktopApp && req) {
    // window.open は Web ビューアの設定に従ってしまうので、OS に直接渡す
    const { shell } = req("electron") as { shell: { openExternal: (url: string) => Promise<void> } };
    void shell.openExternal(url);
  } else window.open(url);
}

/** url を開き、実際に開いた先を返す。Web ビューアが使えなければ、internal でも外部のブラウザで開く。onTab は Web ビューアのタブができたとき */
export function openUrl(app: App, url: string, where: OpenIn, onTab?: (leaf: WorkspaceLeaf) => void): OpenIn {
  // フィードに書かれた URL なので、ほかのアプリを起動する形（file: など）は渡さない
  if (where === "auto" || !/^https?:\/\//i.test(url)) {
    window.open(url);
    return "auto";
  }
  if (where === "internal" && webViewerOn(app)) {
    if (Platform.isMobileApp) webViewer(app)?.instance?.openUrl?.(url, true);
    else {
      const leaf = app.workspace.getLeaf("tab");
      void leaf.setViewState({ type: "webviewer", active: true, state: { url, navigate: true } }).then(() => onTab?.(leaf));
    }
    return "internal";
  }
  openExternal(url);
  return "external";
}
