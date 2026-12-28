/** The control room's numbers for one candidate, worked out from the answers and the record. */
import { summariseCandidate } from "./integrity";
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

/**
 * The number of flags the review shows. It has no paper to hand, so it looks
 * at every question with an answer or an event; the rest cannot have a flag.
 */
export function flagCount(events: SitEvent[], answers: Answers): number {
  const ids = new Set(Object.keys(answers));
  for (const e of events) if (e.item) ids.add(e.item);
  return summariseCandidate(events, answers, [...ids]).flags.length;
}

/** The last seq before the first gap: everything up to it is held, so only later events need fetching. */
export function heldUpTo(events: SitEvent[]): number {
  const seqs = new Set(events.map((e) => e.seq));
  let n = 0;
  while (seqs.has(n + 1)) n++;
  return n;
}
