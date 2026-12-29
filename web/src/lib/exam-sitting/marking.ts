/**
 * The paper as the review shows it, its multiple choice marked from the frozen
 * copy, and the totals. `studentScores` is the one way a mark reaches a student.
 */
import { numberItems } from "@/lib/exam-builder/numbering";
import type { PaperItem, Practical } from "@/lib/exam-builder/types";
import { studentPaper } from "./snapshot";
import type { Answer, Answers, Marks, Snapshot } from "./types";

export type ReviewQuestion = { item: PaperItem; number: number };
/**
 * `offline`: done with the teacher in person. The student was given none of it,
 * so it has no `questions`: what there is to mark is `inPerson`, or `table` for
 * a practical that is a marking table.
 */
export type ReviewSection = {
  id: string;
  title: string;
  offline: boolean;
  questions: ReviewQuestion[];
  inPerson: ReviewQuestion[];
  table: Practical | null;
};

/** `questions` is exactly what the student was given, numbered as they saw them, with the answers put back. */
export function reviewSections(snapshot: Snapshot): ReviewSection[] {
  const paper = studentPaper(snapshot);
  const byId = new Map(snapshot.items.map((i) => [i.id, i]));
  const kept = new Map(snapshot.sections.map((s) => [s.id, s]));
  const numbers = numberItems(snapshot.sections, snapshot.items);
  return paper.sections.map((s) => ({
    id: s.id,
    title: s.title,
    offline: s.kind === "offline",
    questions: paper.items
      .filter((i) => i.sectionId === s.id)
      .map((i) => ({ item: byId.get(i.id)!, number: i.number })),
    inPerson: s.kind === "offline" && kept.get(s.id)!.kind === "questions"
      ? snapshot.items
          .filter((i) => i.section_id === s.id)
          .map((item) => ({ item, number: numbers[item.id] }))
          .sort((a, b) => a.number - b.number)
      : [],
    table: kept.get(s.id)!.kind === "practical" ? kept.get(s.id)!.practical : null,
  }));
}

/** `not_marked`: the paper has no option marked correct, so nobody can be right or wrong. */
export type McqMark = "right" | "wrong" | "unanswered" | "not_marked";

export function chosen(answer: Answer | undefined): number[] {
  return answer && "choices" in answer ? answer.choices : [];
}

/**
 * "Select all" is right only when exactly the correct options are picked.
 * Otherwise one option is picked, and it is right if it is a correct one.
 */
export function markMcq(item: Pick<PaperItem, "options" | "select_many">, answer: Answer | undefined): McqMark {
  const correct = new Set((item.options ?? []).flatMap((o, i) => (o.correct ? [i] : [])));
  if (correct.size === 0) return "not_marked";
  const picks = new Set(chosen(answer));
  if (picks.size === 0) return "unanswered";
  const allCorrect = [...picks].every((p) => correct.has(p));
  return allCorrect && picks.size === (item.select_many ? correct.size : 1) ? "right" : "wrong";
}

/** `total` leaves out the `notMarked` ones; an unanswered question is in it. */
export function mcqTotal(sections: ReviewSection[], answers: Answers): { right: number; total: number; notMarked: number } {
  const marks = sections
    .flatMap((s) => s.questions)
    .filter((q) => q.item.kind === "mcq")
    .map((q) => markMcq(q.item, answers[q.item.id]));
  const notMarked = marks.filter((m) => m === "not_marked").length;
  return { right: marks.filter((m) => m === "right").length, total: marks.length - notMarked, notMarked };
}

// ── marks and totals ───────────────────────────────────────────────────────

/**
 * One thing that carries marks. `auto` is marked from the student's answer
 * (null when the paper has no correct option, so it cannot be). `hand` waits
 * for the teacher.
 */
export type MarkSlot = { id: string; max: number } & ({ by: "hand" } | { by: "auto"; awarded: number | null });
export type MarkSection = { id: string; title: string; slots: MarkSlot[] };

/**
 * Everything on the paper that carries marks, by section. Only multiple choice
 * the student answered on the screen marks itself: anything done in person is
 * marked by hand, whatever its kind. A question worth nothing is left out, or
 * it would hold up the total for a mark that cannot change it.
 */
export function markSections(snapshot: Snapshot, answers: Answers): MarkSection[] {
  return reviewSections(snapshot)
    .map((s) => ({
      id: s.id,
      title: s.title,
      slots: [
        ...s.questions.map(({ item }): MarkSlot => {
          if (item.kind !== "mcq") return { id: item.id, max: item.marks, by: "hand" };
          const mark = markMcq(item, answers[item.id]);
          const awarded = mark === "not_marked" ? null : mark === "right" ? item.marks : 0;
          return { id: item.id, max: item.marks, by: "auto", awarded };
        }),
        ...s.inPerson.map(({ item }): MarkSlot => ({ id: item.id, max: item.marks, by: "hand" })),
        ...(s.table ? [{ id: s.id, max: s.table.marks, by: "hand" } as const] : []),
      ].filter((slot) => slot.max > 0),
    }))
    .filter((s) => s.slots.length > 0);
}

/** 0 to `max`, whole or half. */
export function isMark(marks: unknown, max: number): marks is number {
  return typeof marks === "number" && marks >= 0 && marks <= max && Number.isInteger(marks * 2);
}

export type Tally = { awarded: number; available: number; unmarked: number };
export type Score = Tally & { sections: (Tally & { id: string; title: string })[] };

/** A mark that no longer fits its question (the paper was copied again) counts as not marked. */
function awardedFor(slot: MarkSlot, marks: Marks): number | null {
  if (slot.by === "auto") return slot.awarded;
  return isMark(marks[slot.id], slot.max) ? marks[slot.id] : null;
}

export function scoreOf(sections: MarkSection[], marks: Marks): Score {
  const scored = sections.map(({ id, title, slots }) => {
    const got = slots.map((slot) => awardedFor(slot, marks));
    return {
      id,
      title,
      awarded: got.reduce<number>((sum, n) => sum + (n ?? 0), 0),
      available: slots.reduce((sum, slot) => sum + slot.max, 0),
      unmarked: got.filter((n) => n === null).length,
    };
  });
  const sum = (key: keyof Tally) => scored.reduce((n, s) => n + s[key], 0);
  return { awarded: sum("awarded"), available: sum("available"), unmarked: sum("unmarked"), sections: scored };
}

/** What the student is shown: null is "Not marked yet". */
export type StudentScores = {
  sections: { title: string; awarded: number | null; available: number }[];
  /** Null while any section is not marked. */
  total: { awarded: number; available: number } | null;
};

/**
 * The student's scores, or null unless the exam is closed AND the teacher has
 * released them. Sections only: no question's mark, no answer, and no count of
 * what is left to mark. Called on the server, by the student's page alone.
 */
export function studentScores(
  snapshot: Snapshot,
  answers: Answers,
  marks: Marks,
  { closed, releasedAt }: { closed: boolean; releasedAt: string | null },
): StudentScores | null {
  if (!closed || !releasedAt) return null;
  const { sections, awarded, available, unmarked } = scoreOf(markSections(snapshot, answers), marks);
  return {
    sections: sections.map((s) => ({ title: s.title, awarded: s.unmarked > 0 ? null : s.awarded, available: s.available })),
    total: unmarked > 0 ? null : { awarded, available },
  };
}
