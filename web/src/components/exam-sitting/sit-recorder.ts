/**
 * The exam page's memory: what the student did in every answer box, what their
 * answers are now, and getting both to the server. No React and no DOM, so the
 * rules here are tested on their own.
 *
 * Three promises it keeps:
 *
 *  1. Applying an item's `edit` events in order gives the text in its box.
 *  2. Nothing is let go of until the server says `ok` while the exam is open.
 *     Until then it is also in localStorage, for a reload or a crash.
 *  3. Calls do not overlap, so an old answer cannot land on top of a newer
 *     one. The exception is a page being hidden, which cannot wait: see
 *     `flushKeepalive`.
 */
import { applyEdit, diffEdit } from "@/lib/exam-sitting/events";
import { LIMITS, type Answer, type Answers, type SitEvent, type SitEventType } from "@/lib/exam-sitting/types";
import type { Send } from "./sit-api";

export const TIMING = {
  /** After an answer changes. */
  changeMs: 2_000,
  /** With only events waiting (a focus, a copy). */
  eventMs: 10_000,
  /** With nothing waiting: how soon a teacher's Close is noticed. */
  idleMs: 20_000,
  retryMs: [2_000, 4_000, 8_000, 15_000],
  /** A call with no reply by now has failed. */
  timeoutMs: 15_000,
  mirrorMs: 250,
} as const;

/** Under LIMITS.bodyBytes, and under the browser's 64 KB for keepalive, both with room for the wrapping. */
const BODY_BYTES = 200_000;
const KEEPALIVE_BYTES = 55_000;

export type RecorderStatus = {
  save: "saved" | "saving" | "failed";
  /** The exam is no longer this student's to write in: closed, handed in, or gone. */
  left: boolean;
};

type Batch = { answers: Map<string, { answer: Answer; version: number }>; events: SitEvent[]; more: boolean };
type Call = { overlapped: boolean; done: Promise<unknown> };
type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;

const encoder = new TextEncoder();
const bytes = (v: unknown) => encoder.encode(JSON.stringify(v)).length + 1;

const mirrorKey = (candidateId: string) => `bsms-sit:${candidateId}`;
const seqKey = (candidateId: string) => `bsms-sit:${candidateId}:seq`;

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** What an earlier page left unsent for this candidate. */
export function readMirror(store: Store | null, candidateId: string): { events: SitEvent[]; answers: Answers } {
  const none = { events: [], answers: {} };
  try {
    const raw: unknown = JSON.parse(store?.getItem(mirrorKey(candidateId)) ?? "null");
    if (!isObject(raw)) return none;
    const events = Array.isArray(raw.events)
      ? (raw.events as unknown[]).filter((e): e is SitEvent => isObject(e) && Number.isSafeInteger(e.seq))
      : [];
    const answers = Object.fromEntries(
      Object.entries(isObject(raw.answers) ? raw.answers : {}).filter(
        ([, a]) => isObject(a) && (typeof a.text === "string" || Array.isArray(a.choices)),
      ),
    ) as Answers;
    return { events, answers };
  } catch {
    return none;
  }
}

/** localStorage, or null where the browser refuses it (some private windows). */
export function browserStore(): Store | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

let startedHere: string | null = null;
/** Start was pressed in this page load, so the exam opening next is not a reload. */
export function markStarted(candidateId: string) {
  startedHere = candidateId;
}
function wasStartedHere(candidateId: string): boolean {
  const was = startedHere === candidateId;
  startedHere = null;
  return was;
}

export type Recorder = ReturnType<typeof createRecorder>;

