"use server";

/**
 * The teacher's writes to online sittings. Same conventions as
 * lib/exam-builder/actions.ts: check the input, check the caller is a
 * teacher, then write as them, with row level security (0171) deciding again
 * that the sitting is theirs. Expected failures come back as
 * `{ ok: false, error }`, never as a throw.
 *
 * Nothing here revalidates: the control room keeps its own state and polls
 * `pulseSitting`, and every page that lists sittings is dynamic.
 *
 * "Now" is always this server's clock, the one that decides whether a student
 * gets in.
 */
import { supabaseServer } from "@/lib/supabase/server";
import { requireTeacher } from "@/lib/teacher/guards";
import type { Database, Json } from "@/lib/database.types";
import { questionCount } from "@/lib/exam-builder/numbering";
import { loadPaper } from "@/lib/exam-builder/queries";
import type { Result } from "@/lib/exam-builder/types";
import { isUuid } from "@/lib/exam-builder/validate";
import { cleanCandidateName, cleanOpensAt } from "./clean";
import type { LiveSitting } from "./live";
import { loadLive } from "./queries";
import { buildSnapshot } from "./snapshot";
import { newToken } from "./token";
import type { Snapshot } from "./types";

type Db = Awaited<ReturnType<typeof supabaseServer>>;
type Fail = { ok: false; error: string };
type SittingPatch = Database["public"]["Tables"]["exam_sittings"]["Update"];

const NO_PAPER = "That paper isn't there any more, or it's private to another teacher.";
const NO_SITTING = "That online exam isn't there any more, or it isn't yours.";
const NO_CANDIDATE = "That student isn't on this exam any more.";
const STARTED = "A student has already started, so this can't change now.";

const fail = (error: string): Fail => ({ ok: false, error });

function dbFail(error: { message: string; code?: string }): Fail {
  if (error.code === "42501" || /row-level security/i.test(error.message)) return fail(NO_SITTING);
  return fail(error.message);
}

/** The signed-in teacher (the profile they are acting as) and their client, or a refusal. */
async function teacher(): Promise<{ ok: true; id: string; db: Db } | Fail> {
  try {
    const me = await requireTeacher();
    return { ok: true, id: me.id, db: await supabaseServer() };
  } catch (e) {
    return fail(e instanceof Error ? e.message : "Teachers only.");
  }
}

/** A frozen copy of the paper as it stands, or why there cannot be one. */
async function copyPaper(paperId: string): Promise<{ ok: true; snapshot: Snapshot; title: string } | Fail> {
  let loaded: Awaited<ReturnType<typeof loadPaper>>;
  try {
    loaded = await loadPaper(paperId);
  } catch (e) {
    return fail(e instanceof Error ? e.message : "Couldn't load the paper.");
  }
  if (!loaded) return fail(NO_PAPER);
  if (questionCount(loaded.sections, loaded.items) === 0) {
    return fail("This paper has no questions a student can answer online yet.");
  }
  const title = loaded.paper.name.trim() || loaded.paper.title.trim() || "Exam paper";
  return { ok: true, snapshot: buildSnapshot(loaded), title };
}

/** The sitting exists and nobody has started it. */
async function nobodyStarted(db: Db, sittingId: string): Promise<{ ok: true } | Fail> {
  const { data, error } = await db
    .from("exam_sitting_candidates").select("id").eq("sitting_id", sittingId).not("started_at", "is", null).limit(1);
  if (error) return dbFail(error);
  return data?.length ? fail(STARTED) : { ok: true };
}

async function writeSitting(db: Db, id: string, patch: SittingPatch): Promise<Result> {
  const { data, error } = await db
    .from("exam_sittings").update({ ...patch, updated_at: new Date().toISOString() }).eq("id", id).select("id");
  if (error) return dbFail(error);
  return data?.length ? { ok: true } : fail(NO_SITTING);
}

// ── the sitting ────────────────────────────────────────────────────────────

/** Put a copy of a paper online. It is locked until the teacher opens it. */
export async function createSitting(paperId: string): Promise<Result<{ id: string }>> {
  if (!isUuid(paperId)) return fail(NO_PAPER);
  const me = await teacher();
  if (!me.ok) return me;
  const copy = await copyPaper(paperId);
  if (!copy.ok) return copy;
  const { data, error } = await me.db
    .from("exam_sittings")
    .insert({ paper_id: paperId, created_by: me.id, title: copy.title, snapshot: copy.snapshot as unknown as Json })
    .select("id")
    .single();
  if (error) return dbFail(error);
  if (!data) return fail("The exam wasn't put online.");
  return { ok: true, id: data.id };
}

/** Set the opening time, or clear it (null). Refused once a student has started: it would lock them out. */
export async function setOpensAt(sittingId: string, iso: string | null): Promise<Result> {
  if (!isUuid(sittingId)) return fail(NO_SITTING);
  const at = cleanOpensAt(iso, new Date());
  if (!at.ok) return at;
  const me = await teacher();
  if (!me.ok) return me;
  const free = await nobodyStarted(me.db, sittingId);
  if (!free.ok) return free;
  return writeSitting(me.db, sittingId, { opens_at: at.value });
}

