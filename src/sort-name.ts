// 言語名と国名を、表示言語での順に並べるための名前

/** 漢字で始まる日本語名の読み。照合順序（Intl.Collator）は漢字の読みを知らず、仮名の後にまとめてしまう */
const JA_READINGS: Record<string, string> = {
  英: "エイ", 韓国: "カンコク", 広東: "カントン", 四川: "シセン", 台湾: "タイワン", 中央: "チュウオウ", 中国: "チュウゴク",
  南部: "ナンブ", 日本: "ニホン", 標準: "ヒョウジュン", 北部: "ホクブ", 香港: "ホンコン", 南アフリカ: "ミナミアフリカ",
};
const JA_KANJI = new RegExp(`^(${Object.keys(JA_READINGS).join("|")})`);

/** 並べ替えに使う名前：日本語は読み、アラビア語は定冠詞「ال」を除いた形（辞書の並べ方）。ほかは名前のまま */
export function sortName(name: string, ui: string): string {
  if (ui === "ja") return name.replace(JA_KANJI, (k) => JA_READINGS[k] ?? k);
  if (ui === "ar") return name.replace(/^ال/, "");
  return name;
}
