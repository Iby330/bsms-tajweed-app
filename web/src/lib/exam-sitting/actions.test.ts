import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/supabase/server", () => ({ currentProfile: vi.fn(), supabaseServer: vi.fn() }));
vi.mock("@/lib/exam-builder/queries", () => ({ loadPaper: vi.fn() }));

import { loadPaper } from "@/lib/exam-builder/queries";
import { currentProfile, supabaseServer } from "@/lib/supabase/server";
import {
  addCandidate, closeNow, createSitting, deleteSitting, letBackIn, openNow, pulseSitting, refreshSnapshot, releaseScores,
  removeCandidate, reopen, setMark, setOpensAt, withdrawScores,
} from "./actions";

type Call = { table: string; op: string; args: unknown[]; filters: unknown[][] };
type Reply = { data?: unknown; error?: { message: string; code?: string } | null };

function fakeDb(respond: (c: Call) => Reply) {
  const calls: Call[] = [];
  const builder = (c: Call) => {
    const b: Record<string, unknown> = {};
    for (const op of ["select", "insert", "update", "delete"]) {
      b[op] = (...a: unknown[]) => {
        if (op !== "select" || c.op === "select") { c.op = op; c.args = a; }
        return b;
      };
    }
    for (const f of ["eq", "is", "not", "gt", "order", "range", "limit", "maybeSingle", "single"]) {
      b[f] = (...a: unknown[]) => { c.filters.push([f, ...a]); return b; };
    }
    b.then = (res: (v: unknown) => unknown, rej: (e: unknown) => unknown) => {
      calls.push(c);
      const r = respond(c);
      return Promise.resolve({ data: r.data ?? null, error: r.error ?? null }).then(res, rej);
    };
    return b;
  };
  const from = (table: string) => builder({ table, op: "select", args: [], filters: [] });
  const rpc = async (name: string, args: unknown) => {
    const c: Call = { table: name, op: "rpc", args: [args], filters: [] };
    calls.push(c);
    return { data: null, error: null, ...respond(c) };
  };
  return { db: { from, rpc }, calls };
}

const ME = "11111111-1111-4111-8111-111111111111";
const PAPER = "22222222-2222-4222-8222-222222222222";
const SITTING = "33333333-3333-4333-8333-333333333333";
const STUDENT = "44444444-4444-4444-8444-444444444444";
const Q = "55555555-5555-4555-8555-555555555555";
const NOW = new Date("2026-12-28T18:00:00.000Z");
const GONE = "That online exam isn't there any more, or it isn't yours.";

function as(profile: object | null, respond: (c: Call) => Reply = () => ({})) {
  vi.mocked(currentProfile).mockResolvedValue(profile as never);
  const fake = fakeDb(respond);
  vi.mocked(supabaseServer).mockResolvedValue(fake.db as never);
  return fake.calls;
}
const TEACHER = { id: ME, role: "teacher" };
const writes = (calls: Call[]) => calls.filter((c) => c.op !== "select");
/** A sitting that exists, with or without a student who has started. */
const world = ({ started = false, paperId = PAPER as string | null } = {}) => (c: Call): Reply => {
  if (c.table === "exam_sitting_candidates" && c.op === "select") return { data: started ? [{ id: STUDENT }] : [] };
  if (c.table === "exam_sittings" && c.op === "select") return { data: { paper_id: paperId } };
  return { data: [{ id: SITTING }] };
};

function paper(over: { name?: string; items?: object[] } = {}) {
  vi.mocked(loadPaper).mockResolvedValue({
    paper: { id: PAPER, name: over.name ?? "", title: "End of Term 1 Exam", date_label: "", duration_label: "", notes: [], code: "EOT1", season: "26/27" },
    sections: [{ id: "s1", paper_id: PAPER, position: 1, title: "Section A", kind: "questions", practical: null }],
    items: over.items ?? [{ id: Q, section_id: "s1", position: 1, kind: "short", marks: 1, imageUrls: { a: "signed" } }],
    bankUsedIn: {},
  } as never);
}

beforeEach(() => {
  vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
  vi.mocked(loadPaper).mockReset();
});
afterEach(() => { vi.useRealTimers(); vi.clearAllMocks(); });