export async function openNow(sittingId: string): Promise<Result> {
  if (!isUuid(sittingId)) return fail(NO_SITTING);
  const me = await teacher();
  if (!me.ok) return me;
  return writeSitting(me.db, sittingId, { opens_at: new Date().toISOString(), closed_at: null });
}

export async function closeNow(sittingId: string): Promise<Result> {
  if (!isUuid(sittingId)) return fail(NO_SITTING);
  const me = await teacher();
  if (!me.ok) return me;
  return writeSitting(me.db, sittingId, { closed_at: new Date().toISOString() });
}

export async function reopen(sittingId: string): Promise<Result> {
  if (!isUuid(sittingId)) return fail(NO_SITTING);
  const me = await teacher();
  if (!me.ok) return me;
  return writeSitting(me.db, sittingId, { closed_at: null });
}

/** Copy the paper again, so edits made since are included. Returns how many questions it now has. */
export async function refreshSnapshot(sittingId: string): Promise<Result<{ questions: number }>> {
  if (!isUuid(sittingId)) return fail(NO_SITTING);
  const me = await teacher();
  if (!me.ok) return me;
  const { data, error } = await me.db.from("exam_sittings").select("paper_id").eq("id", sittingId).maybeSingle();
  if (error) return dbFail(error);
  if (!data) return fail(NO_SITTING);
  if (!data.paper_id) return fail("The paper this was copied from has been deleted.");
  const copy = await copyPaper(data.paper_id);
  if (!copy.ok) return copy;
  // Last, so the gap in which a student could press Start is as short as it can be.
  const free = await nobodyStarted(me.db, sittingId);
  if (!free.ok) return free;
  const wrote = await writeSitting(me.db, sittingId, { title: copy.title, snapshot: copy.snapshot as unknown as Json });
  if (!wrote.ok) return wrote;
  return { ok: true, questions: questionCount(copy.snapshot.sections, copy.snapshot.items) };
}

/** Delete a sitting with its students' answers and records. */
export async function deleteSitting(sittingId: string): Promise<Result> {
  if (!isUuid(sittingId)) return fail(NO_SITTING);
  const me = await teacher();
  if (!me.ok) return me;
  const { data, error } = await me.db.from("exam_sittings").delete().eq("id", sittingId).select("id");
  if (error) return dbFail(error);
  return data?.length ? { ok: true } : fail(NO_SITTING);
}

/** The control room's poll. */
export async function pulseSitting(sittingId: string): Promise<Result<{ live: LiveSitting }>> {
  if (!isUuid(sittingId)) return fail(NO_SITTING);
  const me = await teacher();
  if (!me.ok) return me;
  try {
    const live = await loadLive(sittingId);
    return live ? { ok: true, live } : fail(NO_SITTING);
  } catch (e) {
    return fail(e instanceof Error ? e.message : "Couldn't load the online exam.");
  }
}

// ── the students ───────────────────────────────────────────────────────────

/** Add a student by name. Their private link is made here. */
export async function addCandidate(sittingId: string, name: string): Promise<Result<{ id: string }>> {
  if (!isUuid(sittingId)) return fail(NO_SITTING);
  const clean = cleanCandidateName(name);
  if (!clean.ok) return clean;
  const me = await teacher();
  if (!me.ok) return me;
  const { data, error } = await me.db
    .from("exam_sitting_candidates")
    .insert({ sitting_id: sittingId, name: clean.value, token: newToken() })
    .select("id")
    .single();
  if (error) return dbFail(error);
  if (!data) return fail("The student wasn't added.");
  return { ok: true, id: data.id };
}

/** Take a student off, which kills their link. Refused once they have started. */
export async function removeCandidate(candidateId: string): Promise<Result> {
  if (!isUuid(candidateId)) return fail(NO_CANDIDATE);
  const me = await teacher();
  if (!me.ok) return me;
  // The condition is in the delete itself, so a Start in the same second is never lost.
  const { data, error } = await me.db
    .from("exam_sitting_candidates").delete().eq("id", candidateId).is("started_at", null).select("id");
  if (error) return dbFail(error);
  if (data?.length) return { ok: true };
  const still = await me.db.from("exam_sitting_candidates").select("id").eq("id", candidateId).maybeSingle();
  if (still.error) return dbFail(still.error);
  return fail(still.data ? "This student has already started, so they can't be removed. Their answers are kept." : NO_CANDIDATE);
}

/** Undo a hand-in, so the student can carry on from their own link. */
export async function letBackIn(candidateId: string): Promise<Result> {
  if (!isUuid(candidateId)) return fail(NO_CANDIDATE);
  const me = await teacher();
  if (!me.ok) return me;
  const { data, error } = await me.db
    .from("exam_sitting_candidates").update({ submitted_at: null }).eq("id", candidateId).select("id");
  if (error) return dbFail(error);
  return data?.length ? { ok: true } : fail(NO_CANDIDATE);
}
