import { describe, expect, it } from "vitest";
import { diffEdit } from "./events";
import { awayPeriods, replayFrames, summariseCandidate, summariseItem } from "./integrity";
import type { SitEvent, SitEventType } from "./types";

/** Builds a log the way the page does: each step gives the box's new text. */
function log() {
  const events: SitEvent[] = [];
  const text: Record<string, string> = {};
  let t = 0;
  const add = (type: SitEventType, item: string | null, data: Record<string, unknown> = {}) => {
    events.push({ seq: events.length + 1, t, item, type, data });
  };
  const api = {
    events,
    text,
    at(ms: number) { t = ms; return api; },
    add(type: SitEventType, item: string | null = null, data = {}) { add(type, item, data); return api; },
    set(item: string, next: string, inputType = "insertText") {
      add("edit", item, { ...diffEdit(text[item] ?? "", next), inputType });
      text[item] = next;
      return api;
    },
    paste(item: string, pasted: string) {
      add("paste", item, { text: pasted, len: pasted.length });
      return api.set(item, (text[item] ?? "") + pasted, "insertFromPaste");
    },
  };
  return api;
}

const LONG = "Ikhfāʾ is to hide the nūn between iẓhār and idghām."; // over 40

describe("summariseItem", () => {
  it("adds up typing, pasting and deleting, and replays to the final text", () => {
    const l = log().at(1000).set("q", "Hel").at(2000).set("q", "Hello ").at(3000).paste("q", "world, pasted")
      .at(4000).set("q", "Hello world", "deleteContentBackward");
    const s = summariseItem("q", l.events, { text: "Hello world" });
    expect(s).toEqual({
      typedChars: 6, pastedChars: 13, pasteCount: 1, deletedChars: 8, editCount: 4, activeMs: 3000,
      largestInsert: 3, replayText: "Hello world", matchesRecord: true,
      pastes: [{ t: 3000, text: "world, pasted", len: 13 }],
    });
  });

  it("does not depend on the order events arrive in, or on a repeated seq", () => {
    const l = log().at(1).set("q", "a").at(2).set("q", "ab").at(3).set("q", "abc");
    const [a, b, c] = l.events;
    const s = summariseItem("q", [c, a, b, { ...b }, { ...c }], { text: "abc" });
    expect(s).toMatchObject({ replayText: "abc", editCount: 3, typedChars: 3, matchesRecord: true });
  });

  it("does not change the list it is given", () => {
    const l = log().set("q", "a").set("q", "ab");
    const reversed = [...l.events].reverse();
    summariseItem("q", reversed, undefined);
    expect(reversed.map((e) => e.seq)).toEqual([2, 1]);
  });

  it("leaves other items out", () => {
    const l = log().set("other", LONG).paste("other", LONG).set("q", "a");
    expect(summariseItem("q", l.events, { text: "a" })).toMatchObject({ typedChars: 1, pasteCount: 0, editCount: 1 });
  });

  it("leaves gaps over 60 s, and a clock that goes back, out of the active time", () => {
    const l = log().at(0).set("q", "a").at(60_000).set("q", "ab").at(120_001).set("q", "abc").at(119_000).set("q", "abcd").at(120_000).set("q", "abcde");
    expect(summariseItem("q", l.events, { text: "abcde" }).activeMs).toBe(61_000);
  });

  it("counts a drop as pasted, once", () => {
    const l = log().add("drop", "q", { text: "dropped" }).set("q", "dropped", "insertFromDrop");
    expect(summariseItem("q", l.events, { text: "dropped" })).toMatchObject({
      typedChars: 0, pastedChars: 7, pasteCount: 1, largestInsert: 0, pastes: [{ text: "dropped", len: 7 }],
    });
  });

  it("counts a paste seen only in the edit", () => {
    const l = log().at(5).set("q", "pasted", "insertFromPaste");
    expect(summariseItem("q", l.events, { text: "pasted" })).toMatchObject({ pasteCount: 1, pastes: [{ t: 5, text: "pasted", len: 6 }] });
  });

  it("matches when there is nothing to compare", () => {
    expect(summariseItem("q", [], undefined)).toMatchObject({ matchesRecord: true, replayText: "", activeMs: 0, pastes: [] });
    expect(summariseItem("q", log().add("choice", "q", { choices: [1] }).events, { choices: [1] }).matchesRecord).toBe(true);
    expect(summariseItem("q", [], { text: "" }).matchesRecord).toBe(true);
  });

  it("does not match when the saved text differs", () => {
    const l = log().set("q", "abc");
    expect(summariseItem("q", l.events, { text: "abd" }).matchesRecord).toBe(false);
    expect(summariseItem("q", l.events, undefined).matchesRecord).toBe(false);
  });

  it("survives an edit with broken data", () => {
    const l = log().add("edit", "q", {}).add("paste", "q", { text: 4 }).set("q", "a");
    expect(summariseItem("q", l.events, { text: "a" })).toMatchObject({ editCount: 1, pasteCount: 0, matchesRecord: true });
  });
});