describe("who may", () => {
  it("refuses anyone but a teacher, and ids that are not ids, without a write", async () => {
    const calls = as({ id: ME, role: "student" });
    const all = [
      createSitting(PAPER), setOpensAt(SITTING, null), openNow(SITTING), closeNow(SITTING), reopen(SITTING), refreshSnapshot(SITTING),
      deleteSitting(SITTING), pulseSitting(SITTING), addCandidate(SITTING, "Ali"), removeCandidate(STUDENT), letBackIn(STUDENT),
      releaseScores(SITTING), withdrawScores(SITTING), setMark(STUDENT, Q, 1),
    ];
    for (const res of await Promise.all(all)) expect(res).toEqual({ ok: false, error: "Teachers only." });
    for (const res of await Promise.all([createSitting("x"), openNow("x"), addCandidate("x", "Ali"), letBackIn("x"), setMark("x", Q, 1), setMark(STUDENT, "x", 1)])) expect(res.ok).toBe(false);
    expect(calls).toHaveLength(0);
  });

  it("says a sitting is not there when row level security hides it", async () => {
    as(TEACHER, () => ({ data: [] }));
    for (const act of [openNow, closeNow, reopen, deleteSitting, withdrawScores]) await expect(act(SITTING)).resolves.toEqual({ ok: false, error: GONE });
  });
});

describe("createSitting", () => {
  it("freezes the paper as the caller's own, without signed picture links", async () => {
    paper({ name: " Advanced " });
    const calls = as(TEACHER, () => ({ data: { id: SITTING } }));
    await expect(createSitting(PAPER)).resolves.toEqual({ ok: true, id: SITTING });
    const row = calls[0].args[0] as { snapshot: { items: object[] } };
    expect(row).toMatchObject({ paper_id: PAPER, created_by: ME, title: "Advanced" });
    expect(row.snapshot.items[0]).not.toHaveProperty("imageUrls");
  });

  it("uses the printed title when the paper has no name", async () => {
    paper();
    const calls = as(TEACHER, () => ({ data: { id: SITTING } }));
    await createSitting(PAPER);
    expect(calls[0].args[0]).toMatchObject({ title: "End of Term 1 Exam" });
  });

  it("refuses a paper that is gone or has no questions", async () => {
    const calls = as(TEACHER);
    vi.mocked(loadPaper).mockResolvedValue(null);
    expect((await createSitting(PAPER)).ok).toBe(false);
    paper({ items: [] });
    await expect(createSitting(PAPER)).resolves.toEqual({ ok: false, error: "This paper has no questions a student can answer online yet." });
    expect(calls).toHaveLength(0);
  });
});

describe("opening and closing", () => {
  it("uses the server's clock", async () => {
    const calls = as(TEACHER, world());
    await openNow(SITTING);
    await closeNow(SITTING);
    await reopen(SITTING);
    const at = NOW.toISOString();
    expect(calls.map((c) => c.args[0])).toEqual([
      { opens_at: at, closed_at: null, released_at: null, updated_at: at },
      { closed_at: at, updated_at: at },
      { closed_at: null, released_at: null, updated_at: at },
    ]);
  });

  it("sets a time to come, or clears it", async () => {
    const calls = as(TEACHER, world());
    await expect(setOpensAt(SITTING, "2026-12-29T18:00:00Z")).resolves.toEqual({ ok: true });
    await expect(setOpensAt(SITTING, null)).resolves.toEqual({ ok: true });
    expect(writes(calls).map((c) => (c.args[0] as { opens_at: unknown }).opens_at)).toEqual(["2026-12-29T18:00:00.000Z", null]);
  });

  it("refuses a time that has passed, nonsense, and any time once a student has started", async () => {
    const calls = as(TEACHER, world({ started: true }));
    expect((await setOpensAt(SITTING, "2026-12-28T17:59:00Z")).ok).toBe(false);
    expect((await setOpensAt(SITTING, "soon")).ok).toBe(false);
    await expect(setOpensAt(SITTING, "2026-12-29T18:00:00Z")).resolves.toMatchObject({ ok: false, error: expect.stringContaining("already started") });
    expect(writes(calls)).toHaveLength(0);
  });
});

describe("releasing scores", () => {
  it("releases only a closed exam, by a condition in the update itself, and takes them back", async () => {
    const calls = as(TEACHER, world());
    await expect(releaseScores(SITTING)).resolves.toEqual({ ok: true });
    await expect(withdrawScores(SITTING)).resolves.toEqual({ ok: true });
    expect(calls.map((c) => (c.args[0] as { released_at: unknown }).released_at)).toEqual([NOW.toISOString(), null]);
    expect(calls[0].filters).toContainEqual(["not", "closed_at", "is", null]);
  });

  it("says why not", async () => {
    as(TEACHER, (c) => ({ data: c.op === "update" ? [] : { id: SITTING } }));
    await expect(releaseScores(SITTING)).resolves.toEqual({ ok: false, error: "Close the exam before you release the scores." });
    as(TEACHER, (c) => ({ data: c.op === "update" ? [] : null }));
    await expect(releaseScores(SITTING)).resolves.toEqual({ ok: false, error: GONE });
  });
});

