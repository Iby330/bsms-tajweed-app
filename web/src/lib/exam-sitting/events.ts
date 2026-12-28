/**
 * The edit arithmetic the student page records with, and the checks the sync
 * endpoint runs on what it is sent. The browser and the server share this
 * file. The cleaners take `unknown`: the endpoint is public, so its body is
 * whatever the caller sent. They drop what is wrong and never throw.
 */
import type { QuestionKind } from "@/lib/exam-builder/types";
import { LIMITS, SIT_EVENT_TYPES, type Answers, type EditData, type SitEvent, type SitEventType } from "./types";

type Edit = Pick<EditData, "pos" | "del" | "ins">;

const isHigh = (code: number) => code >= 0xd800 && code <= 0xdbff;
const isLow = (code: number) => code >= 0xdc00 && code <= 0xdfff;

/** True when cutting `s` at `i` would part the two halves of a character such as an emoji. */
const splitsPair = (s: string, i: number) => isHigh(s.charCodeAt(i - 1)) && isLow(s.charCodeAt(i));

/**
 * What changed between two values of a box: at `pos`, `del` came out and
 * `ins` went in. `applyEdit(prev, diffEdit(prev, next)) === next` always.
 */
export function diffEdit(prev: string, next: string): Edit {
  const shorter = Math.min(prev.length, next.length);
  let start = 0;
  while (start < shorter && prev[start] === next[start]) start++;
  if (splitsPair(prev, start) || splitsPair(next, start)) start--;

  // The suffix stops at the prefix, so "aaa" → "aa" loses one letter, not two.
  let tail = 0;
  while (tail < shorter - start && prev[prev.length - 1 - tail] === next[next.length - 1 - tail]) tail++;
  if (splitsPair(prev, prev.length - tail) || splitsPair(next, next.length - tail)) tail--;

  return { pos: start, del: prev.slice(start, prev.length - tail), ins: next.slice(start, next.length - tail) };
}

export function applyEdit(text: string, e: Edit): string {
  return text.slice(0, e.pos) + e.ins + text.slice(e.pos + e.del.length);
}

// ── checking what was sent ─────────────────────────────────────────────────

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);
const isCount = (v: unknown): v is number => typeof v === "number" && Number.isSafeInteger(v) && v >= 0;

/**
 * `s` cut to `max` characters, never through the middle of one. Half
 * characters and NULs, which Postgres refuses in jsonb, become U+FFFD: the
 * length stays the same, so the positions of later edits still hold.
 */
function cleanText(s: string, max: number): string {
  const cut = s.length > max ? s.slice(0, splitsPair(s, max) ? max - 1 : max) : s;
  return cut.replace(/\p{Cs}/gu, "\uFFFD").replaceAll("\0", "\uFFFD");
}

/** Whole numbers from 0 up to (not including) `count`, each once, in order. */
function cleanChoices(v: unknown[], count: number): number[] {
  return [...new Set(v.filter((n): n is number => isCount(n) && n < count))].sort((a, b) => a - b);
}

/** What `cleanAnswers` needs to know about each question. */
export type ItemShape = { kind: QuestionKind; optionCount: number; selectMany: boolean };

/**
 * The answers worth saving out of `raw`. An answer left out was not
 * understood, so the caller should merge these over the saved ones and leave
 * the rest alone. Clearing an answer is `{ text: "" }` or `{ choices: [] }`.
 */
export function cleanAnswers(raw: unknown, itemsById: Map<string, ItemShape>): Answers {
  const out: Answers = {};
  if (!isObject(raw)) return out;
  for (const [id, answer] of Object.entries(raw)) {
    const item = itemsById.get(id);
    if (!item || !isObject(answer)) continue;
    if (item.kind === "short") {
      if (typeof answer.text === "string") out[id] = { text: cleanText(answer.text, LIMITS.answerChars) };
      continue;
    }
    if (!Array.isArray(answer.choices)) continue;
    const choices = cleanChoices(answer.choices, item.optionCount);
    // A list of nothing but bad choices is a mistake, not an answer cleared.
    if (choices.length === 0 && answer.choices.length > 0) continue;
    if (choices.length > 1 && !item.selectMany) continue;
    out[id] = { choices };
  }
  return out;
}

const TYPES: ReadonlySet<unknown> = new Set(SIT_EVENT_TYPES);
const isEventType = (v: unknown): v is SitEventType => TYPES.has(v);

/** `seq` is a Postgres integer. */
const MAX_SEQ = 2 ** 31 - 1;
/** The end of the year 9999: past it a date stops being one Postgres reads. */
const MAX_TIME = 253_402_300_799_999;
/** The longest real inputType is under 30 characters. */
const INPUT_TYPE_CHARS = 40;
/** The longest `how` the page writes is under 30 characters. */
const HOW_CHARS = 40;
/** Wider than any screen, in CSS pixels. */
const MAX_PIXELS = 20_000;
/** More options than any question has; an event does not know its question's count. */
const MAX_OPTIONS = 50;

/**
 * The good events out of an untrusted batch, at most the first
 * `LIMITS.eventsPerSync` of it. Each keeps only the fields its type has.
 */
export function cleanEvents(raw: unknown, knownItemIds: Set<string>): SitEvent[] {
  if (!Array.isArray(raw)) return [];
  const out: SitEvent[] = [];
  for (const e of raw.slice(0, LIMITS.eventsPerSync)) {
    if (!isObject(e)) continue;
    const { seq, t, item, type } = e;
    if (!isCount(seq) || seq < 1 || seq > MAX_SEQ) continue;
    if (typeof t !== "number" || !(t >= 0 && t <= MAX_TIME)) continue;
    if (item !== null && !(typeof item === "string" && knownItemIds.has(item))) continue;
    if (!isEventType(type)) continue;
    const data = cleanData(type, e.data);
    if (data) out.push({ seq, t, item, type, data });
  }
  return out;
}

/** The fields this type of event carries, or null when one it needs is missing. */
function cleanData(type: SitEventType, raw: unknown): Record<string, unknown> | null {
  const d = isObject(raw) ? raw : {};
  switch (type) {
    case "edit": {
      if (!isCount(d.pos) || typeof d.del !== "string" || typeof d.ins !== "string") return null;
      return {
        pos: d.pos,
        del: cleanText(d.del, LIMITS.answerChars),
        ins: cleanText(d.ins, LIMITS.answerChars),
        inputType: typeof d.inputType === "string" ? cleanText(d.inputType, INPUT_TYPE_CHARS) : "",
      };
    }
    case "paste":
      if (typeof d.text !== "string") return null;
      return { text: cleanText(d.text, LIMITS.pasteChars), len: isCount(d.len) ? d.len : d.text.length };
    case "copy":
    case "cut":
    case "drop":
    case "qcopy":
      return typeof d.text === "string" ? { text: cleanText(d.text, LIMITS.copyChars) } : null;
    case "choice":
      return Array.isArray(d.choices) ? { choices: cleanChoices(d.choices, MAX_OPTIONS) } : null;
    case "view": {
      const [w, h, sw, sh] = [d.w, d.h, d.sw, d.sh].map(cleanPixels);
      if (w === null || h === null || sw === null || sh === null) return null;
      return { w, h, sw, sh, ext: d.ext === true };
    }
    case "shot":
      return typeof d.how === "string" ? { how: cleanText(d.how, HOW_CHARS) } : null;
    default:
      return {};
  }
}

function cleanPixels(v: unknown): number | null {
  if (typeof v !== "number" || !Number.isFinite(v)) return null;
  return Math.min(MAX_PIXELS, Math.max(0, Math.round(v)));
}
