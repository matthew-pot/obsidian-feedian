// サムネイル：フィードに画像の無い記事や、画像を表示できない記事は、記事のページから画像を探す。
// 順に：ページの代表の画像（og:image など）→ 記事の中の意味のある画像 → サイトのロゴ。
// ページの解析は Obsidian に依存しない（テストできるように）。取得と表示できるかの確認は main.ts が行う。

/** 相対の URL を絶対にする（http(s) だけ） */
function absolutize(url: string, base: string): string | null {
  try {
    const u = new URL(url, base);
    return u.protocol === "http:" || u.protocol === "https:" ? u.href : null;
  } catch {
    return null;
  }
}

/** サムネイルにしない画像（計測用の1ピクセル、絵文字、アイコン、アバター、共有ボタン、フィードの広告、ロゴ） */
const NOT_A_PICTURE =
  /(^|[/.])(pixel|spacer|blank|transparent|tracking|beacon)[\w-]*\.(gif|png)|\/emoji\/|s\.w\.org\/images\/core\/emoji|gravatar\.com\/avatar|feeds\.feedburner\.com\/~|feedburner\.com\/~ff|stats\.wordpress\.com|\/(share|social|icons?)\/[\w-]*\.(png|svg|gif)|\.svg(\?|$)|\/favicon/i;

