/** The control room's numbers for one candidate, worked out from the answers and the record. */
import { summariseCandidate, type Flag } from "./integrity";
import type { Answers, CandidateState, SitEvent, SittingState } from "./types";

export type LiveCandidate = {
  id: string;
  name: string;
  token: string;
  state: CandidateState;
  started_at: string | null;
  submitted_at: string | null;
  last_seen_at: string | null;
  answered: number;
  flagCount: number;
};

export type LiveSitting = {
  id: string;
  title: string;
  state: SittingState;
  opens_at: string | null;
  closed_at: string | null;
  /** Null once the paper has been deleted. */
  paper_id: string | null;
  /** The server's clock when this was read, epoch ms. */
  now: number;
  candidates: LiveCandidate[];
};

/** Answers with something in them. */
export function answeredCount(answers: Answers): number {
  return Object.values(answers).filter((a) => ("text" in a ? a.text.trim() !== "" : a.choices.length > 0)).length;
}

/** Answers and events may still be arriving: the student is in the exam and it is open. */
export function isWriting(sitting: SittingState, candidate: CandidateState): boolean {
  return sitting === "open" && candidate === "sitting";
}

/** An answer and its record are saved one after the other, so mid-exam these can be true for a moment of anyone. */
const NEEDS_BOTH: ReadonlySet<Flag["kind"]> = new Set<Flag["kind"]>(["mismatch", "no_record"]);

/**
 * The number of flags the review shows, less those that compare an answer
 * with its record while the student is still writing. It has no paper to
 * hand, so it looks at every question with an answer or an event; the rest
 * cannot have a flag.
 */
export function flagCount(events: SitEvent[], answers: Answers, writing: boolean): number {
  const ids = new Set(Object.keys(answers));
  for (const e of events) if (e.item) ids.add(e.item);
  const { flags } = summariseCandidate(events, answers, [...ids]);
  return flags.filter((f) => !writing || !NEEDS_BOTH.has(f.kind)).length;
}

/** The last seq before the first gap: everything up to it is held, so only later events need fetching. */
export function heldUpTo(events: SitEvent[]): number {
  const seqs = new Set(events.map((e) => e.seq));
  let n = 0;
  while (seqs.has(n + 1)) n++;
  return n;
}
