import { describe, expect, it } from "vitest";
import { decodeBytes, declaredCharset, looksGarbled } from "../src/charset";

// 「日本語」を Shift_JIS・EUC-JP で書いたバイト列
const SJIS = [0x93, 0xfa, 0x96, 0x7b, 0x8c, 0xea];
const EUC = [0xc6, 0xfc, 0xcb, 0xdc, 0xb8, 0xec];
const ascii = (s: string) => [...s].map((c) => c.charCodeAt(0));
const buf = (...parts: number[][]) => new Uint8Array(parts.flat()).buffer;
const repeat = (b: number[], n: number) => Array.from({ length: n }, () => b).flat();

describe("charset", () => {
  it("reads the charset from the Content-Type header", () => {
    expect(decodeBytes(buf(ascii("<p>"), SJIS, ascii("</p>")), "text/html; charset=Shift_JIS")).toBe("<p>日本語</p>");
  });
  it("reads <meta charset> when the header has none", () => {
    expect(decodeBytes(buf(ascii('<html><head><meta charset="euc-jp"></head><p>'), EUC), "text/html")).toContain("日本語");
    expect(decodeBytes(buf(ascii('<meta http-equiv="Content-Type" content="text/html; charset=shift_jis">'), SJIS))).toContain("日本語");
  });
  it("reads the XML declaration of a feed", () => {
    expect(decodeBytes(buf(ascii('<?xml version="1.0" encoding="Shift_JIS"?><rss><title>'), SJIS))).toContain("<title>日本語");
  });
  it("keeps UTF-8 and strips the BOM", () => {
    const utf8 = [...new TextEncoder().encode("日本語")];
    expect(decodeBytes(buf([0xef, 0xbb, 0xbf], utf8))).toBe("日本語");
    expect(decodeBytes(buf(utf8), "text/html")).toBe("日本語");
  });
  it("guesses Japanese encodings when nothing is declared and UTF-8 fails", () => {
    expect(decodeBytes(buf(ascii("<p>"), repeat(SJIS, 20)))).toBe("<p>" + "日本語".repeat(20));
    expect(decodeBytes(buf(ascii("<p>"), repeat(EUC, 20)))).toBe("<p>" + "日本語".repeat(20));
  });
  it("finds a declared charset and spots garbled text", () => {
    expect(declaredCharset(undefined, "<meta charset=UTF-8>")).toBe("utf-8");
    expect(looksGarbled("���́g�������h")).toBe(true);
    expect(looksGarbled("日本語の本文")).toBe(false);
  });
});
