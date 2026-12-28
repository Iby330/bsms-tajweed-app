import type { CandidateRow, CandidateState, SittingRow, SittingState } from "./types";

/**
 * A sitting's state at `now` (the server's clock, never the browser's).
 * Closed wins over everything; an opening time that cannot be read is locked.
 */
export function sittingState(sitting: Pick<SittingRow, "opens_at" | "closed_at">, now: Date): SittingState {
  if (sitting.closed_at !== null) return "closed";
  if (sitting.opens_at === null) return "locked";
  return new Date(sitting.opens_at).getTime() <= now.getTime() ? "open" : "locked";
}

export function candidateState(candidate: Pick<CandidateRow, "started_at" | "submitted_at">): CandidateState {
  if (candidate.submitted_at !== null) return "handed_in";
  return candidate.started_at !== null ? "sitting" : "waiting";
}
