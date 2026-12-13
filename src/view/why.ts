// 「なぜ関連するか」を一行の文にする。関連パネルと、ノートの列のカードで使う。

import type { App } from "obsidian";
import type { Why } from "../related/engine";
import { conceptLabel } from "../catalog/vocab";
import type { I18n } from "../i18n";

export function formatWhy(why: Why, app: App, i18n: I18n, lang: string): string {
  const { t } = i18n;
  if (why.kind === "mention") return t("why.mention");
  const label = (it: { type: string; value: string }) => {
    if (it.type === "term") return t("why.term", { term: it.value });
    if (it.type === "concept") return conceptLabel(it.value, lang);
    if (it.type === "tag") return `#${it.value}`;
    const f = app.vault.getFileByPath(it.value);
    return `[[${f?.basename ?? it.value}]]`;
  };
  const items = why.items.map(label);
  if (why.kind === "shared") return t("why.shared", { items: items.join(t("why.sep")) });
  return t("why.path", { items: items.join(" → ") || "…" });
}
