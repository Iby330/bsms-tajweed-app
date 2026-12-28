import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { trapSentence } from "@/lib/exam-sitting/trap";
import { isPrintKeys, screenshotKeys, watchPage } from "./sit-signals";

const key = (over: Partial<KeyboardEventInit>) => new KeyboardEvent("keydown", over);

describe("screenshotKeys", () => {
  it.each([
    [{ key: "PrintScreen" }, false, "Print Screen key"],
    [{ key: "#", code: "Digit3", metaKey: true, shiftKey: true }, true, "Mac screenshot keys"],
    [{ key: "$", code: "Digit4", metaKey: true, shiftKey: true, ctrlKey: true }, true, "Mac screenshot keys"],
    [{ key: "5", code: "Digit5", metaKey: true, shiftKey: true }, true, "Mac screenshot keys"],
    [{ key: "S", code: "KeyS", metaKey: true, shiftKey: true }, false, "Windows snipping keys"],
    [{ key: "س", code: "KeyS", metaKey: true, shiftKey: true }, false, "Windows snipping keys"],
    [{ key: "S", code: "KeyS", ctrlKey: true, shiftKey: true }, false, "browser screenshot keys"],
    [{ key: "S", code: "KeyS", metaKey: true, shiftKey: true }, true, "browser screenshot keys"],
    [{ key: "s", code: "KeyS", ctrlKey: true }, false, null],
    [{ key: "S", code: "KeyS", shiftKey: true }, false, null],
    [{ key: "Ś", code: "KeyS", ctrlKey: true, altKey: true, shiftKey: true }, false, null],
    [{ key: "#", code: "Digit3", metaKey: true, shiftKey: true }, false, null],
    [{ key: "3", code: "Digit3", metaKey: true }, true, null],
    [{ key: "a", code: "KeyA" }, true, null],
  ])("%j, on a Mac %s: %s", (e, mac, how) => expect(screenshotKeys(key(e), mac)).toBe(how));
});

it("knows the print keys, by letter and on an Arabic keyboard", () => {
  expect(isPrintKeys(key({ key: "p", code: "KeyP", ctrlKey: true }))).toBe(true);
  expect(isPrintKeys(key({ key: "ح", code: "KeyP", metaKey: true }))).toBe(true);
  expect(isPrintKeys(key({ key: "l", code: "KeyP", ctrlKey: true }))).toBe(false); // Dvorak
  expect(isPrintKeys(key({ key: "p", code: "KeyP" }))).toBe(false);
  expect(isPrintKeys(key({ key: "p", code: "KeyP", ctrlKey: true, altKey: true }))).toBe(false);
});

