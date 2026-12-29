import { describe, expect, it } from "vitest";
import { replayFrames, summariseCandidate } from "./integrity";
import { answeredCount, flagCount, heldUpTo, isWriting } from "./live";
import { replaySteps, stepsToEvents } from "./replay";
import { parseAnswers, parseMarks, parseSnapshot, toSitEvents } from "./rows";
import { pageTimeline } from "./timeline";
import { trapWord } from "./trap";
import type { SitEvent, SitEventType } from "./types";

const ev = (seq: number, type: SitEventType, t: number, data: Record<string, unknown> = {}, item: string | null = null): SitEvent => ({ seq, t, item, type, data });
const edit = (seq: number, pos: number, del: string, ins: string, item = "q") => ev(seq, "edit", seq * 1000, { pos, del, ins, inputType: "insertText" }, item);

describe("pageTimeline", () => {
  it("lists starting, each time away with its length, reloads and handing in", () => {
    const events = [
      ev(1, "start", 1000), ev(2, "winblur", 5000), ev(3, "hidden", 5001), ev(4, "visible", 70_000), ev(5, "winfocus", 70_001),
      ev(6, "hidden", 80_000), ev(7, "resume", 90_000), ev(8, "handin", 95_000),
    ];
    expect(pageTimeline(events).map((m) => `${m.t} ${m.text}`)).toEqual([
      "1000 Started the exam", "5000 Left the page", "70000 Came back after 1 min 5 s",
      "80000 Left the page. The record does not show them coming back.", "90000 Opened the page again after a reload", "95000 Handed in",
    ]);
  });

  it("does not claim a return that was never recorded", () => {
    expect(pageTimeline([ev(1, "start", 1000), ev(2, "hidden", 5000)]).at(-1)!.text)
      .toBe("Left the page. The record does not show them coming back.");
  });
});

describe("pageTimeline, the page's own signs", () => {
  it("lists screenshot keys, printing, and copying that was not from one question", () => {
    const events = [
      ev(1, "shot", 1000, { how: "Print Screen key" }), ev(2, "print", 2000), ev(3, "qcopy", 3000, { text: "Section A" }),
      ev(4, "qcopy", 4000, { text: "x" }, "q"),
    ];
    expect(pageTimeline(events).map((m) => m.text)).toEqual([
      "Pressed screenshot keys (Print Screen key)", "Opened the print window", "Copied from the exam page: “Section A”",
    ]);
  });
});

describe("live counts", () => {
  it("counts answers with something in them", () => {
    expect(answeredCount({ a: { text: " \n" }, b: { text: "x" }, c: { choices: [] }, d: { choices: [0] } })).toBe(2);
  });

  it("counts the same flags as the review", () => {
    const events = [
      ev(1, "start", 0), ev(2, "paste", 1000, { text: "y".repeat(30), len: 30 }, "q"), ev(3, "hidden", 2000), ev(4, "visible", 60_000), edit(5, 0, "", "typed", "r"),
    ];
    const answers = { r: { text: "different" }, s: { text: "from nowhere" } };
    expect(flagCount(events, answers, false, { candidateId: "c" })).toBe(summariseCandidate(events, answers, ["q", "r", "s", "untouched"]).flags.length);
    expect(flagCount(events, answers, false, { candidateId: "c" })).toBe(4);
  });

  it("does not hold an answer against its record while the student is still writing", () => {
    const events = [ev(1, "paste", 1000, { text: "y".repeat(30), len: 30 }, "q"), edit(2, 0, "", "typed", "r")];
    const answers = { r: { text: "typed more" }, s: { text: "from nowhere" } };
    expect(flagCount(events, answers, true, { candidateId: "c" })).toBe(1);
    expect(flagCount(events, answers, false, { candidateId: "c" })).toBe(3);
  });

  it("leaves how an answer was typed until it is finished", () => {
    const events = Array.from({ length: 300 }, (_, i) => ev(i + 1, "edit", i * 50, { pos: i, del: "", ins: "a", inputType: "insertText" }, "q"));
    const answers = { q: { text: "a".repeat(300) } };
    expect(flagCount(events, answers, true, { candidateId: "c" })).toBe(0);
    expect(flagCount(events, answers, false, { candidateId: "c" })).toBe(2); // fast, steady
  });

  it("counts the hidden word while they write", () => {
    const word = trapWord("c", "q");
    expect(flagCount([edit(1, 0, "", word)], { q: { text: word } }, true, { candidateId: "c" })).toBe(1);
  });

  it("calls a student still writing only while the exam is open to them", () => {
    expect(isWriting("open", "sitting")).toBe(true);
    expect(isWriting("closed", "sitting")).toBe(false);
    expect(isWriting("open", "handed_in")).toBe(false);
    expect(isWriting("open", "waiting")).toBe(false);
  });

  it("asks again from the first gap", () => {
    expect(heldUpTo([])).toBe(0);
    expect(heldUpTo([edit(1, 0, "", "a"), edit(2, 0, "", "a"), edit(4, 0, "", "a")])).toBe(2);
  });
});

describe("replay rows", () => {
  it("give the same frames as the events they came from, repeats and disorder included", () => {
    const events = [edit(3, 1, "b", "c"), edit(1, 0, "", "a"), edit(2, 1, "", "b"), edit(2, 1, "", "b"), edit(4, 0, "", "z", "other")];
    const steps = replaySteps("q", events);
    expect(steps).toHaveLength(3);
    expect(replayFrames("q", stepsToEvents("q", steps))).toEqual(replayFrames("q", events));
  });
});

describe("reading rows", () => {
  it("turns event rows into events and leaves out a type it does not know", () => {
    const row = { seq: 1, item_id: "q", type: "focus", data: null, client_at: "1970-01-01T00:00:01Z" };
    expect(toSitEvents([row, { ...row, seq: 2, type: "telepathy" }])).toEqual([ev(1, "focus", 1000, {}, "q")]);
  });

  it("reads malformed json as empty", () => {
    expect(parseAnswers({ a: { text: "x" }, b: { choices: [1, "2"] }, c: 4, d: {} })).toEqual({ a: { text: "x" }, b: { choices: [1] } });
    expect(parseAnswers([])).toEqual({});
    expect(parseMarks({ a: 1.5, b: "2", c: null })).toEqual({ a: 1.5 });
    expect(parseMarks(null)).toEqual({});
    expect(parseSnapshot(null)).toEqual({ paper: { title: "", date_label: "", duration_label: "", notes: [], code: "", season: "" }, sections: [], items: [] });
  });
});
