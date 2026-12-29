import "server-only";
import { supabaseServer } from "@/lib/supabase/server";
import { isUuid } from "@/lib/exam-builder/validate";
import { answeredCount, flagCount, heldUpTo, isWriting, type LiveSitting } from "./live";
import { markSections, reviewSections, scoreOf, type Tally } from "./marking";
import { parseAnswers, parseMarks, parseSnapshot, toSitEvents } from "./rows";
import { candidateState, sittingState } from "./state";
import type { Answers, CandidateRow, Marks, SitEvent, SittingRow, SittingState, Snapshot } from "./types";

/**
 * The teacher's reads of online sittings. Every one goes through the caller's
 * own client, and row level security (0171) makes a sitting its creator's
 * alone, so anyone else's reads as null. A failed read throws.
 */

type Db = Awaited<ReturnType<typeof supabaseServer>>;

/** PostgREST's max-rows on this project. */
const PAGE = 1000;

export type SittingSummary = {
  id: string;
  title: string;
  state: SittingState;
  opens_at: string | null;
  closed_at: string | null;
  created_at: string;
  candidates: number;
  started: number;
  handedIn: number;
};

type ListRow = Pick<SittingRow, "id" | "title" | "opens_at" | "closed_at" | "created_at"> & {
  exam_sitting_candidates: Pick<CandidateRow, "started_at" | "submitted_at">[];
};

/** The caller's sittings, newest first. */
export async function listSittings(): Promise<SittingSummary[]> {
  const db = await supabaseServer();
  const { data, error } = await db
    .from("exam_sittings")
    .select("id, title, opens_at, closed_at, created_at, exam_sitting_candidates(started_at, submitted_at)")
    .order("created_at", { ascending: false })
    // The generated types leave out this table's foreign key (0171), so they cannot follow the embed.
    .overrideTypes<ListRow[], { merge: false }>();
  if (error) throw new Error(`Couldn't load your online exams: ${error.message}`);
  const now = new Date();
  return (data ?? []).map(({ exam_sitting_candidates: people, ...s }) => ({
    ...s,
    state: sittingState(s, now),
    candidates: people.length,
    started: people.filter((c) => c.started_at !== null).length,
    handedIn: people.filter((c) => c.submitted_at !== null).length,
  }));
}

/** A sitting with its frozen paper. */
export async function loadSitting(id: string): Promise<SittingRow | null> {
  if (!isUuid(id)) return null;
  const db = await supabaseServer();
  const { data, error } = await db.from("exam_sittings").select("*").eq("id", id).maybeSingle();
  if (error) throw new Error(`Couldn't load the online exam: ${error.message}`);
  return data && { ...data, snapshot: parseSnapshot(data.snapshot) };
}

/** A candidate's events after `after`, by seq, paged past the row cap. */
async function fetchEvents(db: Db, candidateId: string, after = 0): Promise<SitEvent[]> {
  const out: SitEvent[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await db
      .from("exam_sitting_events")
      .select("seq, item_id, type, data, client_at")
      .eq("candidate_id", candidateId)
      .gt("seq", after)
      .order("seq")
      .range(from, from + PAGE - 1);
    if (error) throw new Error(`Couldn't load the record: ${error.message}`);
    out.push(...toSitEvents(data ?? []));
    if (!data || data.length < PAGE) return out;
  }
}

/**
 * Records already read by this server process, so a poll every 10 seconds
 * fetches only what is new and not the whole exam again. The record is only
 * ever added to. Read it only for a candidate the caller has just been shown
 * by row level security.
 */
const held = new Map<string, SitEvent[]>();
const HELD_MAX = 40;

async function eventsSoFar(db: Db, candidateId: string): Promise<SitEvent[]> {
  const before = held.get(candidateId) ?? [];
  // From the first gap, in case an earlier batch arrived after a later one.
  const upTo = heldUpTo(before);
  const fresh = await fetchEvents(db, candidateId, upTo);
  const events = [...before.filter((e) => e.seq <= upTo), ...fresh];
  held.delete(candidateId);
  held.set(candidateId, events);
  if (held.size > HELD_MAX) held.delete(held.keys().next().value!);
  return events;
}

/** The control room: the sitting's state and how each candidate is doing. */
export async function loadLive(id: string): Promise<LiveSitting | null> {
  if (!isUuid(id)) return null;
  const db = await supabaseServer();
  const [sitting, people] = await Promise.all([
    db.from("exam_sittings").select("id, title, opens_at, closed_at, released_at, paper_id, snapshot").eq("id", id).maybeSingle(),
    db.from("exam_sitting_candidates").select("*").eq("sitting_id", id).order("created_at").order("id"),
  ]);
  if (sitting.error) throw new Error(`Couldn't load the online exam: ${sitting.error.message}`);
  if (people.error) throw new Error(`Couldn't load the students: ${people.error.message}`);
  if (!sitting.data) return null;

  const now = new Date();
  // The paper is for the totals and stays here: it has the answers in it.
  const { snapshot: stored, ...row } = sitting.data;
  const snapshot = parseSnapshot(stored);
  const state = sittingState(row, now);
  const candidates = await Promise.all(
    (people.data ?? []).map(async (c) => {
      const answers = parseAnswers(c.answers);
      const who = candidateState(c);
      return {
        id: c.id,
        name: c.name,
        token: c.token,
        state: who,
        started_at: c.started_at,
        submitted_at: c.submitted_at,
        last_seen_at: c.last_seen_at,
        answered: answeredCount(answers),
        flagCount: c.started_at ? flagCount(await eventsSoFar(db, c.id), answers, isWriting(state, who), { candidateId: c.id }) : 0,
        score: who === "waiting" ? null : tally(snapshot, answers, parseMarks(c.marks)),
      };
    }),
  );
  return { ...row, state, now: now.getTime(), inPerson: reviewSections(snapshot).some((s) => s.offline), candidates };
}

function tally(snapshot: Snapshot, answers: Answers, marks: Marks): Tally {
  const { awarded, available, unmarked } = scoreOf(markSections(snapshot, answers), marks);
  return { awarded, available, unmarked };
}

export type CandidateReview = { sitting: SittingRow; candidate: CandidateRow; events: SitEvent[] };

/** One student's answers and their whole record. */
export async function loadCandidateReview(sittingId: string, candidateId: string): Promise<CandidateReview | null> {
  if (!isUuid(sittingId) || !isUuid(candidateId)) return null;
  const db = await supabaseServer();
  const [sitting, candidate, events] = await Promise.all([
    loadSitting(sittingId),
    db.from("exam_sitting_candidates").select("*").eq("id", candidateId).eq("sitting_id", sittingId).maybeSingle(),
    fetchEvents(db, candidateId),
  ]);
  if (candidate.error) throw new Error(`Couldn't load the student: ${candidate.error.message}`);
  if (!sitting || !candidate.data) return null;
  return { sitting, candidate: { ...candidate.data, answers: parseAnswers(candidate.data.answers), marks: parseMarks(candidate.data.marks) }, events };
}
