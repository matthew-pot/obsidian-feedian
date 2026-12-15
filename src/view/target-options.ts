// 訳す先の言語の選択肢（設定と、記事のポップアップで共通）

import type FeedianPlugin from "../main";
import { targetChoices, targetLabel } from "../languages";
import { serviceName } from "../translate";

/** 選んでいる翻訳サービスで訳せない言語は、最後にまとめて、選べない形で見せる（無い理由が分かるように） */
export function addTargetOptions(sel: HTMLSelectElement, plugin: FeedianPlugin, prefix = ""): void {
  const { languages, translation } = plugin.settings;
  const ui = plugin.i18n.lang;
  const { ready, unsupported } = targetChoices(translation.provider, languages, ui);
  for (const l of ready) sel.createEl("option", { value: l, text: prefix + targetLabel(l, ui) });
  if (!unsupported.length) return;
  const group = sel.createEl("optgroup", { attr: { label: plugin.i18n.t("settings.targetUnsupported", { service: serviceName(translation.provider) }) } });
  for (const l of unsupported) group.createEl("option", { value: l, text: prefix + targetLabel(l, ui) }).disabled = true;
}
