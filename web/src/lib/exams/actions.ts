"use server";

import { revalidatePath, updateTag } from "next/cache";
import { supabaseServer, currentProfile } from "@/lib/supabase/server";

/**
 * The exam is 80% of the grade — without this the progress views show nothing.
 *
 * A student's exam has its own total (`exam_scores.out_of`, 0159): papers
 * differ between students, so a mark is only a mark beside what it is out of.
 * `outOf` null means "the term's usual total" (`terms.exam_max`), and that is
 * what is stored when the two are the same, so a student with no total of
 * their own follows the term's if it is later changed. The grade views read
 * `coalesce(out_of, exam_max)`.
 *
 * The total lives on the mark's row, so there is nothing to save it on until
 * a mark is entered: clearing the mark clears the student's own total too.
 *
 * A failed write is returned, not thrown: the input saves on blur inside a
 * transition, where a throw would replace the whole roster with an error page.
 */
export async function setExamScore(
  studentId: string,
  termId: number,
  score: number | null,
  outOf: number | null = null,
): Promise<{ error: string | null }> {
  const profile = await currentProfile();
  if (!profile || profile.role !== "teacher") throw new Error("Teachers only.");
  const db = await supabaseServer();

  if (score === null || Number.isNaN(score)) {
    const { error } = await db
      .from("exam_scores").delete().eq("student_id", studentId).eq("term_id", termId);
    if (error) return { error: "Could not clear the exam score. Try again." };
  } else {
    const { data: term } = await db.from("terms").select("exam_max").eq("id", termId).single();
    if (!term) return { error: "Could not read the term. Try again." };
    const termMax = Number(term.exam_max);
    if (outOf !== null && (!Number.isFinite(outOf) || outOf <= 0 || outOf > 1000)) {
      return { error: "The total is a number from 1 to 1000." };
    }
    const max = outOf ?? termMax;
    if (score < 0) return { error: "A mark cannot be below zero." };
    // Refused, not clamped: a mark above the total is a typing slip in one
    // box or the other, and only the teacher knows which.
    if (score > max) return { error: `${score} is more than the total, ${max}.` };
    const { error } = await db.from("exam_scores").upsert({
      student_id: studentId, term_id: termId, score, entered_by: profile.id,
      out_of: outOf === termMax ? null : outOf,
    });
    if (error) return { error: "Could not save the exam score. Try again." };
  }
  revalidatePath("/teacher/roster", "layout");
  return { error: null };
}

/**
 * What a term's exam is marked out of (`terms.exam_max`).
 *
 * It was a seeded constant (89 / 93 / 98) with no way to change it short of
 * SQL, and a paper's total is not known until the paper is written. It is
 * the term's USUAL total: a student whose paper is out of something else has
 * their own on their mark (see setExamScore) and is not touched by this.
 * Everyone else's exam percentage for the term is their mark over this, so
 * changing it re-grades them at once. Marks already entered are left alone.
 *
 * Refused when a mark that relies on it is higher than the new total: that
 * student would stand above 100%, and the fix is to correct the mark or give
 * the student their own total first, not to clamp it silently.
 */
export async function setExamMax(
  termId: number,
  max: number,
): Promise<{ error: string | null }> {
  const profile = await currentProfile();
  if (!profile || profile.role !== "teacher") throw new Error("Teachers only.");
  if (!Number.isInteger(max) || max < 1 || max > 1000) {
    return { error: "The total is a whole number from 1 to 1000." };
  }
  const db = await supabaseServer();

  const { data: top, error: readError } = await db
    .from("exam_scores").select("score").eq("term_id", termId).is("out_of", null)
    .order("score", { ascending: false }).limit(1).maybeSingle();
  if (readError) return { error: "Could not check the marks already entered. Try again." };
  if (top && Number(top.score) > max) {
    return { error: `A student already has ${Number(top.score)} for this term. Correct that mark, or give them their own total, first.` };
  }

  // `.select()` so an update that matched no row (RLS, a wrong term) is a
  // failure here and not a silent success.
  const { data: updated, error } = await db
    .from("terms").update({ exam_max: max }).eq("id", termId).select("id");
  if (error || !updated?.length) return { error: "Could not save the total. Try again." };

  // Terms are served from the shared reference cache; dropped at once, so
  // the page that follows this save already shows the new total.
  updateTag("reference");
  revalidatePath("/", "layout");
  return { error: null };
}
