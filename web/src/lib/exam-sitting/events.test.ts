import { describe, expect, it } from "vitest";
import { applyEdit, cleanAnswers, cleanEvents, diffEdit, type ItemShape } from "./events";
import { LIMITS } from "./types";

const loneSurrogate = (s: string) => /\p{Cs}/u.test(s);

describe("diffEdit", () => {
  it("finds the plain cases", () => {
    expect(diffEdit("", "a")).toEqual({ pos: 0, del: "", ins: "a" });
    expect(diffEdit("abc", "abXc")).toEqual({ pos: 2, del: "", ins: "X" });
    expect(diffEdit("abc", "ac")).toEqual({ pos: 1, del: "b", ins: "" });
    expect(diffEdit("the cat sat", "the dog sat")).toEqual({ pos: 4, del: "cat", ins: "dog" });
    expect(diffEdit("abc", "")).toEqual({ pos: 0, del: "abc", ins: "" });
    expect(diffEdit("same", "same")).toEqual({ pos: 4, del: "", ins: "" });
  });

  it("does not count a repeated character twice", () => {
    expect(diffEdit("aaa", "aa")).toEqual({ pos: 2, del: "a", ins: "" });
    expect(diffEdit("aa", "aaa")).toEqual({ pos: 2, del: "", ins: "a" });
    expect(diffEdit("abab", "ab")).toEqual({ pos: 2, del: "ab", ins: "" });
  });

  it("keeps a surrogate pair whole", () => {
    // 😀 and 😁 share their first half; 😀 and 🨀 share their second
    expect(diffEdit("😀", "😁")).toEqual({ pos: 0, del: "😀", ins: "😁" });
    expect(diffEdit("\u{1F600}", "\u{1FA00}")).toEqual({ pos: 0, del: "\u{1F600}", ins: "\u{1FA00}" });
    expect(diffEdit("😀", "😀😁")).toEqual({ pos: 2, del: "", ins: "😁" });
  });

  it("round-trips random texts, Arabic, harakat and emoji included", () => {
    const ALPHABET = ["a", "a", "b", " ", "\n", "ن", "ّ", "َ", "ٱ", "ل", "😀", "😁", "\u{1FA00}", "👨‍👩‍👧"];
    let seed = 7;
    const rand = (n: number) => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return Math.floor((seed / 2147483648) * n);
    };
    const text = () => Array.from({ length: rand(9) }, () => ALPHABET[rand(ALPHABET.length)]).join("");
    for (let i = 0; i < 5000; i++) {
      const prev = text();
      const next = i % 2 ? text() : [...prev].filter(() => rand(4) > 0).join("") + text();
      const e = diffEdit(prev, next);
      expect(applyEdit(prev, e)).toBe(next);
      expect(loneSurrogate(e.del) || loneSurrogate(e.ins)).toBe(false);
    }
  });
});

describe("applyEdit", () => {
  it("adds at the end when the position is past it", () => {
    expect(applyEdit("ab", { pos: 9, del: "", ins: "c" })).toBe("abc");
  });
});

const ITEMS = new Map<string, ItemShape>([
  ["w", { kind: "short", optionCount: 0, selectMany: false }],
  ["one", { kind: "mcq", optionCount: 4, selectMany: false }],
  ["many", { kind: "mcq", optionCount: 4, selectMany: true }],
]);

