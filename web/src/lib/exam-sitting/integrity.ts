/**
 * What a candidate's events say about how each answer was written. Pure
 * functions over the log and the saved answers. A flag is something for the
 * teacher to weigh, never a verdict, and its `detail` is a sentence they read.
 *
 * Every function takes the events in any order, repeats included.
 */
import { applyEdit } from "./events";
import { duration } from "./format";
import { hasTrapWord, trapWord } from "./trap";
import type { Answer, Answers, EditData, SitEvent, ViewData } from "./types";

export const THRESHOLDS = {
  /** Flag a paste of this many characters or more. */
  pasteChars: 20,
  /** Flag this many characters or more appearing in one step without a paste. */
  insertChars: 40,
  /** Flag this long or longer away from the page at a time. */
  awayMs: 10_000,
  /** A gap between two edits longer than this is not time spent writing. */
  idleMs: 60_000,

  /** The window is narrow under this share of the screen's width. */
  narrowShare: 0.7,
  /** Screens under this width are phones and small tablets, and are never judged. */
  wideScreen: 1024,

  /** `steady`: this many typed characters or more, with deletions at or under this share of them. */
  steadyChars: 200,
  steadyDeletedShare: 0.02,
  /** `burst`: a pause this long or longer, then this many typed characters or more with no gap over `burstGapMs`. */
  burstPauseMs: 45_000,
  burstChars: 120,
  burstGapMs: 3_000,
  /** `fast`: this many typed characters or more, at over this many a second. */
  fastChars: 80,
  fastPerSecond: 9,
} as const;

export type Paste = { t: number; text: string; len: number };
/** Text copied from the exam itself. `text` may be cut short. */
export type QuestionCopy = { t: number; text: string };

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
  /** What was copied out of this question, in order. */
  qcopies: QuestionCopy[];
  /** The first and last edit or choice. Null when there was none. */
  firstAt: number | null;
  lastAt: number | null;
  /** Spells of work on this question. A new one starts when another was answered in between. */
  visits: number;
  /** Time in the answer box with the page in view. Null for multiple choice, which has no box. */
  focusMs: number | null;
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
  kind:
    | "trap" | "paste" | "qcopy" | "shot" | "print" | "narrow" | "screens" | "away" | "big_insert"
    | "mismatch" | "no_record" | "fast" | "burst" | "steady";
  item: string | null;
  t: number | null;
  detail: string;
};

/** The order flags are listed in: the strongest evidence first. */
const RANK: Record<Flag["kind"], number> = {
  trap: 0, paste: 1, qcopy: 2, shot: 3, print: 3, narrow: 4, screens: 4, away: 5, big_insert: 6,
  mismatch: 7, no_record: 7, fast: 8, burst: 9, steady: 10,
};

export type WindowSummary = {
  /** Any window size was recorded. */
  seen: boolean;
  /** The narrowest the window was, as a share of the screen's width. Null on phones and small tablets. */
  share: number | null;
  /** The browser said a second screen was connected. Never set on phones and small tablets. */
  second: boolean;
};

export type CandidateSummary = {
  items: Record<string, ItemSummary>;
  awayCount: number;
  awayMs: number;
  longestAwayMs: number;
  window: WindowSummary;
  /** The strongest evidence first, and in time order within a kind. */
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
  return itemSummary(itemId, log, awayPeriods(log), answer);
}

/** `log` is in order, and `away` is its time away. */
function itemSummary(itemId: string, log: SitEvent[], away: AwayPeriod[], answer: Answer | undefined): ItemSummary {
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
    qcopies: copiesOf(itemId, log), ...workOn(itemId, log),
    focusMs: isChoice(itemId, log, answer) ? null : focusTime(itemId, log, away),
  };
}

function copiesOf(itemId: string | null, log: SitEvent[]): QuestionCopy[] {
  return log.flatMap((e) =>
    e.type === "qcopy" && e.item === itemId && typeof e.data.text === "string" ? [{ t: e.t, text: e.data.text }] : []);
}

const isWork = (e: SitEvent) => e.item !== null && (e.type === "edit" || e.type === "choice");

function workOn(itemId: string, log: SitEvent[]): Pick<ItemSummary, "firstAt" | "lastAt" | "visits"> {
  let firstAt: number | null = null;
  let lastAt: number | null = null;
  let visits = 0;
  let current: string | null = null;
  for (const e of log) {
    if (!isWork(e)) continue;
    if (e.item === itemId) {
      firstAt ??= e.t;
      lastAt = e.t;
      if (current !== itemId) visits++;
    }
    current = e.item;
  }
  return { firstAt, lastAt, visits };
}

function isChoice(itemId: string, log: SitEvent[], answer: Answer | undefined): boolean {
  return answer ? "choices" in answer : log.some((e) => e.type === "choice" && e.item === itemId);
}

