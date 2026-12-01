import { describe, expect, it } from "vitest";
import { parseExamEntry } from "./exam-input";

describe("parseExamEntry", () => {
  it("reads a mark and its total", () => {
    expect(parseExamEntry("88/89")).toEqual({ score: 88, outOf: 89 });
    expect(parseExamEntry(" 70.5 / 93 ")).toEqual({ score: 70.5, outOf: 93 });
  });
  it("reads a mark alone, leaving the total to the caller", () => {
    expect(parseExamEntry("88")).toEqual({ score: 88, outOf: null });
  });
  it("refuses anything else", () => {
    for (const bad of ["/89", "88/", "88/89/2", "abc", "-5/89", "88%"]) {
      expect(parseExamEntry(bad)).toBeNull();
    }
  });
});
