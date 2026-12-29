import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/supabase/admin", () => ({ supabaseAdmin: vi.fn() }));

import { supabaseAdmin } from "@/lib/supabase/admin";
import { candidateByToken, markingOf, signSittingImages, syncCandidate } from "./public";

const TOKEN = "t".repeat(43);
const NOW = new Date("2026-12-29T18:30:00.000Z");

const RELEASED = "2026-12-31T09:09:09+00:00";

type Call = { table: string; op: string; args: unknown[]; filters: unknown[][] };
type Reply = { data?: unknown; error?: { message: string } | null };

/** Records each query; `fail` names the ones that should come back an error, as "table op key". */
function fakeDb({ candidate = {}, sitting = {}, lastSeq = 0, fail = [] as string[] } = {}) {
  const calls: Call[] = [];
  const rows: Record<string, unknown> = {
    exam_sitting_candidates: {
      id: "c1", sitting_id: "s1", name: "Amina", token: TOKEN, started_at: "2026-12-29T18:00:00Z", submitted_at: null,
      last_seen_at: null, answers: { w: { text: "old" }, w2: { text: "kept" } }, user_agent: null, active_page: null, created_at: "", marks: { w: 77.5 }, ...candidate,
    },
    exam_sittings: {
      id: "s1", opens_at: "2026-12-29T18:00:00+00:00", closed_at: null, title: "Exam", released_at: RELEASED, ...sitting,
      snapshot: {
        paper: { title: "Exam", date_label: "", duration_label: "", notes: [], code: "", season: "" },
        sections: [{ id: "a", title: "A", kind: "questions", position: 1, practical: null }],
        items: ["w", "w2"].map((id, i) => ({
          id, section_id: "a", position: i, kind: "short", prompt: "", prompt_images: [], prompt_quran: null,
          options: null, select_many: false, marks: 1, answer_lines: 2, answer: "SECRET",
        })),
      },
    },
  };
  const reply = (c: Call): Reply => {
    if (fail.includes(`${c.table} ${c.op} ${Object.keys((c.args[0] ?? {}) as object)[0]}`)) return { error: { message: "no" } };
    if (c.op !== "select") return {};
    return { data: c.table === "exam_sitting_events" ? (lastSeq ? [{ seq: lastSeq }] : []) : rows[c.table] };
  };
  const from = (table: string) => {
    const c: Call = { table, op: "select", args: [], filters: [] };
    const b: Record<string, unknown> = {};
    for (const op of ["select", "update", "upsert"]) b[op] = (...a: unknown[]) => { c.op = op; c.args = a; return b; };
    for (const f of ["eq", "is", "order", "limit", "maybeSingle"]) b[f] = (...a: unknown[]) => { c.filters.push([f, ...a]); return b; };
    b.then = (res: (v: unknown) => unknown) => {
      calls.push(c);
      return Promise.resolve({ data: null, error: null, ...reply(c) }).then(res);
    };
    return b;
  };
  const rpc = async (name: string, args: unknown) => {
    const c: Call = { table: name, op: "rpc", args: [args], filters: [] };
    calls.push(c);
    return { data: null, error: null, ...reply(c) };
  };
  vi.mocked(supabaseAdmin).mockReturnValue({ from, rpc } as never);
  const writes = () => calls.filter((c) => c.op !== "select");
  const patches = () => writes().filter((c) => c.op === "update").map((c) => Object.keys(c.args[0] as object).join());
  return { calls, writes, patches };
}

const sync = (body: unknown) => syncCandidate(TOKEN, body, { userAgent: "UA" });
const typed = { seq: 4, t: NOW.getTime(), item: "w", type: "edit", data: { pos: 0, del: "", ins: "x", inputType: "insertText" } };

