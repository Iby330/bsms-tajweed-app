"use client";

import { useState, useTransition } from "react";
import { Input } from "@/components/ui/input";
import { setExamScore } from "@/lib/exams/actions";

/**
 * One student's exam for one term: the mark, and what it is out of.
 *
 * Two boxes because papers differ between students, so the total is this
 * student's own. It starts as the term's usual total and only becomes theirs
 * when changed. Both save together when either box is left; the total is
 * kept on the mark, so with no mark yet it is held here until one is typed.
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
  const [mark, setMark] = useState(initial === null ? "" : String(initial));
  const [outOf, setOutOf] = useState(String(initialOutOf ?? termMax));
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const save = () => {
    // An emptied total goes back to the term's: an exam is always out of something.
    const total = outOf.trim() === "" ? termMax : Number(outOf);
    if (outOf.trim() === "") setOutOf(String(termMax));
    const score = mark.trim() === "" ? null : Number(mark);
    startTransition(async () => {
      const { error } = await setExamScore(studentId, termId, score, total);
      setError(error);
    });
  };

  return (
    <span className="flex flex-wrap items-center justify-end gap-1.5">
      <Input
        type="number" min={0} step="0.5" inputMode="decimal"
        value={mark} disabled={pending}
        placeholder="mark"
        aria-label={`Term ${termId} exam mark`}
        // the box itself carries a failed save: red, with the reason below
        aria-invalid={error ? true : undefined}
        onChange={(e) => setMark(e.target.value)}
        onBlur={save}
        className="h-8 w-20 text-right tabular-nums"
      />
      <span className="text-muted-foreground" aria-hidden>/</span>
      <Input
        type="number" min={1} max={1000} step="0.5" inputMode="decimal"
        value={outOf} disabled={pending}
        aria-label={`Term ${termId} exam total for this student`}
        aria-invalid={error ? true : undefined}
        onChange={(e) => setOutOf(e.target.value)}
        onBlur={save}
        className="h-8 w-16 text-right tabular-nums"
      />
      {error && <span role="alert" className="basis-full text-right text-xs text-[var(--danger)]">{error}</span>}
    </span>
  );
}
