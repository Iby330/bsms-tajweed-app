/** Checks on what the teacher's screens send. Pure, so the actions and the tests share them. */
import { LIMITS } from "./types";

type Cleaned<T> = { ok: true; value: T } | { ok: false; error: string };

/** A candidate's name: trimmed, runs of spaces made one, 1 to 80 characters. */
export function cleanCandidateName(raw: unknown): Cleaned<string> {
  const name = typeof raw === "string" ? raw.replace(/\0/g, "").replace(/\s+/g, " ").trim() : "";
  if (!name) return { ok: false, error: "Type the student's name first." };
  // Counted as Postgres counts them: by character, not by UTF-16 unit.
  if ([...name].length > LIMITS.nameChars) {
    return { ok: false, error: `Keep the name to ${LIMITS.nameChars} characters or fewer.` };
  }
  return { ok: true, value: name };
}

/** An opening time still to come, or null for "not set". */
export function cleanOpensAt(raw: unknown, now: Date): Cleaned<string | null> {
  if (raw === null) return { ok: true, value: null };
  const ms = typeof raw === "string" ? Date.parse(raw) : NaN;
  if (Number.isNaN(ms)) return { ok: false, error: "Choose a date and a time." };
  if (ms <= now.getTime()) {
    return { ok: false, error: "That time has already passed. Choose a later one, or use Open now." };
  }
  return { ok: true, value: new Date(ms).toISOString() };
}