beforeEach(() => {
  vi.useFakeTimers({ now: NOW });
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("candidateByToken", () => {
  it("does not ask the database about something that is not a token", async () => {
    const db = fakeDb();
    expect(await candidateByToken("../etc")).toBeNull();
    expect(db.calls).toHaveLength(0);
  });

  it("throws when the database fails, so a blip is not a 404", async () => {
    fakeDb({ fail: ["exam_sitting_candidates select 0"] });
    await expect(candidateByToken(TOKEN)).rejects.toBeTruthy();
  });
});

describe("syncCandidate", () => {
  it("answers a poll with the state, and notes that the student was seen", async () => {
    const db = fakeDb({ lastSeq: 7 });
    expect(await sync({})).toEqual({
      ok: true, state: "open", candidate: "sitting", lastSeq: 7, now: NOW.getTime(), opensAt: "2026-12-29T18:00:00+00:00",
    });
    expect(db.writes().map((c) => c.args[0])).toEqual([{ last_seen_at: NOW.toISOString(), user_agent: "UA" }]);
  });

  it("keeps the first user agent", async () => {
    const db = fakeDb({ candidate: { user_agent: "first" } });
    await sync({});
    expect(db.patches()).toEqual(["last_seen_at"]);
  });

  it("hands the database only the answers sent, clears included, to merge in one statement", async () => {
    const db = fakeDb();
    await sync({ answers: { w: { text: "" } } });
    expect(db.writes().filter((c) => c.op === "rpc").map((c) => [c.table, c.args[0]]))
      .toEqual([["exam_sitting_save", { p_candidate: "c1", p_answers: { w: { text: "" } } }]]);
    expect(db.patches().join()).not.toContain("answers");
  });

  it("makes the page that claims the active one, and says what seq to go on from", async () => {
    const db = fakeDb({ candidate: { active_page: "page-aaaa", user_agent: "UA" }, lastSeq: 7 });
    const reply = await sync({ page: "page-bbbb", claim: true });
    expect(reply).toMatchObject({ ok: true, lastSeq: 7 });
    expect(reply).not.toHaveProperty("superseded");
    expect(db.writes().map((c) => c.args[0])).toEqual([{ last_seen_at: NOW.toISOString(), active_page: "page-bbbb" }]);
  });

  it("writes nothing from a page that is not the active one, and tells it so", async () => {
    const db = fakeDb({ candidate: { active_page: "page-bbbb", user_agent: "UA" } });
    expect(await sync({ page: "page-aaaa", answers: { w: { text: "stale" } }, events: [typed], handIn: true }))
      .toMatchObject({ ok: true, candidate: "sitting", superseded: true });
    expect(db.writes().map((c) => c.args[0])).toEqual([{ last_seen_at: NOW.toISOString() }]);
  });

  it("writes events so that a repeat is harmless", async () => {
    const db = fakeDb();
    await sync({ events: [typed] });
    const c = db.writes().find((x) => x.op === "upsert")!;
    expect(c.args).toEqual([
      [{ candidate_id: "c1", seq: 4, item_id: "w", type: "edit", data: typed.data, client_at: NOW.toISOString() }],
      { onConflict: "candidate_id,seq", ignoreDuplicates: true },
    ]);
  });

  it("starts only a candidate who has not started", async () => {
    const db = fakeDb({ candidate: { started_at: null } });
    expect(await sync({ start: true })).toMatchObject({ candidate: "sitting" });
    const c = db.writes().find((x) => "started_at" in (x.args[0] as object))!;
    expect(c.filters).toContainEqual(["is", "started_at", null]);
  });

  it("hands in last, after the answers and the record", async () => {
    const db = fakeDb();
    expect(await sync({ answers: { w: { text: "n" } }, events: [typed], handIn: true })).toMatchObject({ candidate: "handed_in" });
    expect(db.writes().map((c) => (c.op === "upsert" ? "events" : c.op === "rpc" ? "answers" : Object.keys(c.args[0] as object)[0])))
      .toEqual(["last_seen_at", "answers", "events", "submitted_at"]);
  });

  it("does not hand in when the record could not be saved", async () => {
    const db = fakeDb({ fail: ["exam_sitting_events upsert 0"] });
    expect(await sync({ answers: { w: { text: "n" } }, events: [typed], handIn: true })).toMatchObject({ ok: false });
    expect(db.writes().map((c) => c.op)).toContain("rpc");
    expect(db.patches()).not.toContain("submitted_at");
  });

  it("saves nothing once closed", async () => {
    const db = fakeDb({ sitting: { closed_at: "2026-12-29T18:20:00Z" } });
    expect(await sync({ answers: { w: { text: "n" } }, events: [typed], handIn: true })).toMatchObject({ state: "closed", candidate: "sitting" });
    expect(db.patches()).toEqual(["last_seen_at,user_agent"]);
  });
});

describe("marks", () => {
  const selected = (db: ReturnType<typeof fakeDb>) => db.calls.filter((c) => c.op === "select").map((c) => String(c.args[0]));

  it("are never asked for on the way in from a token", async () => {
    const db = fakeDb();
    await candidateByToken(TOKEN);
    expect(selected(db)).toHaveLength(2);
    for (const columns of selected(db)) expect(columns).not.toMatch(/\*|marks|released/);
  });

  it.each([
    ["a poll", {}, {}], ["a save and hand-in", {}, { answers: { w: { text: "n" } }, events: [typed], handIn: true }],
    ["a poll once closed and released", { closed_at: "2026-12-29T18:20:00Z" }, {}],
  ])("are not in the reply to %s", async (_, sitting, body) => {
    const db = fakeDb({ sitting });
    const reply = await sync(body);
    expect(Object.keys(reply!).sort()).toEqual(["candidate", "lastSeq", "now", "ok", "opensAt", "state"]);
    expect(JSON.stringify(reply)).not.toMatch(/77\.5|2026-12-31|marks|released/);
    for (const columns of selected(db)) expect(columns).not.toMatch(/\*|marks|released/);
  });

  it("are not read before they are released", async () => {
    const db = fakeDb({ sitting: { released_at: null } });
    expect(await markingOf("s1", "c1")).toEqual({ marks: {}, releasedAt: null });
    expect(db.calls.map((c) => c.table)).toEqual(["exam_sittings"]);
    fakeDb();
    expect(await markingOf("s1", "c1")).toEqual({ marks: { w: 77.5 }, releasedAt: RELEASED });
  });
});

describe("signSittingImages", () => {
  it("signs each path once for six hours and leaves out the ones that fail", async () => {
    const createSignedUrls = vi.fn().mockResolvedValue({
      data: [{ path: "a", signedUrl: "https://s/a", error: null }, { path: "b", signedUrl: "", error: "missing" }], error: null,
    });
    const from = vi.fn(() => ({ createSignedUrls }));
    vi.mocked(supabaseAdmin).mockReturnValue({ storage: { from } } as never);
    expect(await signSittingImages(["a", "a", "b"])).toEqual({ a: "https://s/a" });
    expect(from).toHaveBeenCalledWith("exam-questions");
    expect(createSignedUrls).toHaveBeenCalledWith(["a", "b"], 21_600);
  });
});
