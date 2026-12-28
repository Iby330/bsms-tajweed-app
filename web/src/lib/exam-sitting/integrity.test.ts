import { describe, expect, it } from "vitest";
import { diffEdit } from "./events";
import { awayPeriods, replayFrames, summariseCandidate, summariseItem } from "./integrity";
import { trapSentence, trapWord } from "./trap";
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
      qcopies: [], firstAt: 1000, lastAt: 4000, visits: 1, focusMs: 0,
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
    expect(summariseCandidate([], {}, [])).toEqual({ items: {}, awayCount: 0, awayMs: 0, longestAwayMs: 0, window: { seen: false, share: null, second: false }, flags: [] });
  });
});

/** Types `text` into `item` a key at a time, `ms` apart, from `from`. Returns the time of the last key. */
function keys(l: ReturnType<typeof log>, item: string, text: string, from: number, ms = 200): number {
  let t = from;
  for (const c of text) {
    l.at(t).set(item, (l.text[item] ?? "") + c);
    t += ms;
  }
  return t - ms;
}
const texts = (l: ReturnType<typeof log>) => Object.fromEntries(Object.entries(l.text).map(([k, text]) => [k, { text }]));
const flagsOf = (l: ReturnType<typeof log>, ids: string[], candidateId?: string) =>
  summariseCandidate(l.events, texts(l), ids, { candidateId }).flags;
const words = (n: number) => "the noon is hidden here ".repeat(Math.ceil(n / 24)).slice(0, n);

describe("copying the question", () => {
  it("gives one flag a question, with a count, and keeps what was copied", () => {
    const l = log().at(5).add("qcopy", "a", { text: "What is ikhfa?" }).at(9).add("qcopy", "a", { text: "ikhfa" })
      .at(7).add("qcopy", "b", { text: "x" }).at(8).add("qcopy", null, { text: "all of it" }).add("copy", "b", { text: "mine" });
    const s = summariseCandidate(l.events, {}, ["a", "b"]);
    expect(s.flags).toEqual([
      { kind: "qcopy", item: "a", t: 5, detail: "Copied text from the question 2 times." },
      { kind: "qcopy", item: "b", t: 7, detail: "Copied text from the question." },
      { kind: "qcopy", item: null, t: 8, detail: "Copied text from the exam page." },
    ]);
    expect(s.items.a.qcopies).toEqual([{ t: 5, text: "What is ikhfa?" }, { t: 9, text: "ikhfa" }]);
  });
});

describe("the hidden word", () => {
  const word = trapWord("c", "q");

  it("is flagged in an answer, whatever its case", () => {
    const l = log().set("q", `The ${word.toUpperCase()} is hidden.`);
    expect(flagsOf(l, ["q"], "c")).toEqual([{
      kind: "trap", item: "q", t: null,
      detail: `The answer uses the word "${word}". That word is hidden in the question and is only seen when the question is copied out of the page.`,
    }]);
  });

  it("is flagged in a paste even when it was then taken out", () => {
    const l = log().at(4).paste("q", trapSentence(word)).at(5).set("q", "", "deleteContentBackward");
    expect(flagsOf(l, ["q"], "c").filter((f) => f.kind === "trap")).toEqual([{
      kind: "trap", item: "q", t: 4,
      detail: `Pasted text with the word "${word}" in it. That word is hidden in the question and is only seen when the question is copied out of the page.`,
    }]);
  });

  it("is found past the point where the paste event was cut", () => {
    const l = log().at(4).add("paste", "q", { text: "x", len: 6000 }).set("q", `${"x ".repeat(3000)}${word}`, "insertFromPaste").set("q", "");
    expect(flagsOf(l, ["q"], "c").filter((f) => f.kind === "trap")).toHaveLength(1);
  });

  it("says nothing without a student, for a longer word, or for another question's word", () => {
    const other = trapWord("c", "other") === word ? "nothing" : trapWord("c", "other");
    expect(flagsOf(log().set("q", word), ["q"]).map((f) => f.kind)).toEqual([]);
    expect(flagsOf(log().set("q", `${word}ish ${other}`), ["q"], "c").map((f) => f.kind)).toEqual([]);
  });

  it("is never looked for in a multiple choice question", () => {
    const l = log().add("choice", "q", { choices: [1] });
    expect(summariseCandidate(l.events, { q: { choices: [1] } }, ["q"], { candidateId: "c" }).flags).toEqual([]);
  });
});