describe("cleanAnswers", () => {
  it("keeps good answers", () => {
    const good = { w: { text: "إخفاء 😀" }, one: { choices: [3] }, many: { choices: [0, 2] } };
    expect(cleanAnswers(good, ITEMS)).toEqual(good);
    expect(cleanAnswers({ w: { text: "" }, one: { choices: [] } }, ITEMS)).toEqual({ w: { text: "" }, one: { choices: [] } });
  });

  it("drops what is not an object, unknown ids and wrong shapes", () => {
    for (const raw of [null, undefined, "x", 4, [], [{ text: "a" }]]) expect(cleanAnswers(raw, ITEMS)).toEqual({});
    expect(cleanAnswers({ nope: { text: "a" }, w: { choices: [1] }, one: { text: "a" }, many: { choices: "0" } }, ITEMS)).toEqual({});
    expect(cleanAnswers({ w: { text: 5 }, one: null, many: [0] }, ITEMS)).toEqual({});
    const hostile = cleanAnswers(JSON.parse('{"__proto__":{"text":"a"},"constructor":{"text":"b"}}'), ITEMS);
    expect(Object.keys(hostile)).toEqual([]);
    expect(Object.getPrototypeOf(hostile)).toBe(Object.prototype);
  });

  it("drops out-of-range and repeated choices, and sorts the rest", () => {
    expect(cleanAnswers({ many: { choices: [3, 1, 1, 4, -1, 1.5, "2", null] } }, ITEMS)).toEqual({ many: { choices: [1, 3] } });
    expect(cleanAnswers({ one: { choices: [2, 2] } }, ITEMS)).toEqual({ one: { choices: [2] } });
  });

  it("does not read a list of only bad choices as an answer cleared", () => {
    expect(cleanAnswers({ many: { choices: [9] } }, ITEMS)).toEqual({});
  });

  it("drops two choices on a pick-one question", () => {
    expect(cleanAnswers({ one: { choices: [0, 1] } }, ITEMS)).toEqual({});
  });

  it("cuts long text without splitting an emoji, and keeps extras out", () => {
    const text = "a".repeat(LIMITS.answerChars - 1) + "😀";
    expect(cleanAnswers({ w: { text, extra: 1 } }, ITEMS)).toEqual({ w: { text: "a".repeat(LIMITS.answerChars - 1) } });
  });

  it("replaces characters Postgres refuses in jsonb, at the same length", () => {
    expect(cleanAnswers({ w: { text: "a\u0000b\uD83Dc" } }, ITEMS)).toEqual({ w: { text: "a\uFFFDb\uFFFDc" } });
  });
});

const KNOWN = new Set(["w"]);
const ev = (over: Record<string, unknown> = {}) => ({ seq: 1, t: 1000, item: "w", type: "focus", data: {}, ...over });