/** From each focus to its blur, less the time away in between. A reload ends it at the last thing recorded. */
function focusTime(itemId: string, log: SitEvent[], away: AwayPeriod[]): number {
  let total = 0;
  let from: number | null = null;
  const leave = (to: number) => {
    if (from !== null) {
      const start = from;
      const gone = away.reduce((sum, p) => sum + Math.max(0, Math.min(to, p.to) - Math.max(start, p.from)), 0);
      total += Math.max(0, to - start - gone);
    }
    from = null;
  };
  for (const [i, e] of log.entries()) {
    if (e.type === "focus") {
      if (e.item === itemId) from ??= e.t;
      else leave(e.t);
    } else if (e.type === "resume") leave(log[i - 1]?.t ?? e.t);
    else if (e.type === "handin" || (e.type === "blur" && e.item === itemId)) leave(e.t);
  }
  if (log.length) leave(log[log.length - 1].t);
  return total;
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

// ── how an answer was typed ────────────────────────────────────────────────

/** Typed a key or a word at a time: not pasted, dragged in, undone, or put in as one big step, which has its own flag. */
const isTyped = (e: Edit) => !pastedHow(e.inputType) && !isUndo(e.inputType) && e.ins.length < THRESHOLDS.insertChars;

/**
 * Three patterns that are more usual when a text is being copied out than
 * thought up. Weak evidence, and worded so: some people do type like this.
 */
function typingFlags(itemId: string, log: SitEvent[], summary: ItemSummary): Flag[] {
  const edits = editsOf(itemId, log);
  const typed = edits.reduce((n, e) => n + (isTyped(e) ? e.ins.length : 0), 0);
  const out: Flag[] = [];

  // At least a second, so a burst of a few milliseconds does not divide by nothing.
  const perSecond = typed / (Math.max(1000, summary.activeMs) / 1000);
  if (typed >= THRESHOLDS.fastChars && perSecond > THRESHOLDS.fastPerSecond) {
    out.push({
      kind: "fast", item: itemId, t: null,
      detail: `Typed faster than most people can type (${Math.round(perSecond)} characters a second).`,
    });
  }

  const burst = longestBurst(itemId, log);
  if (burst) {
    out.push({
      kind: "burst", item: itemId, t: burst.t,
      detail: `Paused for ${duration(burst.pause)}, then typed ${burst.chars} characters without stopping or correcting.`,
    });
  }

  if (
    typed >= THRESHOLDS.steadyChars && summary.deletedChars <= THRESHOLDS.steadyDeletedShare * typed &&
    summary.pasteCount === 0 && summary.pastedChars === 0
  ) {
    out.push({
      kind: "steady", item: itemId, t: null,
      detail: `Typed ${typed} characters with almost no corrections. People writing their own answer usually correct more.`,
    });
  }
  return out;
}

type Burst = { t: number; pause: number; chars: number };

/**
 * The longest unbroken run of typing that came straight after a pause. The
 * pause is counted from the last edit here, or the first focus when there is
 * none, or the last work on another question if that was later: answering
 * something else is not a pause.
 */
function longestBurst(itemId: string, log: SitEvent[]): Burst | null {
  let best: Burst | null = null;
  let run: Burst | null = null;
  /** The last sign of work since this answer was focused or started. Null before that. */
  let since: number | null = null;
  let last: number | null = null;
  const finish = () => {
    if (run && run.chars >= THRESHOLDS.burstChars && run.chars > (best?.chars ?? 0)) best = run;
    run = null;
  };
  for (const e of log) {
    if (e.type === "focus" && e.item === itemId) since ??= e.t;
    if (!isWork(e)) continue;
    if (e.item !== itemId) {
      if (since !== null) since = e.t;
      continue;
    }
    const edit = e.type === "edit" ? readEdit(e) : null;
    if (!edit) continue;
    if (last !== null && edit.t - last > THRESHOLDS.burstGapMs) finish();
    if (!isTyped(edit) || edit.del) finish();
    else {
      if (!run && since !== null && edit.t - since >= THRESHOLDS.burstPauseMs) run = { t: edit.t, pause: edit.t - since, chars: 0 };
      if (run) run.chars += edit.ins.length;
    }
    since = last = edit.t;
  }
  finish();
  return best;
}

// ── the hidden word ────────────────────────────────────────────────────────

function trapFlags(itemId: string, log: SitEvent[], answer: Answer | undefined, word: string): Flag[] {
  const why = "That word is hidden in the question and is only seen when the question is copied out of the page.";
  const out: Flag[] = [];
  if (answer && "text" in answer && hasTrapWord(answer.text, word)) {
    out.push({ kind: "trap", item: itemId, t: null, detail: `The answer uses the word "${word}". ${why}` });
  }
  // The edit as well as the paste: the paste's own copy of the text is cut shorter.
  const pasted = log.find((e) => {
    if (e.item !== itemId) return false;
    if (e.type === "paste" || e.type === "drop") return typeof e.data.text === "string" && hasTrapWord(e.data.text, word);
    const edit = e.type === "edit" ? readEdit(e) : null;
    return !!edit && !!pastedHow(edit.inputType) && hasTrapWord(edit.ins, word);
  });
  if (pasted) out.push({ kind: "trap", item: itemId, t: pasted.t, detail: `Pasted text with the word "${word}" in it. ${why}` });
  return out;
}

// ── the window and the page ────────────────────────────────────────────────

type View = ViewData & { t: number };

/** Views on a screen wide enough to judge. A phone's window changes with its keyboard and means nothing. */
function wideViews(log: SitEvent[]): View[] {
  return log.flatMap((e) => {
    if (e.type !== "view") return [];
    const { w, h, sw, sh, ext } = e.data;
    if (typeof w !== "number" || typeof h !== "number" || typeof sw !== "number" || typeof sh !== "number") return [];
    return sw >= THRESHOLDS.wideScreen ? [{ t: e.t, w, h, sw, sh, ext: ext === true }] : [];
  });
}

/** 0.5 → "about half". */
export function roughShare(share: number): string {
  if (share < 0.29) return "about a quarter";
  if (share < 0.42) return "about a third";
  return share < 0.58 ? "about half" : "about two thirds";
}

export const isNarrow = (share: number) => share < THRESHOLDS.narrowShare;

function pageFlags(log: SitEvent[], views: View[]): Flag[] {
  const out: Flag[] = [];
  const page = (kind: Flag["kind"], t: number, detail: string) => out.push({ kind, item: null, t, detail });
  const narrow = views.find((v) => isNarrow(v.w / v.sw));
  if (narrow) page("narrow", narrow.t, `The exam window took up ${roughShare(narrow.w / narrow.sw)} of the screen.`);
  const second = views.find((v) => v.ext);
  if (second) page("screens", second.t, "A second screen was connected.");
  for (const e of log) {
    if (e.type === "shot") page("shot", e.t, `${shotWords(e)}.`);
    if (e.type === "print") page("print", e.t, "Opened the print window.");
  }
  return out;
}

/** "Pressed screenshot keys (Print Screen key)" */
export function shotWords(e: SitEvent): string {
  return `Pressed screenshot keys${typeof e.data.how === "string" && e.data.how ? ` (${e.data.how})` : ""}`;
}

function copyFlag(item: string | null, copies: QuestionCopy[]): Flag[] {
  if (copies.length === 0) return [];
  const times = copies.length > 1 ? ` ${copies.length} times` : "";
  return [{ kind: "qcopy", item, t: copies[0].t, detail: `Copied text from ${item ? "the question" : "the exam page"}${times}.` }];
}

/** Without `candidateId` the hidden words are not known, and none is looked for. */
export function summariseCandidate(
  events: SitEvent[], answers: Answers, itemIds: string[], { candidateId }: { candidateId?: string } = {},
): CandidateSummary {
  const log = ordered(events);
  const away = awayPeriods(log);
  const items: Record<string, ItemSummary> = {};
  const flags: Flag[] = [];

  for (const id of itemIds) {
    const answer = answers[id];
    const summary = itemSummary(id, log, away, answer);
    items[id] = summary;

    if (candidateId && summary.focusMs !== null) flags.push(...trapFlags(id, log, answer, trapWord(candidateId, id)));
    flags.push(...copyFlag(id, summary.qcopies), ...typingFlags(id, log, summary));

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

  const views = wideViews(log);
  flags.push(...copyFlag(null, copiesOf(null, log)), ...pageFlags(log, views));
  for (const p of away) {
    if (p.ms < THRESHOLDS.awayMs) continue;
    flags.push({ kind: "away", item: null, t: p.from, detail: `Away from the page for ${inWords(p.ms)}.` });
  }

  return {
    items,
    awayCount: away.length,
    awayMs: away.reduce((sum, p) => sum + p.ms, 0),
    longestAwayMs: away.reduce((max, p) => Math.max(max, p.ms), 0),
    window: {
      seen: log.some((e) => e.type === "view"),
      share: views.length > 0 ? Math.min(...views.map((v) => v.w / v.sw)) : null,
      second: views.some((v) => v.ext),
    },
    flags: flags.sort((a, b) => RANK[a.kind] - RANK[b.kind] || (a.t ?? Number.MAX_VALUE) - (b.t ?? Number.MAX_VALUE)),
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
