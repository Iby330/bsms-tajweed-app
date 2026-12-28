/**
 * The frozen copy of a paper, and the one gate between it and the student's
 * browser. Nothing else may pass snapshot data to the student page.
 */
import { isRecitationSection, numberItems, sectionTotal } from "@/lib/exam-builder/numbering";
import { parseQuranRef } from "@/lib/exam-builder/parse";
import type { LoadedPaper } from "@/lib/exam-builder/queries";
import type { PaperItem, QuranRef } from "@/lib/exam-builder/types";
import type { Snapshot, StudentItem, StudentPaper, StudentSection } from "./types";

/**
 * What a sitting keeps of a paper, answers included: a deep copy, sections by
 * position and items by section then position. Signed picture URLs are left
 * out (they expire), as is an item whose section is not on the paper.
 */
export function buildSnapshot(loaded: LoadedPaper): Snapshot {
  const { title, date_label, duration_label, notes, code, season } = loaded.paper;
  const sections = [...loaded.sections].sort((a, b) => a.position - b.position);
  const items = sections.flatMap((s) =>
    loaded.items.filter((i) => i.section_id === s.id).sort((a, b) => a.position - b.position).map(withoutUrls),
  );
  return structuredClone({ paper: { title, date_label, duration_label, notes, code, season }, sections, items });
}

function withoutUrls(item: PaperItem & { imageUrls?: unknown }): PaperItem {
  const copy = { ...item };
  delete copy.imageUrls;
  return copy;
}

/**
 * The paper as the student may see it. Every object is built field by field,
 * never spread, so a field added to the snapshot later stays on the server
 * until someone adds it here. Practical and recitation sections keep their
 * title only.
 */
export function studentPaper(snapshot: Snapshot): StudentPaper {
  const numbers = numberItems(snapshot.sections, snapshot.items);
  const sections = snapshot.sections.map((s): StudentSection => ({
    id: s.id,
    title: s.title,
    kind: s.kind !== "questions" || isRecitationSection(s) ? "offline" : "questions",
    marksTotal: sectionTotal(s, snapshot.items),
  }));
  const items = sections
    .filter((s) => s.kind === "questions")
    .flatMap((s) =>
      snapshot.items
        .filter((i) => i.section_id === s.id)
        .map((i) => studentItem(i, numbers[i.id]))
        .sort((a, b) => a.number - b.number),
    );
  return {
    title: snapshot.paper.title,
    dateLabel: snapshot.paper.date_label,
    durationLabel: snapshot.paper.duration_label,
    notes: [...snapshot.paper.notes],
    sections,
    items,
  };
}

function studentItem(item: PaperItem, number: number): StudentItem {
  // A question turned into a written one can still carry its old options.
  const mcq = item.kind === "mcq";
  return {
    id: item.id,
    sectionId: item.section_id,
    number,
    kind: item.kind,
    prompt: item.prompt,
    promptImages: [...item.prompt_images],
    promptQuran: parseQuranRef(item.prompt_quran),
    options: mcq
      ? (item.options ?? []).map((o) => ({ text: o.text, image: o.image, quran: parseQuranRef(o.quran) }))
      : [],
    selectMany: mcq && item.select_many,
    marks: item.marks,
    answerLines: item.answer_lines,
  };
}

/** Every picture the student's paper shows, each path once. */
export function imagePaths(paper: StudentPaper): string[] {
  const all = paper.items.flatMap((i) => [...i.promptImages, ...i.options.map((o) => o.image)]);
  return [...new Set(all.filter((p): p is string => !!p))];
}

/** Every ayah range the student's paper typesets, in the order shown. */
export function quranRefs(paper: StudentPaper): QuranRef[] {
  return paper.items
    .flatMap((i) => [i.promptQuran, ...i.options.map((o) => o.quran)])
    .filter((r): r is QuranRef => r !== null);
}
