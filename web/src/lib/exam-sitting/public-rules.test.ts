import { describe, expect, it } from "vitest";
import type { ItemShape } from "./events";
import { clientTime, decideSync } from "./public-rules";
import type { CandidateState, SittingState } from "./types";

const items = new Map<string, ItemShape>([
  ["w", { kind: "short", optionCount: 0, selectMany: false }],
  ["m", { kind: "mcq", optionCount: 4, selectMany: true }],
]);
const ev = (seq: number, type = "focus", item: string | null = null) => ({ seq, t: 1000, item, type, data: {} });
const all = { start: true, answers: { w: { text: "hi" } }, events: [ev(1, "start")], handIn: true };
const decide = (s: SittingState, c: CandidateState, body: unknown, active: string | null = null) => decideSync(s, c, active, body, items);
const A = "page-aaaa";
const B = "page-bbbb";

describe("decideSync", () => {
  it.each([
    ["locked", "waiting"], ["locked", "sitting"], ["locked", "handed_in"],
    ["closed", "waiting"], ["closed", "sitting"], ["closed", "handed_in"],
  ] as const)("writes nothing when %s and %s, whatever is asked", (s, c) => {
    expect(decide(s, c, all)).toEqual({ start: false, claim: null, superseded: false, answers: null, events: [], handIn: false, candidate: c });
  });

  it("ignores everything before Start", () => {
    expect(decide("open", "waiting", { ...all, start: false }))
      .toEqual({ start: false, claim: null, superseded: false, answers: null, events: [], handIn: false, candidate: "waiting" });
    expect(decide("open", "waiting", { ...all, start: "true" }).start).toBe(false);
  });

  it("starts a waiting candidate, with the start event of the same call", () => {
    const d = decide("open", "waiting", { start: true, events: [ev(1, "start")] });
    expect(d).toMatchObject({ start: true, handIn: false, candidate: "sitting" });
    expect(d.events.map((e) => e.type)).toEqual(["start"]);
  });

  it("does not start twice", () => {
    expect(decide("open", "sitting", { start: true })).toMatchObject({ start: false, candidate: "sitting" });
    expect(decide("open", "handed_in", { start: true })).toMatchObject({ start: false, candidate: "handed_in" });
  });

  it("takes answers and events while sitting, and only for the paper's questions", () => {
    const d = decide("open", "sitting", {
      answers: { w: { text: "a" }, nope: { text: "b" } },
      events: [ev(1, "focus", "w"), ev(2, "focus", "nope")],
    });
    expect(d.answers).toEqual({ w: { text: "a" } });
    expect(d.events.map((e) => e.seq)).toEqual([1]);
  });

  it("keeps a real clear, and leaves out what was not sent", () => {
    expect(decide("open", "sitting", { answers: { w: { text: "" }, m: { choices: [] } } }).answers)
      .toEqual({ w: { text: "" }, m: { choices: [] } });
    expect(decide("open", "sitting", {}).answers).toBeNull();
  });

  it("hands in with the answers and events of the same call", () => {
    const d = decide("open", "sitting", { answers: { w: { text: "z" } }, events: [ev(9, "handin")], handIn: true });
    expect(d).toMatchObject({ handIn: true, candidate: "handed_in", answers: { w: { text: "z" } } });
    expect(d.events).toHaveLength(1);
  });

  it("after handing in takes only a repeated hand-in's events, and no answers", () => {
    const d = decide("open", "handed_in", { answers: { w: { text: "late" } }, events: [ev(8), ev(9, "handin"), ev(10)], handIn: true });
    expect(d).toMatchObject({ answers: null, handIn: false, candidate: "handed_in" });
    expect(d.events.map((e) => e.seq)).toEqual([8, 9]);
    expect(decide("open", "handed_in", { events: [ev(8)] }).events).toEqual([]);
  });

  it.each([null, 5, "x", []])("does nothing with a body of %j", (body) => {
    expect(decide("open", "sitting", body)).toMatchObject({ answers: null, events: [], handIn: false });
  });
});

