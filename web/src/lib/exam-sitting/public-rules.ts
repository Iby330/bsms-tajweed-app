/**
 * What the sync endpoint does with a call: pure, so every state and request
 * can be tested without a database. `public.ts` carries the decision out.
 *
 * The request is whatever a stranger with a link sent. Its idea of the state
 * is never read, only what it asks for.
 */
import { cleanAnswers, cleanEvents, type ItemShape } from "./events";
import type { Answers, CandidateState, SitEvent, SittingState } from "./types";

export type SyncDecision = {
  /** Set `started_at`. */
  start: boolean;
  /** Merge these over the saved answers. Null when there is nothing to save. */
  answers: Answers | null;
  events: SitEvent[];
  /** Set `submitted_at`, after the answers and events are in. */
  handIn: boolean;
  /** The candidate's state once all of that is done. */
  candidate: CandidateState;
};

const DAY_MS = 86_400_000;

export function decideSync(
  sitting: SittingState,
  candidate: CandidateState,
  body: unknown,
  itemsById: Map<string, ItemShape>,
): SyncDecision {
  const nothing: SyncDecision = { start: false, answers: null, events: [], handIn: false, candidate };
  if (sitting !== "open" || typeof body !== "object" || body === null) return nothing;
  const request = body as Record<string, unknown>;

  const start = candidate === "waiting" && request.start === true;
  const events = () => cleanEvents(request.events, new Set(itemsById.keys()));

  if (candidate === "handed_in") {
    // A hand-in sent again because its answer never arrived: the events up to
    // and including the hand-in itself still belong to the record.
    const sent = events();
    const last = Math.max(0, ...sent.filter((e) => e.type === "handin").map((e) => e.seq));
    return { ...nothing, events: sent.filter((e) => e.seq <= last) };
  }
  if (candidate === "waiting" && !start) return nothing;

  const answers = cleanAnswers(request.answers, itemsById);
  const handIn = request.handIn === true;
  return {
    start,
    answers: Object.keys(answers).length > 0 ? answers : null,
    events: events(),
    handIn,
    candidate: handIn ? "handed_in" : "sitting",
  };
}

/** The browser's clock as a timestamp, or ours when it is more than a day out. */
export function clientTime(t: number, now: Date): string {
  return Math.abs(t - now.getTime()) > DAY_MS ? now.toISOString() : new Date(t).toISOString();
}