describe("replayFrames", () => {
  it("gives the text after each edit, and what kind of step it was", () => {
    const l = log().at(1).set("q", "ab").at(2).paste("q", "XY").at(3).set("q", "ab", "deleteContentBackward")
      .at(4).set("q", "abXY", "historyUndo").at(5).set("q", "abXYق😀");
    expect(replayFrames("q", l.events)).toEqual([
      { t: 1, text: "ab", kind: "type", ins: "ab", del: "" },
      { t: 2, text: "abXY", kind: "paste", ins: "XY", del: "" },
      { t: 3, text: "ab", kind: "delete", ins: "", del: "XY" },
      { t: 4, text: "abXY", kind: "other", ins: "XY", del: "" },
      { t: 5, text: "abXYق😀", kind: "type", ins: "ق😀", del: "" },
    ]);
  });

  it("is empty without edits", () => {
    expect(replayFrames("q", [])).toEqual([]);
  });
});

describe("awayPeriods", () => {
  it("counts a tab switch once though it fires four events", () => {
    const l = log().at(100).add("winblur").at(101).add("hidden").at(5000).add("visible").at(5001).add("winfocus");
    expect(awayPeriods(l.events)).toEqual([{ from: 100, to: 5000, ms: 4900 }]);
  });

  it("closes an unfinished period at the last event", () => {
    const l = log().at(100).add("hidden").at(400).add("winblur");
    expect(awayPeriods(l.events)).toEqual([{ from: 100, to: 400, ms: 300 }]);
  });

  it("ignores a return with no leaving, and an empty log", () => {
    expect(awayPeriods(log().add("visible").add("winfocus").events)).toEqual([]);
    expect(awayPeriods([])).toEqual([]);
  });

  it("ends at the last thing recorded before a reload, not at the reload", () => {
    const l = log().at(100).add("winblur").at(2100).add("hidden").at(900_000).add("resume").at(990_000).set("q", "a");
    expect(awayPeriods(l.events)).toEqual([{ from: 100, to: 2100, ms: 2000 }]);
  });

  it("does not count time before Start or after handing in", () => {
    const l = log().at(0).add("hidden").at(50_000).add("visible").at(60_000).add("start")
      .at(70_000).add("handin").at(71_000).add("hidden").at(500_000).add("visible");
    expect(awayPeriods(l.events)).toEqual([]);
  });

  it("counts again once a student is let back in", () => {
    const l = log().at(0).add("start").at(10).add("handin").at(20).add("hidden").at(30).add("visible")
      .at(40).set("q", "a").at(50).add("hidden").at(80).add("visible");
    expect(awayPeriods(l.events)).toEqual([{ from: 50, to: 80, ms: 30 }]);
  });

  it("never gives a negative time", () => {
    expect(awayPeriods(log().at(500).add("hidden").at(100).add("visible").events)[0].ms).toBe(0);
  });
});