describe("setMark", () => {
  const MCQ = "66666666-6666-4666-8666-666666666666";
  const TABLE = "77777777-7777-4777-8777-777777777777";
  const AYAH = "88888888-8888-4888-8888-888888888888";
  const it_ = (id: string, section_id: string, kind: string, marks: number) =>
    ({ id, section_id, position: 1, kind, marks, prompt: "", prompt_images: [], prompt_quran: null, options: [{ text: "a", correct: true }], select_many: false, answer: null, answer_lines: 0 });
  const snapshot = {
    paper: {},
    sections: [
      { id: "a", position: 1, title: "Section A", kind: "questions", practical: null },
      { id: "b", position: 2, title: "Practical: recitation", kind: "questions", practical: null },
      { id: TABLE, position: 3, title: "Hifdh", kind: "practical", practical: { rows: 3, marks: 9, columns: ["Fluency"] } },
    ],
    items: [it_(Q, "a", "short", 2), it_(MCQ, "a", "mcq", 1), it_(AYAH, "b", "short", 1)],
  };
  const exam = (c: Call): Reply => {
    if (c.op === "rpc") return { data: STUDENT };
    return { data: c.table === "exam_sittings" ? { snapshot } : { sitting_id: SITTING } };
  };

  it("sends one mark to be merged by the database, and nothing else", async () => {
    const calls = as(TEACHER, exam);
    for (const [id, marks] of [[Q, 1.5], [Q, 0], [Q, null], [AYAH, 1], [TABLE, 9]] as const) {
      await expect(setMark(STUDENT, id, marks)).resolves.toEqual({ ok: true });
    }
    expect(writes(calls).map((c) => [c.table, c.args[0]])).toEqual(
      [[Q, 1.5], [Q, 0], [Q, null], [AYAH, 1], [TABLE, 9]].map(([p_item, p_marks]) => ["exam_sitting_set_mark", { p_candidate: STUDENT, p_item, p_marks }]),
    );
  });

  it("refuses a mark that does not fit, multiple choice, and a question that is not on the paper", async () => {
    const calls = as(TEACHER, exam);
    for (const bad of [2.5, -1, 0.25, NaN, "1" as never, undefined as never]) {
      await expect(setMark(STUDENT, Q, bad)).resolves.toEqual({ ok: false, error: "Use 0 to 2, in whole or half marks." });
    }
    await expect(setMark(STUDENT, MCQ, 1)).resolves.toEqual({ ok: false, error: "Multiple choice is marked for you." });
    await expect(setMark(STUDENT, PAPER, 1)).resolves.toEqual({ ok: false, error: "That question isn't on this exam." });
    expect(writes(calls)).toHaveLength(0);
  });

  it("changes nothing for a student who is not the caller's", async () => {
    const calls = as(TEACHER);
    await expect(setMark(STUDENT, Q, 1)).resolves.toMatchObject({ ok: false });
    expect(writes(calls)).toHaveLength(0);
    as(TEACHER, (c) => (c.op === "rpc" ? { data: null } : exam(c)));
    await expect(setMark(STUDENT, Q, 1)).resolves.toMatchObject({ ok: false });
  });
});

describe("refreshSnapshot", () => {
  it("copies the paper again and counts its questions", async () => {
    paper();
    const calls = as(TEACHER, world());
    await expect(refreshSnapshot(SITTING)).resolves.toEqual({ ok: true, questions: 1 });
    expect(writes(calls)).toHaveLength(1);
  });

  it("refuses once a student has started, or when the paper is deleted", async () => {
    paper();
    const calls = as(TEACHER, world({ started: true }));
    expect((await refreshSnapshot(SITTING)).ok).toBe(false);
    expect(writes(calls)).toHaveLength(0);
    as(TEACHER, world({ paperId: null }));
    await expect(refreshSnapshot(SITTING)).resolves.toEqual({ ok: false, error: "The paper this was copied from has been deleted." });
  });
});

