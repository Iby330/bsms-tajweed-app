import "server-only";
import type { Json } from "@/lib/database.types";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { clientTime, decideSync } from "./public-rules";
import type { ItemShape } from "./events";
import { parseMarks } from "./rows";
import { studentPaper } from "./snapshot";
import { candidateState, sittingState } from "./state";
import { isToken } from "./token";
import type { Answers, CandidateRow, Marks, SittingRow, Snapshot, SyncResponse } from "./types";

/**
 * The student's side of an online sitting. There is no session: the token in
 * the link is the credential, so everything here runs as the service role and
 * starts by looking the token up. Rows from here hold the answers and the
 * token, and must not be handed to a client component.
 */

/** Without the marks or their release, so nothing that starts from the token can pass them on. See `markingOf`. */
export type Found = { sitting: Omit<SittingRow, "released_at">; candidate: Omit<CandidateRow, "marks"> };

// Named one by one, never "*": a column added later stays out until someone adds it here.
const SITTING = "id, paper_id, created_by, title, snapshot, opens_at, closed_at, created_at, updated_at";
const CANDIDATE =
  "id, sitting_id, name, token, started_at, submitted_at, last_seen_at, answers, active_page, user_agent, created_at";

/** Whose link this is. Null for nobody's; throws when the database cannot say. */
export async function candidateByToken(token: string): Promise<Found | null> {
  if (!isToken(token)) return null;
  const db = supabaseAdmin();
  const { data: candidate, error } = await db
    .from("exam_sitting_candidates").select(CANDIDATE).eq("token", token).maybeSingle();
  if (error) throw error;
  if (!candidate) return null;
  const { data: sitting, error: sittingError } = await db
    .from("exam_sittings").select(SITTING).eq("id", candidate.sitting_id).maybeSingle();
  if (sittingError) throw sittingError;
  if (!sitting) return null;
  return {
    sitting: { ...sitting, snapshot: sitting.snapshot as unknown as Snapshot },
    candidate: { ...candidate, answers: (candidate.answers ?? {}) as unknown as Answers },
  };
}

/**
 * A candidate's marks and when they were released. Only for the student's page,
 * once the exam is closed, and only to hand to `studentScores()`. Until they are
 * released the marks are not even read.
 */
export async function markingOf(sittingId: string, candidateId: string): Promise<{ marks: Marks; releasedAt: string | null }> {
  const db = supabaseAdmin();
  const { data: sitting, error } = await db.from("exam_sittings").select("released_at").eq("id", sittingId).maybeSingle();
  if (error) throw error;
  if (!sitting?.released_at) return { marks: {}, releasedAt: null };
  const { data: candidate, error: marksError } = await db
    .from("exam_sitting_candidates").select("marks").eq("id", candidateId).maybeSingle();
  if (marksError) throw marksError;
  return { marks: parseMarks(candidate?.marks ?? null), releasedAt: sitting.released_at };
}

/** The highest event seq held for a candidate, 0 for none. */
export async function lastSeqOf(candidateId: string): Promise<number> {
  const { data, error } = await supabaseAdmin()
    .from("exam_sitting_events").select("seq").eq("candidate_id", candidateId)
    .order("seq", { ascending: false }).limit(1);
  if (error) throw error;
  return data?.[0]?.seq ?? 0;
}

function itemShapes(snapshot: Snapshot): Map<string, ItemShape> {
  return new Map(studentPaper(snapshot).items.map((i) => [
    i.id, { kind: i.kind, optionCount: i.options.length, selectMany: i.selectMany },
  ]));
}

/**
 * One call from the student's page. Null when the token is nobody's. The
 * rules are `decideSync`; this carries them out, in an order that means a
 * failure part way leaves nothing lost: the answers first, then the record,
 * and the hand-in only once both are in. Every step can safely be repeated,
 * which is what the browser does when it gets anything but `ok: true`.
 */
export async function syncCandidate(
  token: string,
  body: unknown,
  meta: { userAgent: string | null },
): Promise<SyncResponse | null> {
  const found = await candidateByToken(token);
  if (!found) return null;
  const { sitting, candidate } = found;
  const db = supabaseAdmin();
  const now = new Date();
  const state = sittingState(sitting, now);
  const todo = decideSync(state, candidateState(candidate), candidate.active_page, body, itemShapes(sitting.snapshot));

  const failed = (step: string, error: { message: string }): SyncResponse => {
    console.error("exam sitting sync", step, candidate.id, error.message);
    return { ok: false, error: "That could not be saved." };
  };

  if (todo.start) {
    // Only the first Start counts, so a second tab cannot move the time.
    const { error } = await db.from("exam_sitting_candidates")
      .update({ started_at: now.toISOString() }).eq("id", candidate.id).is("started_at", null);
    if (error) return failed("start", error);
  }

  const seen = {
    last_seen_at: now.toISOString(),
    ...(todo.claim !== null ? { active_page: todo.claim } : null),
    ...(!candidate.user_agent && meta.userAgent ? { user_agent: meta.userAgent.slice(0, 500) } : null),
  };
  const { error: seenError } = await db.from("exam_sitting_candidates").update(seen).eq("id", candidate.id);
  if (seenError) return failed("seen", seenError);

  if (todo.answers) {
    // Merged by the database in one statement, never written back from the
    // copy read above, which a call that overlaps this one may have changed.
    const { error } = await db.rpc("exam_sitting_save", {
      p_candidate: candidate.id, p_answers: todo.answers as unknown as Json,
    });
    if (error) return failed("answers", error);
  }

  if (todo.events.length > 0) {
    const { error } = await db.from("exam_sitting_events").upsert(
      todo.events.map((e) => ({
        candidate_id: candidate.id,
        seq: e.seq,
        item_id: e.item,
        type: e.type,
        data: e.data as Json,
        client_at: clientTime(e.t, now),
      })),
      { onConflict: "candidate_id,seq", ignoreDuplicates: true },
    );
    if (error) return failed("events", error);
  }

  if (todo.handIn) {
    const { error } = await db.from("exam_sitting_candidates")
      .update({ submitted_at: now.toISOString() }).eq("id", candidate.id).is("submitted_at", null);
    if (error) return failed("hand in", error);
  }

  return {
    ok: true,
    state,
    candidate: todo.candidate,
    lastSeq: await lastSeqOf(candidate.id),
    now: now.getTime(),
    opensAt: sitting.opens_at,
    ...(todo.superseded ? { superseded: true as const } : null),
  };
}

const BUCKET = "exam-questions";
/** Longer than any exam, so a picture does not go dead part way through. */
const TTL_SECONDS = 6 * 60 * 60;

/**
 * Signed URLs for the paper's pictures, path to URL. `signExamImages` signs as
 * the signed-in teacher; here there is nobody signed in, so the service role
 * does it. Pass only paths from the candidate's own `studentPaper()`. A path
 * that cannot be signed is left out and its place says "Picture missing".
 */
export async function signSittingImages(paths: string[]): Promise<Record<string, string>> {
  const unique = [...new Set(paths.filter(Boolean))];
  if (unique.length === 0) return {};
  const { data, error } = await supabaseAdmin().storage.from(BUCKET).createSignedUrls(unique, TTL_SECONDS);
  if (error || !data) {
    console.error("exam sitting pictures", error?.message);
    return {};
  }
  const out: Record<string, string> = {};
  for (const row of data) {
    if (row.path && row.signedUrl && !row.error) out[row.path] = row.signedUrl;
  }
  return out;
}
