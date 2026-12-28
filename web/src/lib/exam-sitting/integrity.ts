/**
 * What a candidate's events say about how each answer was written. Pure
 * functions over the log and the saved answers. A flag is something for the
 * teacher to weigh, never a verdict, and its `detail` is a sentence they read.
 *
 * Every function takes the events in any order, repeats included.
 */
import { applyEdit } from "./events";
import type { Answer, Answers, EditData, SitEvent } from "./types";

export const THRESHOLDS = {
  /** Flag a paste of this many characters or more. */
  pasteChars: 20,
  /** Flag this many characters or more appearing in one step without a paste. */
  insertChars: 40,
  /** Flag this long or longer away from the page at a time. */
  awayMs: 10_000,
  /** A gap between two edits longer than this is not time spent writing. */
  idleMs: 60_000,
} as const;

export type Paste = { t: number; text: string; len: number };

export type ItemSummary = {
  typedChars: number;
  /** Pasted or dragged in. */
  pastedChars: number;
  pasteCount: number;
  deletedChars: number;
  editCount: number;
  activeMs: number;
  /** The most characters to appear in one step without a paste or a drop. */
  largestInsert: number;
  replayText: string;
  matchesRecord: boolean;
  /** Pastes and drops, in order. `text` may be cut short; `len` is the whole length. */
  pastes: Paste[];
};

export type ReplayFrame = {
  t: number;
  /** The answer after this edit. */
  text: string;
  /** `other`: undo, redo, a spelling fix, or an edit that changed nothing. */
  kind: "type" | "paste" | "delete" | "other";
  ins: string;
  del: string;
};

export type AwayPeriod = { from: number; to: number; ms: number };

export type Flag = {
  kind: "paste" | "big_insert" | "away" | "mismatch" | "no_record";
  item: string | null;
  t: number | null;
  detail: string;
};

export type CandidateSummary = {
  items: Record<string, ItemSummary>;
  awayCount: number;
  awayMs: number;
  longestAwayMs: number;
  /** In time order; those about the finished answer (`t` null) come last. */
  flags: Flag[];
};

// ── reading the log ────────────────────────────────────────────────────────

/** By seq, the first of any repeated one. */
function ordered(events: SitEvent[]): SitEvent[] {
  return [...events].sort((a, b) => a.seq - b.seq).filter((e, i, all) => i === 0 || e.seq !== all[i - 1].seq);
}

type Edit = EditData & { t: number };

/** An edit event's data, or null when it is not one that can be replayed. */
function readEdit(e: SitEvent): Edit | null {
  const { pos, del, ins, inputType } = e.data;
  if (typeof pos !== "number" || typeof del !== "string" || typeof ins !== "string") return null;
  return { t: e.t, pos, del, ins, inputType: typeof inputType === "string" ? inputType : "" };
}

function editsOf(itemId: string, log: SitEvent[]): Edit[] {
  return log.flatMap((e) => {
    const edit = e.type === "edit" && e.item === itemId ? readEdit(e) : null;
    return edit ? [edit] : [];
  });
}

type PasteHow = "paste" | "drop";

/** How the browser says text came in from outside, or null when it was not that. */
function pastedHow(inputType: string): PasteHow | null {
  if (inputType.startsWith("insertFromPaste")) return "paste";
  if (inputType.startsWith("insertFromDrop")) return "drop";
  return null;
}

const isUndo = (inputType: string) => inputType.startsWith("history");

/**
 * Every paste and drop into an item. Each normally leaves two events, its own
 * and then the edit it made: the first is used, for its full length, and the
 * edit only when it comes alone.
 */
function pastesOf(itemId: string, log: SitEvent[]): (Paste & { how: PasteHow })[] {
  const out: (Paste & { how: PasteHow })[] = [];
  const awaitingEdit = { paste: false, drop: false };
  for (const e of log) {
    if (e.item !== itemId) continue;
    if (e.type === "paste" || e.type === "drop") {
      const { text, len } = e.data;
      if (typeof text !== "string") continue;
      const length = typeof len === "number" ? len : text.length;
      if (length === 0) continue; // a picture, or an empty clipboard
      out.push({ t: e.t, text, len: length, how: e.type });
      awaitingEdit[e.type] = true;
    } else if (e.type === "edit") {
      const edit = readEdit(e);
      const how = edit && pastedHow(edit.inputType);
      if (!edit || !how) continue;
      if (!awaitingEdit[how] && edit.ins) out.push({ t: e.t, text: edit.ins, len: edit.ins.length, how });
      awaitingEdit[how] = false;
    }
  }
  return out;
}

// ── one answer ─────────────────────────────────────────────────────────────

export function summariseItem(itemId: string, events: SitEvent[], answer: Answer | undefined): ItemSummary {
  const log = ordered(events);
  const edits = editsOf(itemId, log);
  const pastes = pastesOf(itemId, log).map(({ t, text, len }) => ({ t, text, len }));

  let typedChars = 0;
  let pastedChars = 0;
  let deletedChars = 0;
  let activeMs = 0;
  let largestInsert = 0;
  let replayText = "";
  edits.forEach((e, i) => {
    if (pastedHow(e.inputType)) pastedChars += e.ins.length;
    else {
      typedChars += e.ins.length;
      largestInsert = Math.max(largestInsert, e.ins.length);
    }
    deletedChars += e.del.length;
    const gap = i > 0 ? e.t - edits[i - 1].t : 0;
    if (gap > 0 && gap <= THRESHOLDS.idleMs) activeMs += gap;
    replayText = applyEdit(replayText, e);
  });

  return {
    typedChars, pastedChars, pasteCount: pastes.length, deletedChars, editCount: edits.length, activeMs,
    largestInsert, replayText, matchesRecord: matches(answer, replayText), pastes,
  };
}

