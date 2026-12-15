// Web ビューアのページの中で動かす関数。文字列にして executeJavaScript で渡すので、外の変数や import を使わない
// （テストでは jsdom でそのまま呼ぶ）。訳文は文字としてだけ入れ、HTML としては読ませない。

/** 訳す文章のひとまとまり */
export interface PageItem {
  id: number;
  text: string;
}

/**
 * まだ訳していない文章を、いま見えている所の近く（上に1画面、下に2画面まで）から集める。見えている所から順に並べる。
 * リンクや強調を含む段落は [文字](#g番号) の形で一つの文章にし、訳したあとで元の要素に戻す。
 * ナビゲーション・入力欄・コードなどは集めない
 */
export function collectPage(): PageItem[] {
  interface Rec {
    root: Node;
    units: Node[];
    nodes: Text[];
    values: string[];
    rich: boolean;
    created: Text[];
    tr: string | null;
  }
  const w = window as unknown as { __feedianTr?: { recs: Rec[]; done: WeakSet<Node>; split: WeakSet<Node> } };
  const st = (w.__feedianTr ??= { recs: [], done: new WeakSet(), split: new WeakSet() });
  if (!window.document.body) return [];
  const SKIP =
    "script,style,noscript,template,svg,math,code,pre,kbd,samp,textarea,input,select,button,nav,footer,aside,iframe,canvas,video,audio,[contenteditable=''],[contenteditable=true],[translate=no],.notranslate,[aria-hidden=true],[role=navigation],[role=menu],[role=search]";
  const letters = /\p{L}/u;
  const groups: { block: Element; nodes: Text[] }[] = [];
  const blockOf = (el: Element): Element => {
    let e = el;
    while (e.parentElement && e !== window.document.body && /^(inline|contents|ruby)$/.test(getComputedStyle(e).display || "inline")) e = e.parentElement;
    return e;
  };
  const skipped = new Map<Element, boolean>();
  const walker = window.document.createTreeWalker(window.document.body, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  let last = null as { block: Element; nodes: Text[] } | null;
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    if (n.nodeType === 1) {
      if ((n as Element).tagName === "BR") last = null;
      continue;
    }
    const p = n.parentElement;
    if (!p) continue;
    let skip = skipped.get(p);
    if (skip === undefined) {
      skip = !!p.closest(SKIP);
      skipped.set(p, skip);
    }
    if (skip) continue;
    const block = blockOf(p);
    if (last?.block === block) last.nodes.push(n as Text);
    else {
      last = { block, nodes: [n as Text] };
      groups.push(last);
    }
  }
  const H = window.innerHeight || 800;
  const found: { id: number; text: string; top: number }[] = [];
  const add = (top: number, rec: Rec, text: string) => {
    rec.nodes.forEach((x) => st.done.add(x));
    found.push({ id: st.recs.push(rec) - 1, text, top });
  };
  const clean = (s: string) => s.replace(/\s+/g, " ");
  for (const g of groups) {
    const fresh = g.nodes.filter((x) => !st.done.has(x));
    if (!fresh.some((x) => letters.test(x.data))) continue;
    const r = g.block.getBoundingClientRect();
    if (r.bottom < -H || r.top > H * 3) continue;
    if (typeof g.block.checkVisibility === "function" && !g.block.checkVisibility()) continue;
    const single = (x: Text) =>
      letters.test(x.data) && add(r.top, { root: x.parentNode as Node, units: [x], nodes: [x], values: [x.data], rich: false, created: [], tr: null }, clean(x.data).trim());
    const real = g.nodes.filter((x) => x.data.trim());
    if (real.length === 1 || fresh.length !== g.nodes.length || g.nodes.some((x) => st.split.has(x))) {
      fresh.forEach(single);
      continue;
    }
    // 段落の直下の子（文字か、リンクや強調の要素）に分ける。全体が一つの要素に入っていれば、その中を見る
    let root: Node = g.block;
    let units: Node[] = [];
    for (;;) {
      units = [];
      for (const x of real) {
        let u: Node = x;
        while (u.parentNode && u.parentNode !== root) u = u.parentNode;
        if (!units.includes(u)) units.push(u);
      }
      if (units.length !== 1 || units[0]?.nodeType !== 1) break;
      root = units[0];
    }
    const range: Node[] = [];
    for (let c: Node | null = units[0] ?? null; c; c = c.nextSibling) {
      range.push(c);
      if (c === units[units.length - 1]) break;
    }
    // 空白だけの要素（改行しない空白など）は、ただの空白とみなす。そこで文を切ると、意味の通らない訳になる
    const blank = (c: Node) => /^(SPAN|A|B|I|EM|STRONG|SMALL|SUP|SUB|WBR)$/.test((c as Element).tagName ?? "") && !(c as Element).firstElementChild && !c.textContent?.trim();
    const inside = (u: Node) => g.nodes.filter((x) => u.contains(x) && letters.test(x.data));
    // 画像などがはさまる段落や、一つの要素の中に文字がいくつもある段落は、文字ごとに訳す
    if (range.some((c) => (c.nodeType === 1 && !units.includes(c) && !blank(c)) || (c.nodeType === 1 && inside(c).length > 1))) {
      fresh.forEach(single);
      continue;
    }
    const text = range
      .map((c, i) => {
        if (c.nodeType === 3) return clean((c as Text).data);
        if (c.nodeType !== 1 || blank(c)) return c.textContent && c.nodeType === 1 ? " " : "";
        const t = inside(c)[0];
        return `[${t ? clean(t.data).replace(/[[\]]/g, "").trim() : String(i)}](#g${i})`;
      })
      .join("")
      .replace(/ +/g, " ")
      .trim();
    add(r.top, { root, units: range, nodes: g.nodes, values: g.nodes.map((x) => x.data), rich: true, created: [], tr: null }, text);
  }
  const rank = (t: number) => (t >= -50 ? t : H * 3 - t);
  return found.sort((a, b) => rank(a.top) - rank(b.top)).map(({ id, text }) => ({ id, text }));
}