describe("students", () => {
  it("adds a student by a tidied name, each with their own token", async () => {
    const calls = as(TEACHER, () => ({ data: { id: STUDENT } }));
    await addCandidate(SITTING, "  Aisha \n  Khan ");
    await addCandidate(SITTING, "Aisha Khan");
    const [a, b] = calls.map((c) => c.args[0] as { name: string; token: string });
    expect(a.name).toBe("Aisha Khan");
    expect(a.token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(b.token).not.toBe(a.token);
  });

  it("refuses an empty or overlong name", async () => {
    const calls = as(TEACHER);
    for (const name of ["", "   ", "x".repeat(81), 7 as never]) expect((await addCandidate(SITTING, name)).ok).toBe(false);
    expect(calls).toHaveLength(0);
  });

  it("removes only a student who has not started, and says why not otherwise", async () => {
    const calls = as(TEACHER, (c) => ({ data: c.op === "delete" ? [] : { id: STUDENT } }));
    await expect(removeCandidate(STUDENT)).resolves.toMatchObject({ ok: false, error: expect.stringContaining("already started") });
    expect(calls[0].filters).toContainEqual(["is", "started_at", null]);
    as(TEACHER, (c) => ({ data: c.op === "delete" ? [] : null }));
    await expect(removeCandidate(STUDENT)).resolves.toEqual({ ok: false, error: "That student isn't on this exam any more." });
    as(TEACHER, () => ({ data: [{ id: STUDENT }] }));
    await expect(removeCandidate(STUDENT)).resolves.toEqual({ ok: true });
  });

  it("lets a handed-in student back in", async () => {
    const calls = as(TEACHER, () => ({ data: [{ id: STUDENT }] }));
    await expect(letBackIn(STUDENT)).resolves.toEqual({ ok: true });
    expect(calls[0].args[0]).toEqual({ submitted_at: null });
  });
});

describe("pulseSitting", () => {
  it("reads past the 1,000 row cap, then only what is new, and does not count an answer ahead of its record", async () => {
    const PULSED = {
      paper: {}, sections: [{ id: "s1", position: 1, title: "A", kind: "questions", practical: null }],
      items: [{ id: Q, section_id: "s1", position: 1, kind: "short", marks: 2, prompt: "", prompt_images: [], prompt_quran: null, options: null, select_many: false, answer: "SECRET", answer_lines: 1 }],
    };
    const PASTE = "x".repeat(25);
    const row = (seq: number, type: string, data: object) => ({ seq, item_id: Q, type, data, client_at: "2026-12-28T17:00:00Z" });
    const log = Array.from({ length: 1200 }, (_, i) => row(i + 1, "focus", {}));
    log.push(row(1201, "paste", { text: PASTE, len: 25 }));
    const calls = as(TEACHER, (c) => {
      if (c.table === "exam_sittings") return { data: { id: SITTING, title: "T", opens_at: "2026-12-28T17:00:00Z", closed_at: null, released_at: null, paper_id: PAPER, snapshot: PULSED } };
      if (c.table === "exam_sitting_candidates") {
        return { data: [{ id: STUDENT, name: "Ali", token: "t", started_at: "2026-12-28T17:00:00Z", submitted_at: null, last_seen_at: null, answers: { [Q]: { text: "ahead of its record" } }, marks: { [Q]: 1.5 } }] };
      }
      const after = c.filters.find((f) => f[0] === "gt")![2] as number;
      const [, from, to] = c.filters.find((f) => f[0] === "range") as [string, number, number];
      return { data: log.filter((e) => e.seq > after).slice(from, to + 1) };
    });
    const first = await pulseSitting(SITTING);
    expect(JSON.stringify(first)).not.toContain("SECRET");
    expect(first).toMatchObject({ ok: true, live: { state: "open", now: NOW.getTime(), candidates: [{ state: "sitting", answered: 1, flagCount: 1, score: { awarded: 1.5, available: 2, unmarked: 0 } }] } });
    expect(calls.filter((c) => c.table === "exam_sitting_events")).toHaveLength(2);

    calls.length = 0;
    log.push(row(1202, "paste", { text: PASTE, len: 25 }));
    expect(await pulseSitting(SITTING)).toMatchObject({ live: { candidates: [{ flagCount: 2 }] } });
    const again = calls.filter((c) => c.table === "exam_sitting_events");
    expect(again).toHaveLength(1);
    expect(again[0].filters).toContainEqual(["gt", "seq", 1201]);
  });
});
