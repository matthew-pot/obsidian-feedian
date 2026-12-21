// カタログを小さくして持つ。main.js に同梱する一覧（esbuild.config.mjs がビルドのときに packCatalog を通す）と、
// 取得して data.json に置く一覧の、どちらにも使う。中身はリポジトリの catalog/*.json と同じで、アプリの使わない項目だけを落とす。

import { deflateSync, inflateSync, strFromU8, strToU8 } from "fflate";
import { isCatalog, type Catalog } from "./catalog";

/** 圧縮した一覧。版は、展開しなくても比べられるように外に出しておく */
export interface PackedCatalog {
  version: string;
  /** JSON を deflate で圧縮し、base64 にしたもの */
  packed: string;
}

/** アプリでは使わない項目（カタログの点検で使う記録と、一意でない id） */
const UNUSED: ReadonlySet<string> = new Set(["id", "addedAt", "lastPublished", "failures"]);

export function isPacked(x: unknown): x is PackedCatalog {
  const p = x as PackedCatalog | null;
  return typeof p?.version === "string" && typeof p.packed === "string";
}

export function packCatalog(c: Catalog): PackedCatalog {
  const json = JSON.stringify(c, (key, value: unknown) => (UNUSED.has(key) ? undefined : value));
  const bytes = deflateSync(strToU8(json), { level: 9 });
  let bin = "";
  // 一度に渡せる引数の数には上限がある
  for (let i = 0; i < bytes.length; i += 8192) bin += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return { version: c.version, packed: btoa(bin) };
}

/** 展開する。圧縮していない一覧（前の版が data.json に置いたもの）はそのまま返し、壊れていれば null */
export function unpackCatalog(x: unknown): Catalog | null {
  if (!isPacked(x)) return isCatalog(x) ? x : null;
  try {
    const bytes = Uint8Array.from(atob(x.packed), (ch) => ch.charCodeAt(0));
    const c: unknown = JSON.parse(strFromU8(inflateSync(bytes)));
    return isCatalog(c) ? c : null;
  } catch {
    return null;
  }
}

/**
 * 同梱の一覧と取得した一覧から、新しい方を返す。展開は必要になったときに一度だけ行い、同じ一覧には同じものを返す
 * （呼ぶ側は、返るものが変わったかどうかで、作り置きを捨てるかを決めている）
 */
export class CatalogSource {
  private opened: { from: unknown; catalog: Catalog } | null = null;

  constructor(private bundled: Catalog | PackedCatalog) {}

  /** 取得した一覧が、同梱のものより新しいか */
  isNewer(remote: unknown): boolean {
    return (isPacked(remote) || isCatalog(remote)) && remote.version > this.bundled.version;
  }

  read(remote: unknown): Catalog {
    if (this.isNewer(remote)) {
      const c = this.open(remote);
      if (c) return c;
    }
    return this.open(this.bundled) ?? { version: this.bundled.version, feeds: [] };
  }

  /** data.json に置く形にする。同梱のものより新しくなければ、置いておく必要はない */
  keep(remote: unknown): PackedCatalog | undefined {
    if (!this.isNewer(remote)) return undefined;
    return isPacked(remote) ? remote : packCatalog(remote as Catalog);
  }

  /** 展開できなかった一覧（呼ばれるたびに試し直さない） */
  private broken: unknown = null;

  private open(from: unknown): Catalog | null {
    if (this.opened && this.opened.from === from) return this.opened.catalog;
    if (this.broken === from) return null;
    const catalog = unpackCatalog(from);
    if (catalog) this.opened = { from, catalog };
    else this.broken = from;
    return catalog;
  }
}
