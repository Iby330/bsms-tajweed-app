import { describe, expect, it } from "vitest";
import type { PaperItem } from "@/lib/exam-builder/types";
import { markMcq, mcqTotal, reviewSections } from "./marking";
import type { Snapshot } from "./types";

const options = (...correct: boolean[]) => correct.map((c, i) => ({ text: `o${i}`, image: null, correct: c }));
const mcq = (select_many: boolean, ...correct: boolean[]) => ({ select_many, options: options(...correct) });

describe("markMcq", () => {
  it("one answer: right when it is a correct option", () => {
    expect(markMcq(mcq(false, true, false), { choices: [0] })).toBe("right");
    expect(markMcq(mcq(false, true, false), { choices: [1] })).toBe("wrong");
    expect(markMcq(mcq(false, true, true, false), { choices: [1] })).toBe("right");
  });

  it("select all: right only when the sets are equal", () => {
    const q = mcq(true, true, false, true);
    expect(markMcq(q, { choices: [2, 0] })).toBe("right");
    expect(markMcq(q, { choices: [0] })).toBe("wrong");
    expect(markMcq(q, { choices: [0, 1, 2] })).toBe("wrong");
  });

  it("says when there is no answer, and when the paper has no key", () => {
    expect(markMcq(mcq(false, true), undefined)).toBe("unanswered");
    expect(markMcq(mcq(false, true), { choices: [] })).toBe("unanswered");
    expect(markMcq(mcq(false, false, false), { choices: [0] })).toBe("not_marked");
    expect(markMcq({ select_many: false, options: null }, undefined)).toBe("not_marked");
  });
});

const item = (id: string, section_id: string, position: number, over: Partial<PaperItem>) =>
  ({ id, section_id, position, kind: "mcq", prompt: "", prompt_images: [], prompt_quran: null, select_many: false, marks: 1, answer_lines: 0, options: null, ...over }) as PaperItem;

describe("a whole paper", () => {
  const snapshot = {
    paper: { title: "", date_label: "", duration_label: "", notes: [], code: "", season: "" },
    sections: [
      { id: "a", title: "Section A", kind: "questions", practical: null },
      { id: "p", title: "Practical: recitation", kind: "questions", practical: null },
    ],
    items: [
      item("2", "a", 2, { options: options(false, false) }),
      item("1", "a", 1, { options: options(true, false) }),
      item("3", "a", 3, { options: options(true, false) }),
      item("4", "a", 4, { kind: "short" }),
      item("r", "p", 1, { options: options(true) }),
    ],
  } as unknown as Snapshot;
  const sections = reviewSections(snapshot);

  it("shows the questions the student had, in order, and leaves out the ones done in person", () => {
    expect(sections.map((s) => [s.title, s.offline, s.questions.map((q) => `${q.number}:${q.item.id}`)])).toEqual([
      ["Section A", false, ["1:1", "2:2", "3:3", "4:4"]], ["Practical: recitation", true, []],
    ]);
    expect(sections[0].questions[0].item.options![0].correct).toBe(true);
  });

  it("totals the multiple choice, leaving out questions with no key", () => {
    expect(mcqTotal(sections, { "1": { choices: [0] }, "2": { choices: [0] }, "4": { text: "x" } })).toEqual({ right: 1, total: 2, notMarked: 1 });
  });
});