describe("the window", () => {
  const view = (w: number, over = {}) => ({ w, h: 900, sw: 1440, sh: 900, ext: false, ...over });

  it("flags the first time it was narrow, in rough words", () => {
    const at = (w: number) => flagsOf(log().at(1).add("view", null, view(1440)).at(2).add("view", null, view(w)).at(3).add("view", null, view(500)), []);
    expect(at(720)).toEqual([{ kind: "narrow", item: null, t: 2, detail: "The exam window took up about half of the screen." }]);
    expect(at(480)[0].detail).toContain("about a third of the screen");
    expect(at(960)[0].detail).toContain("about two thirds of the screen");
    expect(at(320)[0].detail).toContain("about a quarter of the screen");
    expect(at(1008)[0].t).toBe(3); // 0.7 exactly is not narrow
  });

  it("flags a second screen once", () => {
    const l = log().at(1).add("view", null, view(1440, { ext: true })).at(2).add("view", null, view(1400, { ext: true }));
    expect(flagsOf(l, [])).toEqual([{ kind: "screens", item: null, t: 1, detail: "A second screen was connected." }]);
    expect(summariseCandidate(l.events, {}, []).window).toEqual({ seen: true, share: 1400 / 1440, second: true });
  });

  it("never flags a phone, its keyboard, or a broken event", () => {
    const l = log().add("view", null, view(390, { sw: 844, h: 300, ext: true })).add("view", null, {}).add("view", null, view(100, { sw: 1023 }));
    expect(flagsOf(l, [])).toEqual([]);
    expect(summariseCandidate(l.events, {}, []).window).toEqual({ seen: true, share: null, second: false });
  });
});

describe("typing patterns", () => {
  const kinds = (l: ReturnType<typeof log>) => flagsOf(l, ["q", "r"]).map((f) => f.kind);

  it("flags a long answer typed with almost no corrections", () => {
    const l = log();
    keys(l, "q", words(200), 0);
    expect(flagsOf(l, ["q"])).toEqual([{
      kind: "steady", item: "q", t: null,
      detail: "Typed 200 characters with almost no corrections. People writing their own answer usually correct more.",
    }]);
  });

  it("does not flag a short answer, ordinary corrections, or one with a paste in it", () => {
    const short = log();
    keys(short, "q", words(199), 0);
    expect(kinds(short)).toEqual([]);

    const corrected = log();
    let t = 0;
    for (let i = 0; i < 10; i++) {
      t = keys(corrected, "q", "إخفاء النون الساكنة عند", t + 300);
      corrected.at((t += 300)).set("q", corrected.text.q.slice(0, -1), "deleteContentBackward");
    }
    expect(kinds(corrected)).toEqual([]);

    const pasted = log().paste("q", "abc");
    keys(pasted, "q", words(300), 10);
    expect(kinds(pasted)).toEqual([]);
  });

  it("does not call dictation typing", () => {
    const l = log();
    for (let i = 1; i <= 6; i++) l.at(i * 60_000).set("q", (l.text.q ?? "") + words(50));
    expect(new Set(kinds(l))).toEqual(new Set(["big_insert"]));
  });

  it("flags a long pause and then a long run", () => {
    const l = log().at(0).add("focus", "q");
    keys(l, "q", words(180), 70_000);
    expect(flagsOf(l, ["q"])).toEqual([{
      kind: "burst", item: "q", t: 70_000, detail: "Paused for 1 min 10 s, then typed 180 characters without stopping or correcting.",
    }]);
  });

  it("flags it part way through an answer too, once, for the longest run", () => {
    const l = log();
    const a = keys(l, "q", "I think ", 0);
    const b = keys(l, "q", words(120), a + 45_000);
    keys(l, "q", words(130), b + 50_000);
    expect(flagsOf(l, ["q"]).filter((f) => f.kind === "burst").map((f) => f.detail))
      .toEqual(["Paused for 50 s, then typed 130 characters without stopping or correcting."]);
  });

  it("does not flag a run that is too short, broken by a stop or a correction, or after a short pause", () => {
    const run = (gap: number, first: number, middle: (l: ReturnType<typeof log>, t: number) => number, second: number) => {
      const l = log().at(0).add("focus", "q");
      const t = middle(l, keys(l, "q", words(first), gap));
      keys(l, "q", words(second), t);
      return kinds(l).filter((k) => k === "burst");
    };
    const on = (_l: unknown, t: number) => t + 200;
    expect(run(45_000, 60, on, 60)).toEqual(["burst"]);
    expect(run(44_999, 60, on, 60)).toEqual([]);
    expect(run(45_000, 60, on, 59)).toEqual([]);
    expect(run(45_000, 60, (_l, t) => t + 3_001, 60)).toEqual([]);
    expect(run(45_000, 60, (l, t) => {
      l.at(t + 200).set("q", l.text.q.slice(0, -1), "deleteContentBackward");
      return t + 400;
    }, 60)).toEqual([]);
  });

  it("does not call work on another question a pause, or typing in a box never focused before", () => {
    const l = log().at(0).add("focus", "q").at(1).set("q", "a");
    const t = keys(l, "r", "short answer", 2_000, 5_000);
    keys(l, "q", words(150), t + 10_000);
    expect(kinds(l)).toEqual([]);
    const cold = log().at(0).add("start");
    keys(cold, "q", words(150), 100_000);
    expect(kinds(cold)).toEqual([]);
  });

  it("flags typing faster than people type", () => {
    const l = log();
    keys(l, "q", words(100), 0, 91);
    expect(flagsOf(l, ["q"])).toEqual([
      { kind: "fast", item: "q", t: null, detail: "Typed faster than most people can type (11 characters a second)." },
    ]);
    const ok = log();
    keys(ok, "q", words(100), 0, 125);
    keys(ok, "r", words(79), 100_000, 50);
    expect(kinds(ok)).toEqual([]);
  });
});

