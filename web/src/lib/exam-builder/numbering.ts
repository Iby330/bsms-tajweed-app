import { surahByNumber } from "@/lib/quran/surahs";
import type { PaperItem, Section } from "./types";

/**
 * Numbering and totals for a paper. Typed on the few fields each needs so the
 * workspace's optimistic client state can use them as well as loaded rows.
 */
type SectionLike = Pick<Section, "id" | "kind" | "practical">;
type ItemLike = Pick<PaperItem, "id" | "section_id" | "position" | "marks">;

/**
 * Question numbers, item id → number. As on last year's papers the count
 * restarts at 1 in each section, in `position` order. An item whose section is
 * not on the paper gets no number.
 */
export function numberItems(
  sections: Pick<Section, "id">[],
  items: Pick<PaperItem, "id" | "section_id" | "position">[],
): Record<string, number> {
  const out: Record<string, number> = {};
  for (const section of sections) {
    items
      .filter((i) => i.section_id === section.id)
      .sort((a, b) => a.position - b.position)
      .forEach((item, n) => { out[item.id] = n + 1; });
  }
  return out;
}

/** A question section adds up its items' marks; a practical section is its table's marks. */
export function sectionTotal(section: SectionLike, items: Pick<ItemLike, "section_id" | "marks">[]): number {
  if (section.kind === "practical") return section.practical?.marks ?? 0;
  return round1(items.filter((i) => i.section_id === section.id).reduce((sum, i) => sum + i.marks, 0));
}

/** "Max Marks": every section's total. Items in a section not on the paper do not count. */
export function paperTotal(sections: SectionLike[], items: Pick<ItemLike, "section_id" | "marks">[]): number {
  return round1(sections.reduce((sum, s) => sum + sectionTotal(s, items), 0));
}

/**
 * A question section that is the paper's practical: a recitation test, such
 * as Surah al-Fatiha marked ayah by ayah, kept as items so each ayah can show
 * its words and its mark. Its title says "Practical" (as the hifdh table's
 * does). Its items are marks, not questions, so counts leave them out.
 */
export function isRecitationSection(section: Pick<Section, "kind" | "title">): boolean {
  return section.kind === "questions" && /\bpractical\b/i.test(section.title);
}

/**
 * How many questions the paper has: the items in its question sections. A
 * recitation practical's ayat are left out, as the hifdh table is, so papers
 * with either practical compare like for like.
 */
export function questionCount(
  sections: Pick<Section, "id" | "kind" | "title">[],
  items: Pick<PaperItem, "section_id">[],
): number {
  const counted = new Set(sections.filter((s) => s.kind === "questions" && !isRecitationSection(s)).map((s) => s.id));
  return items.filter((i) => counted.has(i.section_id)).length;
}

/**
 * What a recitation practical tests, for the outline: "Surah Al-Fatihah" when
 * every ayah in it is from one surah, otherwise "Recitation".
 */
export function recitationName(
  section: Pick<Section, "id">,
  items: Pick<PaperItem, "section_id" | "prompt_quran">[],
): string {
  const surahs = new Set(items.filter((i) => i.section_id === section.id && i.prompt_quran).map((i) => i.prompt_quran!.surah));
  const only = surahs.size === 1 ? surahByNumber([...surahs][0]) : undefined;
  return only ? `Surah ${only.name}` : "Recitation";
}

/** 3 → "3", 2.5 → "2.5". Marks are whole or half, never finer. */
export function formatMarks(n: number): string {
  return String(round1(n));
}

/** "(1 mark)", "(2 marks)", "(1.5 marks)": as printed at the right of each question. */
export function marksLabel(n: number): string {
  return `(${formatMarks(n)} ${round1(n) === 1 ? "mark" : "marks"})`;
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}
