/**
 * What the exam page notices outside the answer boxes: text copied from the
 * exam, the size of the window, and screenshot and print keys. It only ever
 * watches. The one thing it changes is the clipboard, when a written question
 * is copied, so that the hidden sentence (lib/exam-sitting/trap) goes with it.
 */
import { trapSentence, withoutTraps } from "@/lib/exam-sitting/trap";
import { LIMITS, type ViewData } from "@/lib/exam-sitting/types";
import type { Recorder } from "./sit-recorder";

/** How long a new window size must hold before it is recorded. */
const SETTLE_MS = 500;
/** Signs of one key press or one print, closer together than this, are the same one. */
const REPEAT_MS = 2_000;

type Keys = Pick<KeyboardEvent, "key" | "code" | "metaKey" | "ctrlKey" | "shiftKey" | "altKey">;

/** The letter pressed, or where it would be on an English keyboard when the layout has other letters. */
function letter({ key, code }: Keys): string | null {
  if (/^[a-z]$/i.test(key)) return key.toLowerCase();
  return /^Key([A-Z])$/.exec(code)?.[1].toLowerCase() ?? null;
}

/** Which screenshot keys these are, or null. Most systems keep these keys to themselves, so few arrive. */
export function screenshotKeys(e: Keys, mac: boolean): string | null {
  if (e.key === "PrintScreen") return "Print Screen key";
  // With Alt they type a letter on some keyboards.
  if (!e.shiftKey || e.altKey) return null;
  if (mac && e.metaKey && /^Digit[345]$/.test(e.code)) return "Mac screenshot keys";
  if ((e.metaKey || e.ctrlKey) && letter(e) === "s") return e.metaKey && !mac ? "Windows snipping keys" : "browser screenshot keys";
  return null;
}

export function isPrintKeys(e: Keys): boolean {
  return (e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && letter(e) === "p";
}

const QUESTION = "[data-sit-question]";

/** The question a selection is in, or null when it is outside them or covers several. */
function questionOf(range: Range): string | null {
  const start = range.startContainer;
  const question = (start instanceof Element ? start : start.parentElement)?.closest<HTMLElement>(QUESTION);
  if (!question) return null;
  if (!question.contains(range.endContainer)) {
    // A triple click runs on to the start of whatever comes next, and selects nothing of it.
    const rest = range.cloneRange();
    rest.setStartAfter(question);
    if (rest.toString().trim()) return null;
  }
  return question.dataset.sitQuestion ?? null;
}

function viewNow(): ViewData {
  // `isExtended` is in Chrome and Edge only.
  const { availWidth: sw, availHeight: sh, isExtended } = window.screen as Screen & { isExtended?: boolean };
  // The outer size, not the inner one: zooming the page in shrinks innerWidth
  // (it is in CSS pixels) and would make a student who enlarged the text look
  // as if they had narrowed the window. outerWidth is in the screen's own units.
  const w = window.outerWidth || window.innerWidth;
  const h = window.outerHeight || window.innerHeight;
  return { w, h, sw, sh, ext: isExtended === true };
}

/** True the first time, and again once nothing has come for `REPEAT_MS`: a held key repeats. */
function oncePerPress(): () => boolean {
  let last = -Infinity;
  return () => {
    const now = Date.now();
    const fresh = now - last >= REPEAT_MS;
    last = now;
    return fresh;
  };
}

/**
 * Start watching. `words` has the hidden word of each written question.
 * Returns the way to stop.
 */
export function watchPage(recorder: Pick<Recorder, "record">, words: Map<string, string>): () => void {
  const onCopy = (e: ClipboardEvent) => {
    // An answer box records its own.
    if (e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLInputElement) return;
    const selection = window.getSelection();
    if (!selection || selection.rangeCount === 0) return;
    const text = withoutTraps(selection.toString(), [...words.values()]);
    if (!text) return;
    const item = questionOf(selection.getRangeAt(0));
    recorder.record("qcopy", item, { text: text.slice(0, LIMITS.copyChars) });
    const word = item === null ? undefined : words.get(item);
    if (word === undefined || !e.clipboardData) return;
    e.clipboardData.setData("text/plain", `${text} ${trapSentence(word)}`);
    e.preventDefault();
  };

  let view = viewNow();
  recorder.record("view", null, view);
  let settling: ReturnType<typeof setTimeout> | undefined;
  const onResize = () => {
    clearTimeout(settling);
    settling = setTimeout(() => {
      const next = viewNow();
      if (next.w === view.w && next.h === view.h && next.ext === view.ext) return;
      view = next;
      recorder.record("view", null, view);
    }, SETTLE_MS);
  };

  const newShot = oncePerPress();
  const newPrint = oncePerPress();
  const onPrint = () => {
    if (newPrint()) recorder.record("print");
  };
  const mac = /Mac|iPhone|iPad/.test(navigator.platform);
  const onKey = (e: KeyboardEvent) => {
    const how = screenshotKeys(e, mac);
    if (how) {
      if (newShot()) recorder.record("shot", null, { how });
    } else if (e.type === "keydown" && isPrintKeys(e)) onPrint();
  };

  document.addEventListener("copy", onCopy);
  document.addEventListener("cut", onCopy);
  window.addEventListener("resize", onResize);
  window.addEventListener("beforeprint", onPrint);
  // Capture, so nothing on the page can stop a key before it is seen here.
  window.addEventListener("keydown", onKey, true);
  window.addEventListener("keyup", onKey, true);
  return () => {
    clearTimeout(settling);
    document.removeEventListener("copy", onCopy);
    document.removeEventListener("cut", onCopy);
    window.removeEventListener("resize", onResize);
    window.removeEventListener("beforeprint", onPrint);
    window.removeEventListener("keydown", onKey, true);
    window.removeEventListener("keyup", onKey, true);
  };
}
