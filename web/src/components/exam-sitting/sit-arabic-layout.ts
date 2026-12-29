/** The on-screen Arabic keyboard's keys, and what pressing one does to the text in the box. */
import { LIMITS } from "@/lib/exam-sitting/types";

/** `label` is what the key is called, where that is not the letter on it. `insert` is all that goes in the box. */
export type ArabicKey = { insert: string; label?: string };

const letters = (row: string): ArabicKey[] => row.split(" ").map((insert) => ({ insert }));

/** As on a standard Arabic keyboard, each row from right to left. */
export const LETTER_ROWS: ArabicKey[][] = [
  letters("ض ص ث ق ف غ ع ه خ ح ج د"),
  letters("ش س ي ب ل ا ت ن م ك ط ذ"),
  letters("ئ ء ؤ ر ى ة و ز ظ أ إ آ"),
];

/** Escaped, because on their own these are all but invisible in an editor. */
export const MARKS: ArabicKey[] = [
  { insert: "\u064E", label: "Fatḥah" },
  { insert: "\u064F", label: "Ḍammah" },
  { insert: "\u0650", label: "Kasrah" },
  { insert: "\u0652", label: "Sukūn" },
  { insert: "\u0651", label: "Shaddah" },
  { insert: "\u064B", label: "Tanwīn fatḥah" },
  { insert: "\u064C", label: "Tanwīn ḍammah" },
  { insert: "\u064D", label: "Tanwīn kasrah" },
  { insert: "\u0670", label: "Dagger alif" },
  { insert: "\u0653", label: "Maddah" },
];

/** A mark is drawn on its key over this, and goes in the box without it. */
export const TATWEEL = "\u0640";

export type Edited = { value: string; caret: number };

/** Put `text` in place of the selection. All of it or, when it would pass the limit, none of it. */
export function insertAt(value: string, start: number, end: number, text: string): Edited {
  const next = value.slice(0, start) + text + value.slice(end);
  if (next.length > LIMITS.answerChars) return { value, caret: end };
  return { value: next, caret: start + text.length };
}

/** Take out the selection, or the one character before the caret. A mark is a character of its own. */
export function backspaceAt(value: string, start: number, end: number): Edited {
  // The last two units are enough: no code point is longer.
  const last = [...value.slice(Math.max(0, start - 2), start)].at(-1) ?? "";
  const from = start === end ? start - last.length : start;
  return { value: value.slice(0, from) + value.slice(end), caret: from };
}
