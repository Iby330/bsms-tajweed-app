/** The paper as the review shows it, and its multiple choice marked from the frozen copy. */
import type { PaperItem } from "@/lib/exam-builder/types";
import { studentPaper } from "./snapshot";
import type { Answer, Answers, Snapshot } from "./types";

export type ReviewQuestion = { item: PaperItem; number: number };
/** `offline`: done with the teacher in person, so it has no questions here. */
export type ReviewSection = { id: string; title: string; offline: boolean; questions: ReviewQuestion[] };

/** Exactly the questions the student was given, numbered as they saw them, with the answers put back. */
export function reviewSections(snapshot: Snapshot): ReviewSection[] {
  const paper = studentPaper(snapshot);
  const byId = new Map(snapshot.items.map((i) => [i.id, i]));
  return paper.sections.map((s) => ({
    id: s.id,
    title: s.title,
    offline: s.kind === "offline",
    questions: paper.items
      .filter((i) => i.sectionId === s.id)
      .map((i) => ({ item: byId.get(i.id)!, number: i.number })),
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
