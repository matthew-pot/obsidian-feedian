// 取得したページ・フィードを、そのページの文字コードで読む。
// Obsidian の requestUrl の text は、いつも UTF-8 として読む。Shift_JIS や EUC-JP のページ（ITmedia の記事など）は
// それでは文字化けするので、生のバイト列を、ページが示す文字コードで読み直す。
// 探す順は、ブラウザと同じく HTTP の Content-Type → BOM → 文書の中の宣言（<meta charset>・XML 宣言）。
// どれも無ければ UTF-8 で読み、化けた字が目立つときだけ、よく使われる他の文字コードを試す。

/** 文書の宣言を探す範囲（ブラウザも最初の 1024 バイトほどを見る。<head> が長いページのために広めにとる） */
const SNIFF_BYTES = 4096;
/** 宣言が無いときに試す文字コード（UTF-8 で読めなかったときだけ） */
const FALLBACKS = ["shift_jis", "euc-jp", "gbk", "big5", "euc-kr", "windows-1251", "windows-1252"];

export function declaredCharset(contentType: string | undefined, head: string): string {
  const fromHeader = /charset\s*=\s*["']?([\w.:-]+)/i.exec(contentType ?? "")?.[1];
  if (fromHeader) return fromHeader.toLowerCase();
  const meta =
    /<meta[^>]+charset\s*=\s*["']?\s*([\w.:-]+)/i.exec(head)?.[1] ??
    /<\?xml[^>]+encoding\s*=\s*["']([\w.:-]+)["']/i.exec(head)?.[1];
  return meta ? meta.toLowerCase() : "";
}

function decoder(label: string): TextDecoder | null {
  try {
    return new TextDecoder(label);
  } catch {
    return null;
  }
}

const broken = (s: string) => (s.match(/�/g) ?? []).length;

/** バイト列を、宣言された文字コード（無ければ UTF-8、読めなければ他の候補）で文字列にする */
export function decodeBytes(buf: ArrayBuffer, contentType?: string): string {
  const bytes = new Uint8Array(buf);
  if (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) return new TextDecoder("utf-8").decode(bytes.subarray(3));
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder("utf-16le").decode(bytes.subarray(2));
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder("utf-16be").decode(bytes.subarray(2));
  // 宣言は ASCII で書かれるので、先頭を1バイト1文字で読んで探す
  let head = "";
  for (const b of bytes.subarray(0, SNIFF_BYTES)) head += String.fromCharCode(b);
  const label = declaredCharset(contentType, head);
  const declared = label ? decoder(label) : null;
  if (declared) return declared.decode(bytes);
  const utf8 = new TextDecoder("utf-8").decode(bytes);
  // 宣言が無く、UTF-8 として読めない字が多い（0.1% より多い）ときだけ、他の文字コードで読み直して、化けがいちばん少ないものを使う
  const bad = broken(utf8);
  if (bad <= Math.max(2, utf8.length * 0.001)) return utf8;
  let best = utf8;
  let bestBad = bad;
  for (const l of FALLBACKS) {
    const d = decoder(l);
    if (!d) continue;
    const s = d.decode(bytes);
    const n = broken(s);
    if (n < bestBad) {
      best = s;
      bestBad = n;
    }
  }
  return best;
}

/** 文字化けした本文か（文字コードを取り違えて読んだときに出る置換文字 U+FFFD が目立つ） */
export function looksGarbled(text: string): boolean {
  return broken(text) >= 3;
}

/** requestUrl の応答の本文を、ページの文字コードで読む */
export function responseText(res: { arrayBuffer: ArrayBuffer; headers: Record<string, string> }): string {
  const type = Object.entries(res.headers ?? {}).find(([k]) => k.toLowerCase() === "content-type")?.[1];
  return decodeBytes(res.arrayBuffer, type);
}
