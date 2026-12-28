import { describe, expect, it } from "vitest";
import { countdownWords, isAnswered, openingWords, screenFor, sectionHeading, unansweredWords } from "./sit-text";

it("gives the opening time on the UK clock, winter and summer", () => {
  expect(openingWords("2026-12-29T18:00:00Z")).toBe("Tuesday 29 December at 6:00 pm, UK time");
  expect(openingWords("2026-07-01T11:05:00Z")).toBe("Wednesday 1 July at 12:05 pm, UK time");
  expect(openingWords("2026-12-29T00:30:00Z")).toBe("Tuesday 29 December at 12:30 am, UK time");
});

it("counts down in words", () => {
  expect(countdownWords(90_061_000)).toBe("1 day 1 hour 1 minute");
  expect(countdownWords(86_399_000)).toBe("23 hours 59 minutes 59 seconds");
  expect(countdownWords(60_000)).toBe("1 minute 0 seconds");
  expect(countdownWords(900)).toBe("1 second");
  expect(countdownWords(-5)).toBe("0 seconds");
});

describe("screenFor", () => {
  it.each([
    ["closed", "handed_in", "closed"], ["closed", "waiting", "closed"], ["open", "handed_in", "handed-in"],
    ["locked", "handed_in", "handed-in"], ["locked", "sitting", "locked"], ["open", "waiting", "start"], ["open", "sitting", "exam"],
  ] as const)("%s and %s shows %s", (s, c, screen) => expect(screenFor(s, c)).toBe(screen));
});

it("knows an answer from a blank", () => {
  expect([undefined, { text: " \n" }, { choices: [] }].map(isAnswered)).toEqual([false, false, false]);
  expect([{ text: "a" }, { choices: [0] }].map(isAnswered)).toEqual([true, true]);
});

it("does not print a section's marks twice", () => {
  expect(sectionHeading({ title: "Section A", marksTotal: 2.5 })).toBe("Section A (2.5 marks)");
  expect(sectionHeading({ title: "Section C - 9 marks", marksTotal: 9 })).toBe("Section C - 9 marks");
});

it("says how many are unanswered", () => {
  expect([0, 1, 4].map(unansweredWords)).toEqual([
    "Every question has an answer.", "1 question has no answer yet.", "4 questions have no answer yet.",
  ]);
});
