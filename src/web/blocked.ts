// Web ビューアを通さないサイト（認証の画面が繰り返されるサイト）を見分けて、そのサイトだけ外部ブラウザで開く。
// 認証をすり抜けることはしない。繰り返しに気づいて、外部ブラウザを勧めるだけ。

/** URL やサイトの名前から、比べるためのホスト名（www. を除く）。分からなければ空文字 */
export function siteOf(text: string): string {
  const s = text.trim();
  if (!s) return "";
  try {
    const u = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(s) ? s : `https://${s}`);
    return /^https?:$/.test(u.protocol) ? u.hostname.replace(/^www\./, "") : "";
  } catch {
    return "";
  }
}

/** 設定の欄（1行に1つ）を、サイトの一覧にする */
export function parseSites(text: string): string[] {
  return [...new Set(text.split(/[\s,、]+/).map(siteOf).filter(Boolean))];
}

/** いつも外部ブラウザで開くサイトか（サブドメインも含む） */
export function isExternalSite(url: string, sites: string[]): boolean {
  const host = siteOf(url);
  return !!host && sites.some((s) => host === s || host.endsWith(`.${s}`));
}

/** この回数だけ認証の画面が続いたら、通らないサイトとみなす（1回なら、ふつうに通ることがある） */
export const BLOCKED_AFTER = 2;
/** 1回目でも、これだけ待って認証の画面のままなら、同じように扱う */
export const BLOCKED_AFTER_MS = 15_000;

/** 認証の画面で返る応答の番号 */
export const mayBeChallenge = (status: number | undefined): boolean => status === 403 || status === 503;

/** ページの中で調べる式：Cloudflare の認証の画面か（言語によらない目印で見る） */
export const CHALLENGE_PROBE = `!!(window._cf_chl_opt || document.querySelector('script[src*="/cdn-cgi/challenge-platform/"]'))`;