/** Has no effect until `start()`: React may build one and throw it away. */
export function createRecorder({
  candidateId,
  lastSeq,
  answers: saved,
  send,
  store,
}: {
  candidateId: string;
  /** The highest seq the server holds. */
  lastSeq: number;
  /** The answers the server holds. */
  answers: Answers;
  send: Send;
  store: Store | null;
}) {
  const left = readMirror(store, candidateId);
  /** The answers to open with: anything unsent from before beats the server's copy. */
  const initial: Answers = { ...saved, ...left.answers };

  let pending: SitEvent[] = left.events;
  let version = 0;
  const dirty = new Map(Object.entries(left.answers).map(([id, answer]) => [id, { answer, version }]));
  /** Each box's text as the record has it. */
  const texts = new Map<string, string>();
  for (const [id, a] of Object.entries(initial)) if ("text" in a) texts.set(id, a.text);
  let seq = Math.max(lastSeq, 0, ...pending.map((e) => e.seq));

  let running = false;
  let handingIn = false;
  let failures = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let due = Infinity;
  let mirrorTimer: ReturnType<typeof setTimeout> | undefined;
  const live = new Set<Call>();
  /** The seq a keepalive call still out was sent at: hidden and pagehide come together, and one call does. */
  let keptAt: number | null = null;

  let status: RecorderStatus = { save: dirty.size > 0 ? "saving" : "saved", left: false };
  const listeners = new Set<() => void>();
  function report(change: Partial<RecorderStatus> = {}) {
    const save = failures > 0 && dirty.size > 0 ? "failed" : dirty.size > 0 || handingIn ? "saving" : "saved";
    const next = { ...status, save, ...change } as RecorderStatus;
    if (next.save === status.save && next.left === status.left) return;
    status = next;
    for (const l of listeners) l();
  }

  // ── the copy on this device ──────────────────────────────────────────────

  function mirror() {
    clearTimeout(mirrorTimer);
    mirrorTimer = undefined;
    if (!store) return;
    const answers = Object.fromEntries([...dirty].map(([id, d]) => [id, d.answer]));
    try {
      if (pending.length === 0 && dirty.size === 0) store.removeItem(mirrorKey(candidateId));
      else store.setItem(mirrorKey(candidateId), JSON.stringify({ events: pending, answers }));
    } catch {
      // Full. The answers matter more than the record of them.
      try {
        store.setItem(mirrorKey(candidateId), JSON.stringify({ events: [], answers }));
      } catch { /* The server copy is still being tried. */ }
    }
  }
  function mirrorSoon() {
    mirrorTimer ??= setTimeout(mirror, TIMING.mirrorMs);
  }
  function forget() {
    pending = [];
    dirty.clear();
    mirror();
    try {
      store?.removeItem(seqKey(candidateId));
    } catch { /* Nothing to forget. */ }
  }

  /** The next seq, past any that another tab of this browser has used. */
  function nextSeq(): number {
    try {
      seq = Math.max(seq, Number(store?.getItem(seqKey(candidateId))) || 0) + 1;
      store?.setItem(seqKey(candidateId), String(seq));
    } catch {
      seq = Math.max(seq, pending.at(-1)?.seq ?? 0) + 1;
    }
    return seq;
  }

  // ── when to send ─────────────────────────────────────────────────────────

  /** Send within `ms`; an earlier time already set stands. */
  function arm(ms: number, force = false) {
    if (!running || status.left || handingIn || (failures > 0 && !force)) return;
    const at = Date.now() + ms;
    if (timer !== undefined && at >= due) return;
    disarm();
    due = at;
    timer = setTimeout(() => {
      disarm();
      void run();
    }, ms);
  }
  function disarm() {
    clearTimeout(timer);
    timer = undefined;
    due = Infinity;
  }
  function armNext(more = false) {
    if (failures > 0) arm(TIMING.retryMs[Math.min(failures, TIMING.retryMs.length) - 1], true);
    else if (more) arm(0);
    else arm(dirty.size > 0 ? TIMING.changeMs : pending.length > 0 ? TIMING.eventMs : TIMING.idleMs);
  }

  // ── sending ──────────────────────────────────────────────────────────────

  function take(maxBytes: number, maxEvents: number): Batch {
    const batch: Batch = { answers: new Map(), events: [], more: false };
    let size = 100;
    // In an ordinary call the first thing always goes, however big, or it
    // would hold up the queue for good.
    const fits = (n: number) =>
      size + n <= maxBytes || (maxBytes === BODY_BYTES && batch.answers.size === 0 && batch.events.length === 0);
    for (const [id, d] of dirty) {
      const n = bytes([id, d.answer]);
      if (!fits(n)) {
        batch.more = true;
        continue;
      }
      size += n;
      batch.answers.set(id, d);
    }
    for (const e of pending) {
      const n = bytes(e);
      if (batch.events.length >= maxEvents || !fits(n)) {
        batch.more = true;
        break;
      }
      size += n;
      batch.events.push(e);
    }
    return batch;
  }

  /** One call, start to finish. True when the server took it and the exam goes on, or it was the hand-in. */
  async function exchange(batch: Batch, opts: { keepalive?: boolean; handIn?: SitEvent } = {}): Promise<boolean> {
    const call: Call = { overlapped: live.size > 0, done: Promise.resolve() };
    for (const other of live) other.overlapped = true;
    live.add(call);

    const events = opts.handIn ? [...batch.events, opts.handIn] : batch.events;
    const body = {
      ...(batch.answers.size > 0 ? { answers: Object.fromEntries([...batch.answers].map(([id, d]) => [id, d.answer])) } : null),
      ...(events.length > 0 ? { events } : null),
      ...(opts.handIn ? { handIn: true } : null),
    };
    const abort = new AbortController();
    let giveUp: ReturnType<typeof setTimeout> | undefined;
    const result = Promise.race([
      // Inside a then, so a send that throws at once is a rejection like any other.
      Promise.resolve().then(() => send(body, { signal: abort.signal, ...(opts.keepalive ? { keepalive: true } : null) })),
      new Promise<never>((_, reject) => {
        giveUp = setTimeout(() => {
          abort.abort();
          reject(new Error("timeout"));
        }, TIMING.timeoutMs);
      }),
    ]).catch(() => null);
    call.done = result;
    const reply = await result;
    clearTimeout(giveUp);
    live.delete(call);

    if (status.left) return false;
    if (reply === "gone") return leave();
    if (!reply?.ok) {
      failures++;
      report();
      return false;
    }
    failures = 0;
    seq = Math.max(seq, reply.lastSeq);
    if (reply.candidate === "handed_in") {
      forget();
      leave();
      return true;
    }
    // Closed or locked: the server kept none of this call. It stays on this
    // device, so it is sent if the teacher opens the exam again.
    if (reply.state !== "open" || reply.candidate !== "sitting") return leave();

    // The server may have thrown away an event it could not read. It will not
    // want it next time either, so what was sent is done with.
    const sent = new Set(batch.events.map((e) => e.seq));
    pending = pending.filter((e) => !sent.has(e.seq));
    // When two calls were out at once the older may have been saved last, so
    // the answers go again.
    if (!call.overlapped) {
      for (const [id, d] of batch.answers) if (dirty.get(id)?.version === d.version) dirty.delete(id);
    }
    mirror();
    report();
    return true;
  }

  function leave(): false {
    disarm();
    mirror();
    report({ left: true });
    return false;
  }

  async function run() {
    if (!running || status.left || handingIn || live.size > 0) return;
    disarm();
    const batch = take(BODY_BYTES, LIMITS.eventsPerSync);
    const ok = await exchange(batch);
    armNext(ok && batch.more);
  }

  function record(type: SitEventType, item: string | null = null, data: Record<string, unknown> = {}) {
    if (status.left) return;
    pending.push({ seq: nextSeq(), t: Date.now(), item, type, data });
    mirrorSoon();
    arm(TIMING.eventMs);
  }

  function change(item: string, answer: Answer) {
    dirty.set(item, { answer, version: ++version });
    mirrorSoon();
    report();
    arm(TIMING.changeMs);
  }

  return {
    initial,

    /** Begin sending. The page was reloaded, unless Start was pressed in it. */
    start() {
      if (running) return;
      running = true;
      if (!wasStartedHere(candidateId)) record("resume");
      armNext();
    },
    stop() {
      running = false;
      disarm();
      mirror();
    },

    status: () => status,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },

    record,

    /**
     * The box now holds `next`. Called on every `input`, and again when the
     * box is left and before handing in, with what is in it: when nothing
     * changed that does nothing, and when something changed the box without an
     * `input` event the difference is recorded then.
     */
    edit(item: string, next: string, inputType: string) {
      if (status.left) return;
      const prev = texts.get(item) ?? "";
      if (prev === next) return;
      const d = diffEdit(prev, next);
      const now = applyEdit(prev, d);
      record("edit", item, { ...d, inputType });
      // Cannot happen while diffEdit keeps its word; if it ever does not, the
      // record is put right here and not left to drift.
      if (now !== next) record("edit", item, { pos: 0, del: now, ins: next, inputType: "" });
      texts.set(item, next);
      change(item, { text: next });
    },

    choose(item: string, choices: number[]) {
      if (status.left) return;
      record("choice", item, { choices });
      change(item, { choices });
    },

    /** The connection is back: do not wait out the retry. */
    retryNow() {
      if (failures > 0) arm(0, true);
    },

    /**
     * The page is being hidden or closed. This goes even if another call is
     * out, because that one may be cut off with the page. Whatever does not
     * fit, or does not arrive, is in localStorage.
     */
    flushKeepalive() {
      mirror();
      if (!running || status.left || handingIn || keptAt === seq) return;
      const batch = take(KEEPALIVE_BYTES, LIMITS.eventsPerSync);
      if (batch.answers.size === 0 && batch.events.length === 0) return;
      keptAt = seq;
      void exchange(batch, { keepalive: true }).then((ok) => {
        keptAt = null;
        armNext(ok && batch.more);
      });
    },

    /** Send everything, then hand in. False when it did not go through; nothing is lost and it can be tried again. */
    async handIn(): Promise<boolean> {
      if (status.left || handingIn) return false;
      handingIn = true;
      disarm();
      report();
      let done = false;
      try {
        while (live.size > 0) await Promise.all([...live].map((c) => c.done.then(() => undefined)));
        let batch = take(BODY_BYTES, LIMITS.eventsPerSync - 1);
        while (batch.more) {
          if (!(await exchange(batch))) return false;
          batch = take(BODY_BYTES, LIMITS.eventsPerSync - 1);
        }
        // Not put in the queue: if this call fails the student goes on
        // writing, and has not handed in.
        const handin: SitEvent = { seq: nextSeq(), t: Date.now(), item: null, type: "handin", data: {} };
        done = (await exchange(batch, { handIn: handin })) && status.left;
        return done;
      } finally {
        handingIn = false;
        if (!done && !status.left) {
          report();
          armNext();
        }
      }
    },
  };
}
