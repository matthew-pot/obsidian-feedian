// src/feeds/dates.ts と同じ表（フィードの日付を、英語以外の月名でも読む）
const MONTHS = [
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

export function parseFeedDate(s) {
  if (!s) return NaN;
  const t = Date.parse(s);
  if (!Number.isNaN(t)) return t;
  let x = s.replace(WEEKDAY, "");
  for (const [re, en] of MONTHS) x = x.replace(re, en);
  return Date.parse(x);
}