describe("watchPage", () => {
  let record: ReturnType<typeof vi.fn<(type: string, item?: string | null, data?: Record<string, unknown>) => void>>;
  let stop: () => void;
  const seen = (type: string) => record.mock.calls.filter((c) => c[0] === type);

  beforeEach(() => {
    vi.useFakeTimers();
    record = vi.fn();
    window.innerWidth = 1200; window.outerWidth = 1200;
    window.innerHeight = 800; window.outerHeight = 800;
    document.body.innerHTML = `
      <h2 id="title">Section A</h2>
      <div data-sit-question="w"><p id="pw">What is ikhfa?</p><span>${trapSentence("tapestry")}</span><textarea id="box">my answer</textarea></div>
      <div data-sit-question="m"><p id="pm">Pick one</p><p id="last">Izhar</p></div>
      <div data-sit-question="n"><p id="pn">Next one</p></div>`;
    stop = watchPage({ record }, new Map([["w", "tapestry"]]));
  });
  afterEach(() => {
    stop();
    vi.useRealTimers();
    document.body.innerHTML = "";
  });

  function copy(from: string, to: string, { end, type = "copy", on = from }: { end?: number; type?: string; on?: string } = {}) {
    const range = document.createRange();
    range.setStart(document.querySelector(from)!, 0);
    const last = document.querySelector(to)!;
    range.setEnd(last, end ?? last.childNodes.length);
    const selection = window.getSelection()!;
    selection.removeAllRanges();
    selection.addRange(range);
    const e = new Event(type, { bubbles: true, cancelable: true });
    const setData = vi.fn();
    Object.assign(e, { clipboardData: { setData } });
    document.querySelector(on)!.dispatchEvent(e);
    return { setData, blocked: e.defaultPrevented };
  }

  it("records what was copied from a written question, and sends the hidden sentence with it", () => {
    const { setData, blocked } = copy("#pw", "#pw");
    expect(seen("qcopy")).toEqual([["qcopy", "w", { text: "What is ikhfa?" }]]);
    expect(setData.mock.calls).toEqual([["text/plain", `What is ikhfa? ${trapSentence("tapestry")}`]]);
    expect(blocked).toBe(true);
  });

  it("leaves the hidden sentence out of the record, and on the clipboard once, when it was in the selection", () => {
    const { setData } = copy("#pw", "[data-sit-question=w] span");
    expect(seen("qcopy")[0][2]).toEqual({ text: "What is ikhfa?" });
    expect(setData.mock.calls[0][1].match(/tapestry/g)).toHaveLength(1);
  });

  it("leaves the clipboard alone for multiple choice", () => {
    const { setData, blocked } = copy("#pm", "#last", { type: "cut" });
    expect(seen("qcopy")).toEqual([["qcopy", "m", { text: "Pick oneIzhar" }]]);
    expect(setData).not.toHaveBeenCalled();
    expect(blocked).toBe(false);
  });

  it("knows the question when a triple click runs on to the start of the next one", () => {
    copy("#last", "#pn", { end: 0 });
    expect(seen("qcopy")).toEqual([["qcopy", "m", { text: "Izhar" }]]);
  });

  it("names no question when the selection is outside them or covers several", () => {
    copy("#title", "#title");
    const { blocked } = copy("#pw", "#pn");
    expect(seen("qcopy").map((c) => c[1])).toEqual([null, null]);
    expect(seen("qcopy")[1][2]!.text).not.toContain("tapestry");
    expect(blocked).toBe(false);
  });

  it("ignores copying from an answer box, and an empty selection", () => {
    copy("#pw", "#pw", { on: "#box" });
    copy("#pw", "#pw", { end: 0 });
    expect(seen("qcopy")).toEqual([]);
  });

  it("cuts a long copy", () => {
    document.querySelector("#title")!.textContent = "x".repeat(5000);
    copy("#title", "#title");
    expect((seen("qcopy")[0][2]!.text as string).length).toBe(1000);
  });

  it("records the window at once, and again when a new size has settled", () => {
    const view = { w: 1200, h: 800, sw: screen.availWidth, sh: screen.availHeight, ext: false };
    expect(seen("view")).toEqual([["view", null, view]]);
    window.dispatchEvent(new Event("resize"));
    vi.advanceTimersByTime(500);
    expect(seen("view")).toHaveLength(1);
    window.innerWidth = 900; window.outerWidth = 900;
    window.dispatchEvent(new Event("resize"));
    vi.advanceTimersByTime(400);
    window.innerWidth = 600; window.outerWidth = 600;
    window.dispatchEvent(new Event("resize"));
    vi.advanceTimersByTime(499);
    expect(seen("view")).toHaveLength(1);
    vi.advanceTimersByTime(1);
    expect(seen("view")[1]).toEqual(["view", null, { ...view, w: 600 }]);
  });

  it("says when the browser knows of a second screen", () => {
    stop();
    Object.defineProperty(screen, "isExtended", { value: true, configurable: true });
    stop = watchPage({ record }, new Map());
    expect(seen("view").at(-1)![2]).toMatchObject({ ext: true });
    delete (screen as { isExtended?: boolean }).isExtended;
  });

  it("records screenshot keys once for a press, held or not, and again after 2 s", () => {
    const press = (type: string) => window.dispatchEvent(new KeyboardEvent(type, { key: "PrintScreen" }));
    press("keydown");
    press("keyup");
    vi.advanceTimersByTime(1500);
    press("keydown");
    vi.advanceTimersByTime(1500);
    press("keyup"); // still within 2 s of the last sign of it
    expect(seen("shot")).toEqual([["shot", null, { how: "Print Screen key" }]]);
    vi.advanceTimersByTime(2000);
    press("keyup"); // Windows gives a keyup only
    expect(seen("shot")).toHaveLength(2);
  });

  it("records printing once for the keys and the window they open", () => {
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "p", code: "KeyP", ctrlKey: true }));
    window.dispatchEvent(new Event("beforeprint"));
    expect(seen("print")).toEqual([["print"]]);
    vi.advanceTimersByTime(2000);
    window.dispatchEvent(new Event("beforeprint"));
    expect(seen("print")).toHaveLength(2);
  });

  it("lets go of everything when it is stopped", () => {
    window.innerWidth = 700; window.outerWidth = 700;
    window.dispatchEvent(new Event("resize"));
    stop();
    record.mockClear();
    vi.advanceTimersByTime(1000);
    window.dispatchEvent(new Event("resize"));
    window.dispatchEvent(new Event("beforeprint"));
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "PrintScreen" }));
    copy("#pw", "#pw");
    vi.advanceTimersByTime(1000);
    expect(record).not.toHaveBeenCalled();
  });
});
