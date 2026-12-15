// 転送（3xx の Location）の行き先をたどる。Obsidian の requestUrl は転送をたどったあとの URL を教えないので、
// フィードの無いサイトを別の名前（isw.org → 本来のドメインなど）で貼られたときに、本来のホスト名を知るのに使う。
// デスクトップ版だけ（Node の http・https で HEAD を送り、本文は読まない）。モバイルではもとの URL のまま。

import { Platform } from "obsidian";

interface ResLike {
  statusCode?: number;
  headers: Record<string, string | string[] | undefined>;
  resume: () => void;
}
interface ReqLike {
  on: (ev: "error" | "timeout", fn: () => void) => void;
  destroy: () => void;
  end: () => void;
}
type RequestFn = (url: URL, opts: { method: string; timeout: number; headers: Record<string, string> }, cb: (res: ResLike) => void) => ReqLike;

/** 名乗る名前。ブラウザを装わない（識別名が空だと断るサイトがあるので、Feedian と正直に名乗る） */
const USER_AGENT = "Feedian (Obsidian plugin; +https://github.com/matthew-pot/obsidian-feedian)";

function location(url: string, request: RequestFn): Promise<string | null> {
  return new Promise((resolve) => {
    let u: URL;
    try {
      u = new URL(url);
    } catch {
      resolve(null);
      return;
    }
    const req = request(u, { method: "HEAD", timeout: 10_000, headers: { "User-Agent": USER_AGENT } }, (res) => {
      res.resume();
      const loc = res.headers["location"];
      const code = res.statusCode ?? 0;
      try {
        resolve(code >= 300 && code < 400 && typeof loc === "string" ? new URL(loc, url).href : null);
      } catch {
        resolve(null);
      }
    });
    req.on("error", () => resolve(null));
    req.on("timeout", () => {
      req.destroy();
      resolve(null);
    });
    req.end();
  });
}

/** 転送をたどった最後の URL（最大5回）。たどれなければ、もとの URL */
export async function finalUrl(url: string, hops = 5): Promise<string> {
  if (!Platform.isDesktopApp) return url;
  const req = (window as unknown as { require?: (m: string) => unknown }).require;
  if (!req) return url;
  let cur = url;
  for (let i = 0; i < hops; i++) {
    const mod = req(cur.startsWith("http:") ? "http" : "https") as { request: RequestFn };
    const next = await location(cur, mod.request);
    if (!next || next === cur) break;
    cur = next;
  }
  return cur;
}