describe("decideSync, one active page", () => {
  const work = { answers: { w: { text: "a" } }, events: [ev(3)] };

  it("gives the exam to the newest page that asks", () => {
    expect(decide("open", "sitting", { page: A, claim: true })).toMatchObject({ claim: A, superseded: false });
    expect(decide("open", "sitting", { page: B, claim: true }, A)).toMatchObject({ claim: B, superseded: false });
    expect(decide("open", "sitting", { ...work, page: B, claim: true }, A)).toMatchObject({ claim: B, answers: work.answers });
  });

  it("takes the active page's work", () => {
    const d = decide("open", "sitting", { ...work, page: A }, A);
    expect(d).toMatchObject({ claim: null, superseded: false, answers: work.answers });
    expect(d.events).toHaveLength(1);
  });

  it.each([
    ["another page", B], ["no page, from an older build", undefined], ["a page id that is not one", { a: 1 }],
  ])("refuses everything from %s, hand-in included", (_, page) => {
    expect(decide("open", "sitting", { ...work, handIn: true, page }, A))
      .toEqual({ start: false, claim: null, superseded: true, answers: null, events: [], handIn: false, candidate: "sitting" });
  });

  it("goes on taking an older build's work while no page has claimed", () => {
    expect(decide("open", "sitting", work)).toMatchObject({ superseded: false, answers: work.answers });
  });

  it("does not let a page claim before Start, after handing in, or while shut", () => {
    for (const [s, c] of [["open", "waiting"], ["open", "handed_in"], ["closed", "sitting"], ["locked", "sitting"]] as const) {
      expect(decide(s, c, { page: B, claim: true }, A)).toMatchObject({ claim: null, superseded: false, answers: null, events: [] });
    }
  });

  it("ignores a claim that names no page", () => {
    expect(decide("open", "sitting", { ...work, claim: true }, A)).toMatchObject({ claim: null, superseded: true, answers: null });
  });

  it("starts without a page, and refuses a second tab's Start once one is active", () => {
    expect(decide("open", "waiting", { start: true, events: [ev(1, "start")] })).toMatchObject({ start: true, superseded: false });
    expect(decide("open", "sitting", { start: true, events: [ev(1, "start")] }, A)).toMatchObject({ start: false, superseded: true, events: [] });
  });

  it("takes a repeated hand-in's events only from the active page", () => {
    const again = { events: [ev(8), ev(9, "handin")], handIn: true };
    expect(decide("open", "handed_in", { ...again, page: A }, A).events).toHaveLength(2);
    expect(decide("open", "handed_in", { ...again, page: B }, A)).toMatchObject({ superseded: true, events: [] });
  });
});

describe("decideSync, what the page saw", () => {
  const seen = { events: [
    { ...ev(1, "view"), data: { w: 1, h: 1, sw: 1, sh: 1, ext: false } }, { ...ev(2, "shot"), data: { how: "x" } },
    ev(3, "print"), { ...ev(4, "qcopy", "w"), data: { text: "x" } },
  ] };

  it("is taken from the active page of an open, started exam and from nowhere else", () => {
    expect(decide("open", "sitting", { ...seen, page: A }, A).events.map((e) => e.type)).toEqual(["view", "shot", "print", "qcopy"]);
    expect(decide("open", "sitting", { ...seen, page: B }, A).events).toEqual([]);
    expect(decide("open", "waiting", { ...seen, page: A }).events).toEqual([]);
    expect(decide("open", "handed_in", { ...seen, page: A }, A).events).toEqual([]);
    expect(decide("closed", "sitting", { ...seen, page: A }, A).events).toEqual([]);
    expect(decide("locked", "sitting", { ...seen, page: A }, A).events).toEqual([]);
  });
});

describe("clientTime", () => {
  const now = new Date("2026-12-29T18:00:00Z");
  it("keeps a believable time and replaces an absurd one", () => {
    expect(clientTime(now.getTime() - 60_000, now)).toBe("2026-12-29T17:59:00.000Z");
    expect(clientTime(0, now)).toBe(now.toISOString());
    expect(clientTime(now.getTime() + 2 * 86_400_000, now)).toBe(now.toISOString());
  });
});
