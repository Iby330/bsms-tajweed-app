/**
 * Online exam sittings: a frozen copy of an Exam Builder paper that named
 * candidates sit at `/sit/<token>`. Design:
 * docs/superpowers/specs/2026-12-28-exam-online-sitting-design.md
 *
 * Shared by the browser and the server, so nothing here may import a
 * server-only module. `Snapshot` holds the answers and stays on the server;
 * `StudentPaper` is the only paper shape the student's browser may be sent.
 */
import type { Paper, PaperItem, QuestionKind, QuranRef, Section } from "@/lib/exam-builder/types";

export type SittingState = "locked" | "open" | "closed";
export type CandidateState = "waiting" | "sitting" | "handed_in";

// ── answers ────────────────────────────────────────────────────────────────

/** A written answer, or the indexes of the options picked (0-based, in the paper's order). */
export type Answer = { text: string } | { choices: number[] };
/** Item id → answer. */
export type Answers = Record<string, Answer>;

/**
 * Item id → marks the teacher gave. A practical table has no items, so its one
 * mark is under the section's id. Never sent to the student: they get
 * `StudentScores`, and only once released.
 */
export type Marks = Record<string, number>;

// ── events ─────────────────────────────────────────────────────────────────

export const SIT_EVENT_TYPES = [
  "edit", "paste", "copy", "cut", "drop", "choice", "focus", "blur",
  "hidden", "visible", "winblur", "winfocus", "start", "handin", "resume",
  "qcopy", "view", "shot", "print",
] as const;
export type SitEventType = (typeof SIT_EVENT_TYPES)[number];

/** `seq` counts up from 1 per candidate; `t` is the browser's clock in epoch ms. */
export type SitEvent = {
  seq: number;
  t: number;
  item: string | null;
  type: SitEventType;
  data: Record<string, unknown>;
};

/** `edit`: at `pos`, `del` was taken out and `ins` put in. */
export type EditData = { pos: number; del: string; ins: string; inputType: string };
/** `paste`: `text` may be cut short; `len` is the length of the whole paste. */
export type PasteData = { text: string; len: number };
/** `copy`, `cut` and `drop`, and `qcopy`: text copied from the exam itself, not from an answer box. */
export type TextData = { text: string };
/** `choice`: every option picked after the change. */
export type ChoiceData = { choices: number[] };
/** `view`: the window, the screen it is on, and whether the browser says there is another screen. */
export type ViewData = { w: number; h: number; sw: number; sh: number; ext: boolean };
/** `shot`: which screenshot keys, in a few words. */
export type ShotData = { how: string };

// ── the paper ──────────────────────────────────────────────────────────────

/** The paper as it was put online, WITH the answers. Server only. */
export type Snapshot = {
  paper: Pick<Paper, "title" | "date_label" | "duration_label" | "notes" | "code" | "season">;
  sections: Section[];
  items: PaperItem[];
};

export type StudentOption = { text: string; image: string | null; quran: QuranRef | null };

/** `offline`: done with the teacher, not on the screen. It has no items. */
export type StudentSection = {
  id: string;
  title: string;
  kind: "questions" | "offline";
  marksTotal: number;
};

export type StudentItem = {
  id: string;
  sectionId: string;
  /** As on the printed paper: restarts at 1 in each section. */
  number: number;
  kind: QuestionKind;
  prompt: string;
  /** Paths in the exam-questions bucket, still to be signed. */
  promptImages: string[];
  promptQuran: QuranRef | null;
  /** Empty for a written question. */
  options: StudentOption[];
  selectMany: boolean;
  marks: number;
  answerLines: number;
};

/** What the student's browser gets. Built only by `studentPaper()`. */
export type StudentPaper = {
  title: string;
  dateLabel: string;
  durationLabel: string;
  notes: string[];
  sections: StudentSection[];
  items: StudentItem[];
};

// ── rows (migrations 0171, 0172, 0173) ──────────────────────────────────────────────────

export type SittingRow = {
  id: string;
  paper_id: string | null;
  created_by: string;
  title: string;
  snapshot: Snapshot;
  opens_at: string | null;
  closed_at: string | null;
  /** When the scores were released to the students. Null = not released. */
  released_at: string | null;
  created_at: string;
  updated_at: string;
};

export type CandidateRow = {
  id: string;
  sitting_id: string;
  name: string;
  token: string;
  started_at: string | null;
  submitted_at: string | null;
  last_seen_at: string | null;
  answers: Answers;
  marks: Marks;
  /** The page load that may write. Null until one has claimed the exam. */
  active_page: string | null;
  user_agent: string | null;
  created_at: string;
};

export type EventRow = {
  id: number;
  candidate_id: string;
  seq: number;
  item_id: string | null;
  type: SitEventType;
  data: Record<string, unknown>;
  client_at: string;
  received_at: string;
};

// ── the sync endpoint ──────────────────────────────────────────────────────

export type SyncRequest = {
  /** This page load's own id. Only the active page's answers and events are taken. */
  page?: string;
  /** Make `page` the active one. The first call of every page load. */
  claim?: boolean;
  start?: boolean;
  answers?: Answers;
  events?: SitEvent[];
  handIn?: boolean;
};

/** `lastSeq`: the highest seq the server holds (0 for none). `now`: the server's clock, epoch ms. */
export type SyncResponse =
  | {
      ok: true;
      state: SittingState;
      candidate: CandidateState;
      lastSeq: number;
      now: number;
      opensAt: string | null;
      /** Another page load has the exam now, and nothing in this call was kept. */
      superseded?: true;
    }
  | { ok: false; error: string };

export const LIMITS = {
  bodyBytes: 256_000,
  eventsPerSync: 400,
  answerChars: 20_000,
  pasteChars: 5_000,
  copyChars: 1_000,
  nameChars: 80,
} as const;
