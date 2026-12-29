import { describe, expect, it } from "vitest";
import { LIMITS } from "@/lib/exam-sitting/types";
import { backspaceAt, insertAt, LETTER_ROWS, MARKS } from "./sit-arabic-layout";

describe("insertAt", () => {
  it("inserts at the start, in the middle and at the end", () => {
    expect(insertAt("بت", 0, 0, "ا")).toEqual({ value: "ابت", caret: 1 });
    expect(insertAt("بت", 1, 1, "ا")).toEqual({ value: "بات", caret: 2 });
    expect(insertAt("بت", 2, 2, "ا")).toEqual({ value: "بتا", caret: 3 });
  });

  it("replaces a selection", () => {
    expect(insertAt("one two", 0, 3, "ب")).toEqual({ value: "ب two", caret: 1 });
  });

  it("does not go past the limit", () => {
    const full = "a".repeat(LIMITS.answerChars);
    expect(insertAt(full, 5, 5, "ب")).toEqual({ value: full, caret: 5 });
    expect(insertAt(full, 0, 1, "ب").value).toHaveLength(LIMITS.answerChars);
    expect(insertAt(full.slice(1), 0, 0, "ب").value).toHaveLength(LIMITS.answerChars);
  });
});

describe("backspaceAt", () => {
  it("takes out one whole character before the caret", () => {
    expect(backspaceAt("abc", 2, 2)).toEqual({ value: "ac", caret: 1 });
    expect(backspaceAt("a\u{1F600}b", 3, 3)).toEqual({ value: "ab", caret: 1 });
    expect(backspaceAt("\u{1F600}b", 3, 3)).toEqual({ value: "\u{1F600}", caret: 2 });
    expect(backspaceAt("ب\u064E", 2, 2)).toEqual({ value: "ب", caret: 1 });
    expect(backspaceAt("abc", 0, 0)).toEqual({ value: "abc", caret: 0 });
  });

  it("takes out only the selection when there is one", () => {
    expect(backspaceAt("abcd", 1, 3)).toEqual({ value: "ad", caret: 1 });
  });
});

it("has every key once, each a single character", () => {
  const keys = [...LETTER_ROWS.flat(), ...MARKS].map((k) => k.insert);
  expect(LETTER_ROWS.map((r) => r.length)).toEqual([12, 12, 12]);
  expect(MARKS).toHaveLength(10);
  expect(new Set(keys).size).toBe(46);
  expect(keys.every((k) => k.length === 1)).toBe(true);
  expect(MARKS.every((m) => /^\p{M}$/u.test(m.insert) && m.label)).toBe(true);
});
