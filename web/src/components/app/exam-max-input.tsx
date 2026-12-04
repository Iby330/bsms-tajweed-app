"use client";

import { useState, useTransition } from "react";
import { Input } from "@/components/ui/input";
import { setClassExamMax, setExamMax } from "@/lib/exams/actions";

/**
 * What one term's exam is usually marked out of. With `classId`, that class's
 * total (the teacher's own class, on My students): it moves only that class.
 * Without, the programme's, for a teacher with no class of their own.
 *
 * A student can still have their own total on their page. Saves on leaving
 * the box, as the exam mark itself does; a refused save turns the box red and
 * says why. With a class, an emptied box goes back to the programme's total
 * (`fallback`); without one it goes back to what it was, since a term always
 * has a total.
 */
export function ExamMaxInput({
  termId, initial, classId, fallback,
}: {
  termId: number;
  initial: number;
  classId?: string;
  /** The programme's total for the term: what a class follows with none of its own. */
  fallback?: number;
}) {
  const [value, setValue] = useState(String(initial));
  const [saved, setSaved] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const save = () => {
    const empty = value.trim() === "";
    if (empty && !classId) { setValue(String(saved)); setError(null); return; }
    const n = empty ? (fallback ?? saved) : Number(value);
    if (empty) setValue(String(n));
    if (n === saved) { setError(null); return; }
    startTransition(async () => {
      const { error } = classId
        ? await setClassExamMax(classId, termId, empty ? null : n)
        : await setExamMax(termId, n);
      setError(error);
      if (!error) setSaved(n);
    });
  };

  return (
    <label className="flex flex-col gap-1.5">
      <span className="label">Term {termId}</span>
      <span className="flex items-center gap-2">
        <span className="text-sm text-muted-foreground">out of</span>
        <Input
          type="number" min={1} max={1000} step="0.5" inputMode="decimal"
          value={value} disabled={pending}
          aria-label={`Term ${termId} exam total`}
          aria-invalid={error ? true : undefined}
          onChange={(e) => setValue(e.target.value)}
          onBlur={save}
          onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }}
          className="h-8 w-20 text-right tabular-nums"
        />
      </span>
      {error && <span role="alert" className="text-xs text-[var(--danger)]">{error}</span>}
    </label>
  );
}