describe("time and order", () => {
  it("gives when each question was worked on, how often, and for how long", () => {
    const l = log().at(0).add("start").at(10).add("focus", "a").at(20).set("a", "x").at(1010).add("blur", "a")
      .at(2000).add("choice", "m", { choices: [0] }).at(3000).add("choice", "m", { choices: [1] })
      .at(4000).add("focus", "a").at(4500).set("a", "xy").at(5000).add("blur", "a");
    const { items } = summariseCandidate(l.events, { a: { text: "xy" }, m: { choices: [1] } }, ["a", "m", "none"]);
    expect(items.a).toMatchObject({ firstAt: 20, lastAt: 4500, visits: 2, focusMs: 2000 });
    expect(items.m).toMatchObject({ firstAt: 2000, lastAt: 3000, visits: 1, focusMs: null });
    expect(items.none).toMatchObject({ firstAt: null, lastAt: null, visits: 0, focusMs: 0 });
  });

  it("leaves time away, and time after a reload, out of the time in the box", () => {
    const l = log().at(0).add("focus", "a").at(1000).add("hidden").at(5000).add("visible").at(6000).set("a", "x")
      .at(90_000).add("resume").at(95_000).add("focus", "b").at(96_000).set("b", "x");
    const { items } = summariseCandidate(l.events, {}, ["a", "b"]);
    expect(items.a.focusMs).toBe(2000);
    expect(items.b.focusMs).toBe(1000);
  });
});

describe("screenshot and print", () => {
  it("flags both, against the page", () => {
    const l = log().at(2).add("print").at(1).add("shot", null, { how: "Print Screen key" });
    expect(flagsOf(l, [])).toEqual([
      { kind: "shot", item: null, t: 1, detail: "Pressed screenshot keys (Print Screen key)." },
      { kind: "print", item: null, t: 2, detail: "Opened the print window." },
    ]);
  });
});

it("puts the strongest evidence first", () => {
  const word = trapWord("c", "a");
  const l = log().at(1).add("focus", "b").at(2).add("hidden").at(20_000).add("visible")
    .at(20_001).add("view", null, { w: 700, h: 900, sw: 1440, sh: 900, ext: true })
    .at(20_002).add("print").add("shot", null, { how: "x" }).at(20_003).add("qcopy", "a", { text: "q" })
    .at(20_004).set("d", LONG).at(20_005).paste("a", `${word} and a good deal more`);
  keys(l, "b", words(300), 80_000, 90);
  const s = summariseCandidate(l.events, { ...texts(l), c: { text: "x" } }, ["a", "b", "c", "d"], { candidateId: "c" });
  expect(s.flags.map((f) => f.kind)).toEqual([
    "trap", "trap", "paste", "qcopy", "print", "shot", "narrow", "screens", "away", "big_insert", "no_record", "fast", "burst", "steady",
  ]);
  for (const f of s.flags) expect(f.detail).toMatch(/^[^—!]*\.$/);
});