function matches(answer: Answer | undefined, replayText: string): boolean {
  if (answer && "choices" in answer) return true;
  return replayText === (answer?.text ?? "");
}

/** The answer rebuilt step by step, one frame per edit. */
export function replayFrames(itemId: string, events: SitEvent[]): ReplayFrame[] {
  let text = "";
  return editsOf(itemId, ordered(events)).map((e) => {
    text = applyEdit(text, e);
    return { t: e.t, text, kind: frameKind(e), ins: e.ins, del: e.del };
  });
}

function frameKind(e: Edit): ReplayFrame["kind"] {
  if (pastedHow(e.inputType)) return "paste";
  if (isUndo(e.inputType) || e.inputType === "insertReplacementText") return "other";
  if (e.ins) return "type";
  return e.del ? "delete" : "other";
}

// ── the whole sitting ──────────────────────────────────────────────────────

/**
 * Each time the student left the page, from the first sign of leaving to the
 * first sign of return. Switching tab fires both `winblur` and `hidden`, and
 * counts once.
 *
 * A reload ends a period too: the new page sends `resume`, not `visible`. Such
 * a period is closed at the last event before the `resume`. Nothing was
 * recorded in between, and it may be that the page was shut or the exam closed.
 * Time before Start or after handing in does not count, as there was no exam
 * on the screen to leave.
 */
export function awayPeriods(events: SitEvent[]): AwayPeriod[] {
  const log = ordered(events);
  const out: AwayPeriod[] = [];
  let from: number | null = null;
  let inExam = !log.some((e) => e.type === "start");
  const back = (to: number) => {
    if (from !== null) out.push({ from, to, ms: Math.max(0, to - from) });
    from = null;
  };
  for (const [i, e] of log.entries()) {
    switch (e.type) {
      case "hidden":
      case "winblur":
        if (inExam) from ??= e.t;
        break;
      case "visible":
      case "winfocus":
        back(e.t);
        break;
      case "start":
        back(e.t);
        inExam = true;
        break;
      case "resume":
        back(log[i - 1]?.t ?? e.t);
        inExam = true;
        break;
      case "handin":
        back(e.t);
        inExam = false;
        break;
      case "edit":
      case "choice":
        inExam = true; // let back in after handing in
        break;
    }
  }
  if (log.length) back(log[log.length - 1].t);
  return out;
}

export function summariseCandidate(events: SitEvent[], answers: Answers, itemIds: string[]): CandidateSummary {
  const log = ordered(events);
  const items: Record<string, ItemSummary> = {};
  const flags: Flag[] = [];

  for (const id of itemIds) {
    const answer = answers[id];
    const summary = summariseItem(id, log, answer);
    items[id] = summary;

    for (const p of pastesOf(id, log)) {
      if (p.len < THRESHOLDS.pasteChars) continue;
      flags.push({ kind: "paste", item: id, t: p.t, detail: `${p.how === "drop" ? "Dragged in" : "Pasted"} ${p.len} characters.` });
    }
    for (const e of editsOf(id, log)) {
      if (pastedHow(e.inputType) || e.ins.length < THRESHOLDS.insertChars) continue;
      const detail = isUndo(e.inputType)
        ? `${e.ins.length} characters came back in one step with undo or redo.`
        : `${e.ins.length} characters appeared in one step without a paste.`;
      flags.push({ kind: "big_insert", item: id, t: e.t, detail });
    }
    if (summary.matchesRecord) continue;
    flags.push(summary.editCount === 0
      ? { kind: "no_record", item: id, t: null, detail: "There is an answer here but no record of it being typed." }
      : { kind: "mismatch", item: id, t: null, detail: "The saved answer is not the same as the one the record of typing gives." });
  }

  const away = awayPeriods(log);
  for (const p of away) {
    if (p.ms < THRESHOLDS.awayMs) continue;
    flags.push({ kind: "away", item: null, t: p.from, detail: `Away from the page for ${inWords(p.ms)}.` });
  }

  return {
    items,
    awayCount: away.length,
    awayMs: away.reduce((sum, p) => sum + p.ms, 0),
    longestAwayMs: away.reduce((max, p) => Math.max(max, p.ms), 0),
    flags: flags.sort((a, b) => (a.t ?? Number.MAX_VALUE) - (b.t ?? Number.MAX_VALUE)),
  };
}

/** 61000 → "1 minute 1 second". Seconds are left out from an hour up. */
function inWords(ms: number): string {
  const total = Math.floor(ms / 1000);
  const hours = Math.floor(total / 3600);
  const parts: [number, string][] = [
    [hours, "hour"],
    [Math.floor((total % 3600) / 60), "minute"],
    [hours ? 0 : total % 60, "second"],
  ];
  return parts.filter(([n]) => n > 0).map(([n, unit]) => `${n} ${unit}${n === 1 ? "" : "s"}`).join(" ");
}
