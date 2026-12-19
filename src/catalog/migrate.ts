// 分野と話題の分け方を変えたとき（0.37、0.38）に、保存してある設定を新しい分け方に合わせる。Obsidian に依存しない。

import type { Subscription } from "../types";
import { isUnder, resolveTag } from "./catalog";
import { MERGED_CONCEPTS, mainTopic, topField } from "./vocab";

export interface TopicSettings {
  subscriptions: Pick<Subscription, "url" | "group" | "also" | "movedFrom" | "fromTag">[];
  customColumns: string[];
  columnOrder: string[];
  columnNames: Record<string, string>;
}

const renamed = (key: string): string => (Object.hasOwn(MERGED_CONCEPTS, key) ? (MERGED_CONCEPTS[key] ?? key) : key);
const renameAll = (keys: string[]): string[] => [...new Set(keys.map(renamed))];

/** なくした話題の id を、まとめた先の id に替える。何度行っても同じ結果になる */
export function renameMergedTopics(s: TopicSettings): void {
  s.customColumns = renameAll(s.customColumns);
  s.columnOrder = renameAll(s.columnOrder);
  for (const [from, to] of Object.entries(MERGED_CONCEPTS)) {
    const name = s.columnNames[from];
    if (name === undefined) continue;
    // まとめた先に利用者の付けた名前があれば、そちらを残す
    s.columnNames[to] ??= name;
    delete s.columnNames[from];
  }
  for (const sub of s.subscriptions) {
    sub.group = renamed(sub.group);
    if (sub.movedFrom !== undefined) sub.movedFrom = renamed(sub.movedFrom);
    if (sub.also) {
      const also = renameAll(sub.also).filter((k) => k !== sub.group);
      if (also.length) sub.also = also;
      else delete sub.also;
    }
  }
}

/**
 * 新しくできた分野のフィードを、それまで自動で入っていた列から、新しい分野の列に移す。moves は、新しい分野 → 前にいた列。
 * 利用者が自分で移したフィード、カタログにないフィード、「政治」のように元の列の話題のタグから購読したフィードは動かさない。
 */
export function moveToNewFields(s: TopicSettings, tagsOf: (url: string) => string[] | undefined, moves: Readonly<Record<string, readonly string[]>>): void {
  for (const [field, wasIn] of Object.entries(moves)) {
    let moved = false;
    for (const sub of s.subscriptions) {
      if (!wasIn.includes(sub.group) || sub.movedFrom !== undefined) continue;
      const tags = tagsOf(sub.url);
      if (!tags) continue;
      const via = sub.fromTag ? resolveTag(sub.fromTag) : null;
      const topic = (via && (tags.includes(via) ? via : tags.find((t) => isUnder(t, via)))) || mainTopic(tags);
      if (topField(topic) !== field) continue;
      sub.group = field;
      if (sub.also) {
        const also = sub.also.filter((k) => k !== field);
        if (also.length) sub.also = also;
        else delete sub.also;
      }
      moved = true;
    }
    // 並べ替えてある列には、記事の元いた列のすぐ前に入れる（何もしないと、いちばん後ろに出る）
    if (moved && s.columnOrder.length && !s.columnOrder.includes(field)) {
      const at = s.columnOrder.findIndex((k) => wasIn.includes(k));
      s.columnOrder.splice(at < 0 ? 0 : at, 0, field);
    }
  }
}
