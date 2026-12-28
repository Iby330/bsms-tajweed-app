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
const decide = (s: SittingState, c: CandidateState, body: unknown) => decideSync(s, c, body, items);

describe("decideSync", () => {
  it.each([
    ["locked", "waiting"], ["locked", "sitting"], ["locked", "handed_in"],
    ["closed", "waiting"], ["closed", "sitting"], ["closed", "handed_in"],
  ] as const)("writes nothing when %s and %s, whatever is asked", (s, c) => {
    expect(decide(s, c, all)).toEqual({ start: false, answers: null, events: [], handIn: false, candidate: c });
  });

  it("ignores everything before Start", () => {
    expect(decide("open", "waiting", { ...all, start: false }))
      .toEqual({ start: false, answers: null, events: [], handIn: false, candidate: "waiting" });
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

describe("clientTime", () => {
  const now = new Date("2026-12-29T18:00:00Z");
  it("keeps a believable time and replaces an absurd one", () => {
    expect(clientTime(now.getTime() - 60_000, now)).toBe("2026-12-29T17:59:00.000Z");
    expect(clientTime(0, now)).toBe(now.toISOString());
    expect(clientTime(now.getTime() + 2 * 86_400_000, now)).toBe(now.toISOString());
  });
});
