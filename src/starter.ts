// 初めての人に用意しておく列。何もない画面から始めさせず、4つの分野を関心のタグとして入れる（購読は自動登録が行う）。
// その隣の1列は空けておき、列を自分で選べることを伝える（reader-view.ts の空き枠）。

import type { FeedianSettings } from "./types";
import { conceptLabel } from "./catalog/vocab";

/** 最初の列（左から） */
export const STARTER_FIELDS = ["news", "technology", "science", "business"] as const;

type Starter = Pick<FeedianSettings, "interestTags" | "subscriptions" | "customColumns" | "columnOrder" | "autoRegister" | "starterOffered" | "freeColumn">;

/**
 * まだ何も選んでいない人の設定に、最初の列を入れる。入れたら true。
 * 一度だけ行う（あとで全部外した人に、もう一度入れない）。タグ・購読・列のどれかがある人の設定は変えない
 */
export function offerStarter(s: Starter, lang: string): boolean {
  if (s.starterOffered || !s.autoRegister || s.interestTags.length || s.subscriptions.length || s.customColumns.length) return false;
  s.starterOffered = true;
  s.freeColumn = true;
  s.interestTags = STARTER_FIELDS.map((id) => conceptLabel(id, lang));
  // 並びを決めておかないと、記事の多い順に並ぶ
  s.columnOrder = [...STARTER_FIELDS];
  return true;
}