/** 画像として使えそうな URL か（http(s) で、明らかに写真でないものは除く） */
export function usableImage(url: string | null | undefined): boolean {
  if (!url) return false;
  if (!/^https?:\/\//i.test(url)) return false;
  return !NOT_A_PICTURE.test(url);
}

const num = (v: string | null) => (v && /^\d+$/.test(v) ? Number(v) : null);

/** img 要素の width・height の属性が、小さい（アイコンや計測用）と分かるか */
function tinyByAttr(img: Element): boolean {
  const w = num(img.getAttribute("width"));
  const h = num(img.getAttribute("height"));
  return (w !== null && w < 80) || (h !== null && h < 60);
}

/** img 要素の本当の URL（遅延読み込みの data-src、srcset ならいちばん大きいもの） */
function imgSrc(img: Element): string | null {
  const set = img.getAttribute("data-srcset") ?? img.getAttribute("srcset");
  if (set) {
    const best = set
      .split(",")
      .map((part) => part.trim().split(/\s+/))
      .map(([u, d]) => ({ u: u ?? "", w: Number.parseFloat(d ?? "") || 1 }))
      .filter((x) => x.u && !x.u.startsWith("data:"))
      .sort((a, b) => b.w - a.w)[0];
    if (best) return best.u;
  }
  return ["data-src", "data-lazy-src", "data-original", "src"].map((a) => img.getAttribute(a)).find((v) => v && !v.startsWith("data:")) ?? null;
}

/** 本文の HTML から、サムネイルにする最初の画像（小さいものや写真でないものは飛ばす） */
export function firstImage(html: string, base: string): string | null {
  if (!html) return null;
  const doc = new DOMParser().parseFromString(html, "text/html");
  return articleImages(doc.body, base)[0] ?? null;
}

/** 記事の飾りの部分（見出しの帯、メニュー、脚、横の欄、著者、共有、広告、関連記事、コメント） */
const CHROME = "header, nav, footer, aside, form, [class*='author' i], [class*='avatar' i], [class*='logo' i], [class*='share' i], [class*='social' i], [class*='advert' i], [class*='sponsor' i], [id*='ad-' i], [class*='related' i], [class*='recommend' i], [class*='comment' i], [class*='sidebar' i], [class*='widget' i]";

/**
 * 記事の中の意味のある画像を、よい順に（大きいもの・figure の中のものを先に。同じなら現れた順）。
 * 飾りの部分、小さい画像、写真でないものは除く
 */
export function articleImages(root: Element | null, base: string): string[] {
  if (!root) return [];
  const found: { url: string; score: number; i: number }[] = [];
  Array.from(root.querySelectorAll("img")).forEach((img, i) => {
    if (tinyByAttr(img) || img.closest(CHROME)) return;
    const raw = imgSrc(img);
    const abs = raw ? absolutize(raw.trim(), base) : null;
    if (!abs || !usableImage(abs) || found.some((f) => f.url === abs)) return;
    const w = num(img.getAttribute("width")) ?? 0;
    const h = num(img.getAttribute("height")) ?? 0;
    const score = (img.closest("figure, picture") ? 2 : 0) + (w >= 400 || h >= 300 ? 1 : 0);
    found.push({ url: abs, score, i });
  });
  return found.sort((a, b) => b.score - a.score || a.i - b.i).map((f) => f.url);
}

/**
 * 記事のページの HTML から、サムネイルの候補をよい順に：代表の画像（og:image、twitter:image、itemprop、
 * image_src、JSON-LD の image）、次に記事の中の意味のある画像。重なりは除く
 */
export function pageImageCandidates(html: string, url: string): string[] {
  if (!html) return [];
  const doc = new DOMParser().parseFromString(html, "text/html");
  const out: string[] = [];
  const add = (raw: string | null | undefined) => {
    const abs = raw ? absolutize(raw.trim(), url) : null;
    if (abs && usableImage(abs) && !out.includes(abs)) out.push(abs);
  };
  for (const name of ["og:image:secure_url", "og:image", "og:image:url"]) add(doc.querySelector(`meta[property="${name}" i]`)?.getAttribute("content"));
  for (const name of ["twitter:image", "twitter:image:src", "og:image", "thumbnail"]) add(doc.querySelector(`meta[name="${name}" i]`)?.getAttribute("content"));
  add(doc.querySelector('meta[itemprop="image" i]')?.getAttribute("content"));
  add(doc.querySelector('link[rel="image_src" i]')?.getAttribute("href"));
  for (const u of jsonLdUrls(doc, ["image", "thumbnailUrl"], false)) add(u);
  const body = doc.querySelector("article") ?? doc.querySelector("main, [role='main']") ?? doc.body;
  for (const u of articleImages(body, url)) if (!out.includes(u)) out.push(u);
  return out;
}

/** いちばんよい候補（無ければ null） */
export function pageImage(html: string, url: string): string | null {
  return pageImageCandidates(html, url)[0] ?? null;
}

/**
 * サイトのロゴの候補をよい順に：JSON-LD の発行元（publisher）のロゴ、itemprop="logo"、og:logo、
 * apple-touch-icon（大きい）、大きい icon、ふつうの icon。どれも無くても、最後にサイトの /favicon.ico を足す
 */
export function siteLogos(html: string, url: string): string[] {
  const out: string[] = [];
  const add = (raw: string | null | undefined) => {
    const abs = raw ? absolutize(raw.trim(), url) : null;
    if (abs && !out.includes(abs)) out.push(abs);
  };
  if (html) {
    const doc = new DOMParser().parseFromString(html, "text/html");
    for (const u of jsonLdUrls(doc, ["logo"], true)) add(u);
    add(doc.querySelector('meta[itemprop="logo" i], link[itemprop="logo" i]')?.getAttribute("content") ?? doc.querySelector('link[itemprop="logo" i]')?.getAttribute("href"));
    add(doc.querySelector('meta[property="og:logo" i]')?.getAttribute("content"));
    // アイコン：大きいものを先に（カードの枠の中に収めるので、大きいほうがきれい）
    const icons: { url: string; score: number }[] = [];
    doc.querySelectorAll("link[rel][href]").forEach((l) => {
      const rel = (l.getAttribute("rel") ?? "").toLowerCase().split(/\s+/);
      const touch = rel.includes("apple-touch-icon") || rel.includes("apple-touch-icon-precomposed");
      if (!touch && !rel.includes("icon")) return;
      const size = Number(/(\d+)x\d+/.exec(l.getAttribute("sizes") ?? "")?.[1] ?? 0) || (touch ? 180 : 32);
      icons.push({ url: l.getAttribute("href") ?? "", score: size + (touch ? 1 : 0) });
    });
    for (const i of icons.sort((a, b) => b.score - a.score)) add(i.url);
  }
  try {
    add(`${new URL(url).origin}/favicon.ico`);
  } catch {
    // URL でない
  }
  return out;
}

/**
 * JSON-LD（schema.org）の中から、指定した名前の項目の画像の URL を集める（文字列・{url}・配列・@graph のどれでも）。
 * deep：publisher などの入れ子の中も探す（ロゴ用）。記事の画像では探さない（author の image は顔写真なので）
 */
function jsonLdUrls(doc: Document, keys: string[], deep: boolean): string[] {
  const out: string[] = [];
  const take = (v: unknown): void => {
    if (typeof v === "string") out.push(v);
    else if (Array.isArray(v)) v.forEach(take);
    else if (v && typeof v === "object") {
      const o = v as Record<string, unknown>;
      take(o.url ?? o.contentUrl ?? null);
    }
  };
  const visit = (node: unknown, depth: number): void => {
    if (depth > 6 || !node || typeof node !== "object") return;
    if (Array.isArray(node)) return node.forEach((x) => visit(x, depth + 1));
    const o = node as Record<string, unknown>;
    for (const k of keys) if (k in o) take(o[k]);
    // ロゴは publisher などの中にあることが多い。記事の画像は @graph の中だけを見る
    for (const [k, v] of Object.entries(o)) if (!keys.includes(k) && v && typeof v === "object" && (deep || k === "@graph")) visit(v, depth + 1);
  };
  for (const s of Array.from(doc.querySelectorAll('script[type="application/ld+json" i]'))) {
    try {
      visit(JSON.parse(s.textContent ?? ""), 0);
    } catch {
      // 壊れた JSON-LD は飛ばす
    }
  }
  return out;
}
