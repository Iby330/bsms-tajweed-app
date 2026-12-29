import { describe, expect, it } from "vitest";
import type { PaperItem } from "@/lib/exam-builder/types";
import { isMark, markMcq, markSections, mcqTotal, reviewSections, scoreOf, studentScores } from "./marking";
import type { Marks, Snapshot } from "./types";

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

describe("marks and totals", () => {
  const snapshot = {
    paper: { title: "", date_label: "", duration_label: "", notes: [], code: "", season: "" },
    sections: [
      { id: "a", title: "Section A", kind: "questions", practical: null },
      { id: "r", title: "Practical: recitation", kind: "questions", practical: null },
      { id: "t", title: "Hifdh", kind: "practical", practical: { rows: 3, marks: 9, columns: ["Fluency"] } },
      { id: "e", title: "Empty", kind: "questions", practical: null },
    ],
    items: [
      item("m", "a", 1, { options: options(true, false), marks: 2 }),
      item("w", "a", 2, { kind: "short", marks: 3 }),
      item("zero", "a", 3, { kind: "short", marks: 0 }),
      item("r2", "r", 2, { kind: "short", marks: 1.5 }),
      item("r1", "r", 1, { options: options(true), marks: 1 }),
    ],
  } as unknown as Snapshot;
  const right = { m: { choices: [0] } };
  const all: Marks = { w: 2.5, r1: 1, r2: 0, t: 7.5 };
  const score = (answers: Parameters<typeof markSections>[1], marks: Marks, s = snapshot) => scoreOf(markSections(s, answers), marks);

  it("lists what is done in person, in order, for the teacher", () => {
    const [, recitation, table] = reviewSections(snapshot);
    expect(recitation.inPerson.map((q) => `${q.number}:${q.item.id}`)).toEqual(["1:r1", "2:r2"]);
    expect(table).toMatchObject({ offline: true, inPerson: [], table: { marks: 9 } });
  });

  it("adds up each section and the whole", () => {
    expect(score(right, all)).toEqual({
      awarded: 13, available: 16.5, unmarked: 0,
      sections: [
        { id: "a", title: "Section A", awarded: 4.5, available: 5, unmarked: 0 },
        { id: "r", title: "Practical: recitation", awarded: 1, available: 2.5, unmarked: 0 },
        { id: "t", title: "Hifdh", awarded: 7.5, available: 9, unmarked: 0 },
      ],
    });
  });

  it("counts what is left, with 0 a mark and multiple choice done", () => {
    expect(score({}, {})).toMatchObject({ awarded: 0, unmarked: 4 });
    expect(score({ m: { choices: [1] } }, { w: 0 })).toMatchObject({ awarded: 0, unmarked: 3 });
  });

  it("never takes a hand mark for multiple choice, and leaves one with no key unmarked", () => {
    expect(score({}, { ...all, m: 2 }).awarded).toBe(11);
    const noKey = { ...snapshot, items: [item("m", "a", 1, { options: options(false) })] } as Snapshot;
    expect(score(right, { ...all, m: 1 }, noKey).sections[0]).toMatchObject({ awarded: 0, unmarked: 1 });
  });

  it("does not count a mark that no longer fits", () => {
    expect(score(right, { ...all, w: 4, r2: 0.3 }).unmarked).toBe(2);
    expect([0, 0.5, 3].every((n) => isMark(n, 3))).toBe(true);
    expect([-0.5, 3.5, 0.25, NaN, "1", null, undefined].some((n) => isMark(n, 3))).toBe(false);
  });

  describe("studentScores", () => {
    const at = "2026-12-30T10:00:00Z";
    it("is nothing unless the exam is closed and the scores are released", () => {
      for (const when of [{ closed: false, releasedAt: null }, { closed: true, releasedAt: null }, { closed: false, releasedAt: at }]) {
        expect(studentScores(snapshot, right, all, when)).toBeNull();
      }
    });

    it("gives sections and the total, and nothing about any question", () => {
      const out = studentScores(snapshot, right, all, { closed: true, releasedAt: at });
      expect(out).toEqual({
        sections: [
          { title: "Section A", awarded: 4.5, available: 5 },
          { title: "Practical: recitation", awarded: 1, available: 2.5 },
          { title: "Hifdh", awarded: 7.5, available: 9 },
        ],
        total: { awarded: 13, available: 16.5 },
      });
    });

    it("gives no part mark for a section that is not finished, and no total", () => {
      const out = studentScores(snapshot, right, { w: 2.5, r1: 1, t: 7.5 }, { closed: true, releasedAt: at })!;
      expect(out.sections.map((s) => s.awarded)).toEqual([4.5, null, 7.5]);
      expect(out.total).toBeNull();
    });
  });
});