describe("summariseCandidate", () => {
  it("is quiet about an honest sitting", () => {
    const l = log().at(0).add("start").at(1000).set("q", "a").at(2000).set("q", "ab").at(3000).add("choice", "m", { choices: [0] })
      .at(4000).add("winblur").at(13_999).add("winfocus").at(15_000).add("handin");
    const s = summariseCandidate(l.events, { q: { text: "ab" }, m: { choices: [0] } }, ["q", "m", "blank"]);
    expect(s.flags).toEqual([]);
    expect(Object.keys(s.items)).toEqual(["q", "m", "blank"]);
    expect(s).toMatchObject({ awayCount: 1, awayMs: 9999, longestAwayMs: 9999 });
  });

  it("flags a paste from 20 characters and an insertion from 40", () => {
    const l = log().at(1).paste("a", "x".repeat(19)).at(2).paste("b", "x".repeat(20))
      .at(3).set("c", "x".repeat(39)).at(4).set("d", "x".repeat(40));
    const s = summariseCandidate(l.events, Object.fromEntries(Object.entries(l.text).map(([k, text]) => [k, { text }])), ["a", "b", "c", "d"]);
    expect(s.flags).toEqual([
      { kind: "paste", item: "b", t: 2, detail: "Pasted 20 characters." },
      { kind: "big_insert", item: "d", t: 4, detail: "40 characters appeared in one step without a paste." },
    ]);
  });

  it("uses the whole length of a paste that was cut short", () => {
    const l = log().add("paste", "q", { text: "short", len: 9000 });
    expect(summariseCandidate(l.events, {}, ["q"]).flags[0].detail).toBe("Pasted 9000 characters.");
  });

  it("says when text was dragged in or came back with undo", () => {
    const l = log().at(1).set("q", LONG, "insertFromDrop").at(2).set("q", "", "deleteContentBackward").at(3).set("q", LONG, "historyUndo");
    expect(summariseCandidate(l.events, { q: { text: LONG } }, ["q"]).flags.map((f) => [f.kind, f.detail])).toEqual([
      ["paste", `Dragged in ${LONG.length} characters.`],
      ["big_insert", `${LONG.length} characters came back in one step with undo or redo.`],
    ]);
  });

  it("flags time away from 10 s, in words", () => {
    const l = log().at(0).add("hidden").at(10_000).add("visible").at(20_000).add("winblur").at(20_000 + 61_000).add("winfocus")
      .at(100_000).add("hidden").at(100_000 + 3_725_000).add("visible");
    const s = summariseCandidate(l.events, {}, []);
    expect(s.flags).toEqual([
      { kind: "away", item: null, t: 0, detail: "Away from the page for 10 seconds." },
      { kind: "away", item: null, t: 20_000, detail: "Away from the page for 1 minute 1 second." },
      { kind: "away", item: null, t: 100_000, detail: "Away from the page for 1 hour 2 minutes." },
    ]);
    expect(s).toMatchObject({ awayCount: 3, longestAwayMs: 3_725_000, awayMs: 3_796_000 });
  });

  it("does not flag the time the exam was closed, or the page shut, as time away", () => {
    const l = log().at(0).add("start").at(1000).add("hidden").at(3_600_000).add("resume").at(3_601_000).set("q", "a");
    const s = summariseCandidate(l.events, { q: { text: "a" } }, ["q"]);
    expect(s.flags).toEqual([]);
    expect(s).toMatchObject({ awayCount: 1, awayMs: 0 });
  });

  it("tells a mismatch from an answer with no record, last in the list", () => {
    const l = log().at(1).set("a", "abc").at(2).paste("a", "y".repeat(30));
    const s = summariseCandidate(l.events, { a: { text: "different" }, b: { text: "from nowhere" } }, ["a", "b"]);
    expect(s.flags.map((f) => [f.kind, f.item, f.t])).toEqual([["paste", "a", 2], ["mismatch", "a", null], ["no_record", "b", null]]);
  });

  it("writes details in plain words", () => {
    const l = log().at(1).paste("a", LONG).at(2).set("b", LONG).at(3).add("hidden").at(50_000).add("visible");
    const s = summariseCandidate(l.events, { a: { text: "x" }, b: { text: LONG }, c: { text: "x" } }, ["a", "b", "c"]);
    expect(new Set(s.flags.map((f) => f.kind)).size).toBe(5);
    for (const f of s.flags) {
      expect(f.detail).toMatch(/\.$/);
      expect(f.detail).not.toMatch(/[—!]/);
    }
  });

  it("takes nothing at all", () => {
    expect(summariseCandidate([], {}, [])).toEqual({ items: {}, awayCount: 0, awayMs: 0, longestAwayMs: 0, flags: [] });
  });
});
