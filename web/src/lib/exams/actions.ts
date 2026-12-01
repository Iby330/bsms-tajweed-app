"use server";

import { revalidatePath, updateTag } from "next/cache";
import { supabaseServer, currentProfile } from "@/lib/supabase/server";

/**
 * The exam is 80% of the grade — without this the progress views show nothing.
 *
 * A failed write is returned, not thrown: the input saves on blur inside a
 * transition, where a throw would replace the whole roster with an error page.
 */
export async function setExamScore(
  studentId: string,
  termId: number,
  score: number | null,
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
    const max = Number(term?.exam_max ?? 100);
    const clamped = Math.max(0, Math.min(max, score));
    const { error } = await db.from("exam_scores").upsert({
      student_id: studentId, term_id: termId, score: clamped, entered_by: profile.id,
    });
    if (error) return { error: "Could not save the exam score. Try again." };
  }
  revalidatePath("/teacher/roster");
  return { error: null };
}

/**
 * What a term's exam is marked out of (`terms.exam_max`).
 *
 * It was a seeded constant (89 / 93 / 98) with no way to change it short of
 * SQL, and a paper's total is not known until the paper is written. One
 * number for the whole programme: every student's exam percentage for that
 * term is their mark over this, so changing it re-grades the term for
 * everybody at once. Marks already entered are left as they are.
 *
 * Refused when a mark already entered is higher than the new total: that
 * student would stand above 100%, and the fix is to correct the mark first,
 * not to clamp it silently.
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
    .from("exam_scores").select("score").eq("term_id", termId)
    .order("score", { ascending: false }).limit(1).maybeSingle();
  if (readError) return { error: "Could not check the marks already entered. Try again." };
  if (top && Number(top.score) > max) {
    return { error: `A student already has ${Number(top.score)} for this term. Correct that mark first.` };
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