/** 訳文をページに入れる。リンクや強調の印が崩れた訳文は入れず、次に集めるときに文字ごとに訳す */
export function applyPage(list: PageItem[]): void {
  interface Rec {
    root: Node;
    units: Node[];
    nodes: Text[];
    values: string[];
    rich: boolean;
    created: Text[];
    tr: string | null;
  }
  const st = (window as unknown as { __feedianTr?: { recs: Rec[]; done: WeakSet<Node>; split: WeakSet<Node> } }).__feedianTr;
  if (!st) return;
  for (const { id, text } of list) {
    const r = st.recs[id];
    if (!r || !r.root.isConnected || !text.trim()) continue;
    if (!r.rich) {
      const x = r.nodes[0];
      const v = r.values[0] ?? "";
      if (!x) continue;
      r.tr = text;
      x.data = (/^\s*/.exec(v)?.[0] ?? "") + text.trim() + (/\s*$/.exec(v)?.[0] ?? "");
      continue;
    }
    const pieces = text.split(/\[([^[\]]*)\]\(\s*#g(\d+)\s*\)/);
    const ids = pieces.filter((_, i) => i % 3 === 2).map(Number);
    const blank = (c: Node) => /^(SPAN|A|B|I|EM|STRONG|SMALL|SUP|SUB|WBR)$/.test((c as Element).tagName ?? "") && !(c as Element).firstElementChild && !c.textContent?.trim();
    const want = r.units.flatMap((u, i) => (u.nodeType === 1 && !blank(u) ? [i] : []));
    const intact = ids.length === want.length && want.every((i) => ids.includes(i)) && r.units.every((u) => u.parentNode === r.root);
    if (!intact || pieces.some((s, i) => i % 3 === 0 && s.includes("#g"))) {
      r.nodes.forEach((x) => {
        st.done.delete(x);
        st.split.add(x);
      });
      continue;
    }
    const after = r.units[r.units.length - 1]?.nextSibling ?? null;
    const plain = r.units.filter((u): u is Text => u.nodeType === 3);
    const order: Node[] = [];
    for (let i = 0; i < pieces.length; i += 3) {
      const s = pieces[i] ?? "";
      if (s) {
        let x = plain.shift();
        if (!x) {
          x = window.document.createTextNode("");
          r.created.push(x);
          st.done.add(x);
        }
        x.data = s;
        order.push(x);
      }
      const unit = i + 2 < pieces.length ? r.units[Number(pieces[i + 2])] : undefined;
      if (!unit) continue;
      const t = r.nodes.find((x) => unit.contains(x) && /\p{L}/u.test(x.data));
      const label = (pieces[i + 1] ?? "").trim();
      if (t && label) t.data = label;
      order.push(unit);
    }
    for (const x of plain) {
      x.data = "";
      order.push(x);
    }
    // 空白だけの要素は、訳文の邪魔にならないよう末尾に置く
    for (const u of r.units) if (u.nodeType === 1 && blank(u)) order.push(u);
    r.tr = text;
    for (const x of order) r.root.insertBefore(x, after && after.parentNode === r.root ? after : null);
  }
}

/** 入れた訳文をすべて原文に戻し、もう一度入れられる形で返す */
export function restorePage(): PageItem[] {
  interface Rec {
    root: Node;
    units: Node[];
    nodes: Text[];
    values: string[];
    created: Text[];
    tr: string | null;
  }
  const st = (window as unknown as { __feedianTr?: { recs: Rec[]; done: WeakSet<Node> } }).__feedianTr;
  const out: PageItem[] = [];
  st?.recs.forEach((r, id) => {
    if (r.tr === null) {
      // 集めたがまだ訳していない文章は、次に訳すときにもう一度集める
      r.nodes.forEach((x) => st.done.delete(x));
      return;
    }
    out.push({ id, text: r.tr });
    r.tr = null;
    if (!r.root.isConnected) return;
    r.nodes.forEach((x, i) => (x.data = r.values[i] ?? ""));
    const tail = [...r.units, ...r.created].filter((u) => u.parentNode === r.root);
    let after: Node | null = null;
    for (const c of Array.from(r.root.childNodes)) if (tail.includes(c)) after = c.nextSibling;
    if (r.units.length > 1) for (const u of r.units) if (u.parentNode === r.root) r.root.insertBefore(u, after);
    r.created.forEach((x) => x.remove());
    r.created = [];
  });
  return out;
}

/** ページの中で fn を呼ぶコード */
export function pageCall(fn: (...a: never[]) => unknown, ...args: unknown[]): string {
  return `JSON.stringify((${fn.toString()})(${args.map((a) => JSON.stringify(a)).join(",")})??null)`;
}
