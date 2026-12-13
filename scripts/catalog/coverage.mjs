// カタログの網羅の具合を、言語 × 分野の表で示す（見直しで手薄なところを探すため）。
// 使い方: node scripts/catalog/coverage.mjs [catalog/feeds.json]
import { readFileSync } from "fs";

const LANGS = ["en", "ja", "ko", "zh-Hans", "zh-Hant", "es", "pt-BR", "ar", "hi", "id", "fr", "de", "it"];
const src = readFileSync(new URL("../../src/catalog/vocab.ts", import.meta.url), "utf8");
// FIELDS の id と、SUBS の id → 上位の分野
const fields = [...src.matchAll(/^\s*\{ id: "([a-z-]+)", labels:/gm)].map((m) => m[1]);
const broader = new Map([...src.matchAll(/^\s*\["([a-z-]+)",\s*"([a-z-]+)",\s*"/gm)].map((m) => [m[1], m[2]]));
const top = (tag) => (fields.includes(tag) ? tag : broader.get(tag));

const { feeds } = JSON.parse(readFileSync(process.argv[2] ?? "catalog/feeds.json", "utf8"));
const live = feeds.filter((f) => f.status !== "stopped");
const count = new Map();
for (const f of live) {
  const tops = new Set((f.tags ?? []).map(top).filter(Boolean));
  for (const t of tops) count.set(`${f.lang}|${t}`, (count.get(`${f.lang}|${t}`) ?? 0) + 1);
}
const pad = (s, n) => String(s).padEnd(n);
console.log(pad("field", 22) + LANGS.map((l) => pad(l, 8)).join(""));
for (const fld of fields) console.log(pad(fld, 22) + LANGS.map((l) => pad(count.get(`${l}|${fld}`) ?? "·", 8)).join(""));
const empty = [];
for (const fld of fields) for (const l of LANGS) if (!count.get(`${l}|${fld}`)) empty.push(`${l}/${fld}`);
console.log(`\n${live.length} live feeds; ${empty.length} empty cells of ${fields.length * LANGS.length}.`);
