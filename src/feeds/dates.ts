// フィードの日付を読む。RFC 822 の月名を英語以外で書くフィードがある（例："13 Des 2026"、"5 mai 2026"）ので、
// 主な言語の月名・曜日名を英語に置き換えてから読む。
// scripts/catalog/verify.mjs にも同じ表がある（変えるときは両方）。

const MONTHS: [RegExp, string][] = [
  [/\b(jan(?:v|u|eiro|vier|nar|uari|uary)?\.?|ene(?:ro)?\.?|genn?(?:aio)?\.?|janv\.?)\b/gi, "Jan"],
  [/\b(feb(?:r|rero|ruari|ruar|braio|ruary)?\.?|fev(?:ereiro)?\.?|févr?(?:ier)?\.?)\b/gi, "Feb"],
  [/\b(m[aä]r(?:z|zo|s|et|ço|ch)?\.?)\b/gi, "Mar"],
  [/\b(apr(?:il|ile)?\.?|abr(?:il)?\.?|avr(?:il)?\.?)\b/gi, "Apr"],
  [/\b(mei|mai|mayo?|maggio|maio)\b\.?/gi, "May"],
  [/\b(jun(?:i|io|ho|e)?\.?|juin|giu(?:gno)?\.?)\b/gi, "Jun"],
  [/\b(jul(?:i|io|ho|y)?\.?|juil(?:let)?\.?|lug(?:lio)?\.?)\b/gi, "Jul"],
  [/\b(ag[ou](?:s|stus|sto)?\.?|aug(?:ust|usti)?\.?|août)\b/gi, "Aug"],
  [/\b(sep(?:t|tember|tiembre|tembre|tembro)?\.?|set(?:t|embro|tembre)?\.?)\b/gi, "Sep"],
  [/\b(o[ck]t(?:ober|ubre|obre|ubro)?\.?|ott(?:obre)?\.?|out(?:ubro)?\.?)\b/gi, "Oct"],
  [/\b(nov(?:ember|iembre|embre|embro)?\.?)\b/gi, "Nov"],
  [/\b(de[szc](?:ember|iembre|embre|embro)?\.?|dic(?:iembre|embre)?\.?|déc(?:embre)?\.?)\b/gi, "Dec"],
];
// 曜日は読むのに要らないので消す（"Sen, 13 Des 2026" など）
const WEEKDAY = /^\s*[^\d,]{2,12},\s*/;

export function parseFeedDate(s: string): number {
  if (!s) return NaN;
  const t = Date.parse(s);
  if (!Number.isNaN(t)) return t;
  let x = s.replace(WEEKDAY, "");
  for (const [re, en] of MONTHS) x = x.replace(re, en);
  return Date.parse(x);
}