describe("cleanEvents", () => {
  it("is empty for anything but an array", () => {
    for (const raw of [null, undefined, {}, "[]", 3, { length: 2 }]) expect(cleanEvents(raw, KNOWN)).toEqual([]);
  });

  it("keeps each type with only its own data", () => {
    const junk = { junk: 1 };
    expect(cleanEvents([
      ev({ seq: 1, type: "edit", data: { pos: 0, del: "", ins: "a", inputType: "insertText", ...junk } }),
      ev({ seq: 2, type: "paste", data: { text: "abc", len: 3, ...junk } }),
      ev({ seq: 3, type: "copy", data: { text: "abc", ...junk } }),
      ev({ seq: 4, type: "choice", data: { choices: [2, 0, 2], ...junk } }),
      ev({ seq: 5, item: null, type: "hidden", data: junk }),
    ], KNOWN)).toEqual([
      { seq: 1, t: 1000, item: "w", type: "edit", data: { pos: 0, del: "", ins: "a", inputType: "insertText" } },
      { seq: 2, t: 1000, item: "w", type: "paste", data: { text: "abc", len: 3 } },
      { seq: 3, t: 1000, item: "w", type: "copy", data: { text: "abc" } },
      { seq: 4, t: 1000, item: "w", type: "choice", data: { choices: [0, 2] } },
      { seq: 5, t: 1000, item: null, type: "hidden", data: {} },
    ]);
  });

  it("drops a malformed event and keeps its neighbours", () => {
    const bad = [
      null, 7, "x", [], {},
      ev({ seq: 0 }), ev({ seq: -1 }), ev({ seq: 1.5 }), ev({ seq: "1" }), ev({ seq: 2 ** 31 }),
      ev({ t: NaN }), ev({ t: Infinity }), ev({ t: "1000" }), ev({ t: 1e18 }), ev({ t: -1 }),
      ev({ type: "constructor" }), ev({ type: "__proto__" }), ev({ type: null }),
      ev({ item: "unknown" }), ev({ item: undefined }), ev({ item: 4 }), ev({ item: "__proto__" }),
      ev({ type: "edit", data: null }), ev({ type: "edit", data: { pos: -1, del: "", ins: "a" } }),
      ev({ type: "edit", data: { pos: 0, del: 1, ins: "a" } }), ev({ type: "edit", data: { pos: 0, ins: "a" } }),
      ev({ type: "paste", data: { len: 4 } }), ev({ type: "copy", data: [] }), ev({ type: "choice", data: { choices: 1 } }),
    ];
    expect(cleanEvents([ev({ seq: 1 }), ...bad, ev({ seq: 2 })], KNOWN).map((e) => e.seq)).toEqual([1, 2]);
  });

  it("cuts long strings, and keeps the paste's real length", () => {
    const huge = "x".repeat(50_000);
    const [paste, copy, cut, drop, edit] = cleanEvents([
      ev({ type: "paste", data: { text: huge, len: 50_000 } }),
      ev({ type: "copy", data: { text: huge } }),
      ev({ type: "cut", data: { text: huge } }),
      ev({ type: "drop", data: { text: huge } }),
      ev({ type: "edit", data: { pos: 0, del: huge, ins: huge, inputType: huge } }),
    ], KNOWN);
    expect((paste.data.text as string).length).toBe(LIMITS.pasteChars);
    expect(paste.data.len).toBe(50_000);
    for (const e of [copy, cut, drop]) expect((e.data.text as string).length).toBe(LIMITS.copyChars);
    expect((edit.data.ins as string).length).toBe(LIMITS.answerChars);
    expect((edit.data.del as string).length).toBe(LIMITS.answerChars);
    expect((edit.data.inputType as string).length).toBeLessThan(100);
  });

  it("measures the paste itself when len is missing or not a count", () => {
    for (const len of [undefined, "9", -2, NaN, 1.5]) {
      expect(cleanEvents([ev({ type: "paste", data: { text: "abc", len } })], KNOWN)[0].data).toEqual({ text: "abc", len: 3 });
    }
  });

  it("takes an edit whose browser gave no inputType", () => {
    expect(cleanEvents([ev({ type: "edit", data: { pos: 0, del: "", ins: "a" } })], KNOWN)[0].data.inputType).toBe("");
  });

  it("takes the first 400 of a longer batch", () => {
    const many = Array.from({ length: LIMITS.eventsPerSync + 50 }, (_, i) => ev({ seq: i + 1 }));
    const out = cleanEvents(many, KNOWN);
    expect(out).toHaveLength(LIMITS.eventsPerSync);
    expect(out.at(-1)?.seq).toBe(LIMITS.eventsPerSync);
  });

  it("does not let a __proto__ key through", () => {
    const [e] = cleanEvents(JSON.parse('[{"seq":1,"t":1,"item":null,"type":"focus","data":{"__proto__":{"x":1}},"__proto__":{"y":1}}]'), KNOWN);
    expect(e).toEqual({ seq: 1, t: 1, item: null, type: "focus", data: {} });
    expect(Object.getPrototypeOf(e.data)).toBe(Object.prototype);
  });
});

describe("cleanEvents, the page's own signs", () => {
  const data = (type: string, d: unknown, item: string | null = null) => cleanEvents([ev({ type, item, data: d })], KNOWN).map((e) => e.data);
  const view = { w: 700, h: 800, sw: 1440, sh: 900, ext: true };

  it("keeps only the fields each has", () => {
    expect(data("qcopy", { text: "What is ikhfa?", junk: 1 }, "w")).toEqual([{ text: "What is ikhfa?" }]);
    expect(data("view", { ...view, junk: 1 })).toEqual([view]);
    expect(data("shot", { how: "Print Screen key", junk: 1 })).toEqual([{ how: "Print Screen key" }]);
    expect(data("print", { junk: 1 })).toEqual([{}]);
  });

  it("cuts long text", () => {
    expect((data("qcopy", { text: "x".repeat(9000) })[0].text as string).length).toBe(LIMITS.copyChars);
    expect((data("shot", { how: "x".repeat(9000) })[0].how as string).length).toBe(40);
  });

  it("rounds and clamps sizes, and reads only true as true", () => {
    expect(data("view", { w: -5, h: 1e12, sw: 1440.4, sh: 0, ext: "true" })).toEqual([{ w: 0, h: 20_000, sw: 1440, sh: 0, ext: false }]);
    expect(data("view", { ...view, ext: 1 })[0].ext).toBe(false);
  });

  it("drops one with a field missing or of the wrong kind", () => {
    for (const w of [undefined, null, "700", NaN, Infinity, {}]) expect(data("view", { ...view, w })).toEqual([]);
    for (const bad of [null, [], {}, { text: 5, how: 5 }]) for (const type of ["qcopy", "shot", "view"]) expect(data(type, bad)).toEqual([]);
  });
});
