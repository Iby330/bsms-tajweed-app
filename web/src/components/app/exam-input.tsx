"use client";

import { useState, useTransition } from "react";
import { Input } from "@/components/ui/input";
import { setExamScore } from "@/lib/exams/actions";

/** "88/89", "88 / 89" or just "88". Null when it is none of those. */
export function parseExamEntry(text: string): { score: number; outOf: number | null } | null {
  const m = /^\s*(\d+(?:\.\d+)?)\s*(?:\/\s*(\d+(?:\.\d+)?))?\s*$/.exec(text);
  if (!m) return null;
  return { score: Number(m[1]), outOf: m[2] === undefined ? null : Number(m[2]) };
}

/**
 * One student's exam for one term, typed the way it is written on the paper:
 * the mark, a slash, the total. "88/89".
 *
 * One box because papers differ between students, so the total is part of
 * the mark and not a setting somewhere else. The total may be left off
 * ("88"): the mark is then out of what it was before, which is the student's
 * own total if they have one and the term's usual total if not. Saved on
 * leaving the box, and shown back as mark/total so what was saved is on screen.
 */
export function ExamInput({
  studentId, termId, termMax, initial, initialOutOf,
}: {
  studentId: string;
  termId: number;
  /** The term's usual total, used when the student has none of their own. */
  termMax: number;
  initial: number | null;
  /** This student's own total, or null when they follow the term's. */
  initialOutOf: number | null;
}) {
  const [total, setTotal] = useState(initialOutOf ?? termMax);
  const [value, setValue] = useState(initial === null ? "" : `${initial}/${initialOutOf ?? termMax}`);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const save = () => {
    if (value.trim() === "") {
      startTransition(async () => {
        const { error } = await setExamScore(studentId, termId, null);
        setError(error);
        if (!error) setTotal(termMax);
      });
      return;
    }
    const entry = parseExamEntry(value);
    if (!entry) { setError("Type the mark, then a slash, then the total: 88/89."); return; }
    const outOf = entry.outOf ?? total;
    startTransition(async () => {
      const { error } = await setExamScore(studentId, termId, entry.score, outOf);
      setError(error);
      if (!error) { setTotal(outOf); setValue(`${entry.score}/${outOf}`); }
    });
  };

  return (
    <span className="flex flex-col items-end gap-1">
      <Input
        // text, not number: a number box will not take the slash
        type="text" autoComplete="off" spellCheck={false}
        value={value} disabled={pending}
        placeholder={`/${total}`}
        aria-label={`Term ${termId} exam, as mark/total`}
        // the box itself carries a failed save: red, with the reason below
        aria-invalid={error ? true : undefined}
        onChange={(e) => setValue(e.target.value)}
        onBlur={save}
        onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }}
        className="h-8 w-24 text-right tabular-nums"
      />
      {error && <span role="alert" className="max-w-56 text-right text-xs text-[var(--danger)]">{error}</span>}
    </span>
  );
}
