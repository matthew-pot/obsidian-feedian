// サムネイル：フィードに画像の無い記事は、記事のページが示す代表の画像（og:image など）を使う。
// ページの解析は Obsidian に依存しない（テストできるように）。取得は main.ts が requestUrl で行う。

/** 相対の URL を絶対にする（http(s) だけ） */
function absolutize(url: string, base: string): string | null {
  try {
    const u = new URL(url, base);
    return u.protocol === "http:" || u.protocol === "https:" ? u.href : null;
  } catch {
    return null;
  }
}

/** サムネイルにしない画像（計測用の1ピクセル、絵文字、アイコン、アバター、共有ボタン、フィードの広告） */
const NOT_A_PICTURE =
  /(^|[/.])(pixel|spacer|blank|transparent|tracking|beacon)[\w-]*\.(gif|png)|\/emoji\/|s\.w\.org\/images\/core\/emoji|gravatar\.com\/avatar|feeds\.feedburner\.com\/~|feedburner\.com\/~ff|stats\.wordpress\.com|\/(share|social|icons?)\/[\w-]*\.(png|svg|gif)|\.svg(\?|$)|\/favicon/i;

/** 画像として使えそうな URL か（http(s) で、明らかに写真でないものは除く） */
export function usableImage(url: string | null | undefined): boolean {
  if (!url) return false;
  if (!/^https?:\/\//i.test(url)) return false;
  return !NOT_A_PICTURE.test(url);
}

/** img 要素の width・height の属性が、小さい（アイコンや計測用）と分かるか */
function tinyByAttr(img: Element): boolean {
  const n = (v: string | null) => (v && /^\d+$/.test(v) ? Number(v) : null);
  const w = n(img.getAttribute("width"));
  const h = n(img.getAttribute("height"));
  return (w !== null && w < 80) || (h !== null && h < 60);
}

/** 本文の HTML から、サムネイルにする最初の画像（小さいものや写真でないものは飛ばす） */
export function firstImage(html: string, base: string): string | null {
  if (!html) return null;
  const doc = new DOMParser().parseFromString(html, "text/html");
  for (const img of Array.from(doc.querySelectorAll("img"))) {
    if (tinyByAttr(img)) continue;
    // 遅延読み込みの画像は、本当の URL を data-src などに入れていることが多い
    const src = ["data-src", "data-lazy-src", "data-original", "src"].map((a) => img.getAttribute(a)).find((v) => v && !v.startsWith("data:"));
    if (!src) continue;
    const abs = absolutize(src, base);
    if (abs && usableImage(abs)) return abs;
  }
  return null;
}

/**
 * 記事のページの HTML から、代表の画像（og:image、twitter:image、image_src、JSON-LD の image）を探す。
 * 見つからなければ本文の最初の画像。どれも無ければ null
 */
export function pageImage(html: string, url: string): string | null {
  if (!html) return null;
  const doc = new DOMParser().parseFromString(html, "text/html");
  const pick = (raw: string | null | undefined): string | null => {
    if (!raw) return null;
    const abs = absolutize(raw.trim(), url);
    return abs && usableImage(abs) ? abs : null;
  };
  const meta = (attr: string, names: string[]) => {
    for (const name of names) {
      const v = pick(doc.querySelector(`meta[${attr}="${name}" i]`)?.getAttribute("content"));
      if (v) return v;
    }
    return null;
  };
  const found =
    meta("property", ["og:image:secure_url", "og:image", "og:image:url"]) ??
    meta("name", ["twitter:image", "twitter:image:src", "og:image", "thumbnail"]) ??
    meta("itemprop", ["image"]) ??
    pick(doc.querySelector('link[rel="image_src" i]')?.getAttribute("href")) ??
    jsonLdImage(doc, pick);
  if (found) return found;
  const body = doc.querySelector("article") ?? doc.querySelector("main") ?? doc.body;
  return body ? firstImage(body.innerHTML, url) : null;
}

/** JSON-LD（schema.org の NewsArticle など）の image。文字列・{url}・配列のどれでも */
function jsonLdImage(doc: Document, pick: (raw: string | null | undefined) => string | null): string | null {
  const fromValue = (v: unknown): string | null => {
    if (typeof v === "string") return pick(v);
    if (Array.isArray(v)) {
      for (const x of v) {
        const r = fromValue(x);
        if (r) return r;
      }
      return null;
    }
    if (v && typeof v === "object") {
      const o = v as Record<string, unknown>;
      return fromValue(o.url ?? o.contentUrl ?? o.image ?? null);
    }
    return null;
  };
  const visit = (node: unknown): string | null => {
    if (Array.isArray(node)) {
      for (const x of node) {
        const r = visit(x);
        if (r) return r;
      }
      return null;
    }
    if (!node || typeof node !== "object") return null;
    const o = node as Record<string, unknown>;
    return fromValue(o.image ?? o.thumbnailUrl ?? null) ?? visit(o["@graph"] ?? null);
  };
  for (const s of Array.from(doc.querySelectorAll('script[type="application/ld+json"]'))) {
    try {
      const r = visit(JSON.parse(s.textContent ?? ""));
      if (r) return r;
    } catch {
      // 壊れた JSON-LD は飛ばす
    }
  }
  return null;
}
