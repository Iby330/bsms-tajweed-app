import type { McqOption } from "./types";

/**
 * How long an option may be and still share a row with the others: a letter,
 * a number, "Ayah 3", "6 Harakat", "ن + ط". Anything longer is a phrase and
 * keeps a line of its own, so a sentence never wraps inside a row.
 */
export const SHORT_OPTION_MAX = 14;

/**
 * Options set in one wrapping row on the printed paper, as a printed exam sets
 * them, rather than a line each: every option is typed text (no picture, no
 * typeset words, which have their own row) and short. Five one-letter options
 * a line each cost a question five lines of the page.
 */
export function shortOptionRow(options: Pick<McqOption, "text" | "image" | "quran">[]): boolean {
  return (
    options.length > 1 &&
    options.every((o) => !o.image && !o.quran && o.text.trim().length > 0 && o.text.trim().length <= SHORT_OPTION_MAX)
  );
}
