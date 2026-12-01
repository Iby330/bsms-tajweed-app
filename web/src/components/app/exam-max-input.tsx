"use client";

import { useState, useTransition } from "react";
import { Input } from "@/components/ui/input";
import { setExamMax } from "@/lib/exams/actions";

/** What one term's exam is usually marked out of (a student can have their
 *  own total on their page). Saves on leaving the box, as the
 *  exam mark itself does; a refused save turns the box red and says why. */
export function ExamMaxInput({ termId, initial }: { termId: number; initial: number }) {
  const [value, setValue] = useState(String(initial));
  const [saved, setSaved] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  return (
    <label className="flex flex-col gap-1.5">
      <span className="label">Term {termId}</span>
      <span className="flex items-center gap-2">
        <span className="text-sm text-muted-foreground">out of</span>
        <Input
          type="number" min={1} max={1000} step="1" inputMode="numeric"
          value={value} disabled={pending}
          aria-invalid={error ? true : undefined}
          onChange={(e) => setValue(e.target.value)}
          onBlur={() => {
            const n = Number(value);
            // An emptied box goes back to what it was: a term always has a total.
            if (value.trim() === "") { setValue(String(saved)); setError(null); return; }
            if (n === saved) { setError(null); return; }
            startTransition(async () => {
              const { error } = await setExamMax(termId, n);
              setError(error);
              if (!error) setSaved(n);
            });
          }}
          className="h-8 w-20 text-right tabular-nums"
        />
      </span>
      {error && <span role="alert" className="text-xs text-[var(--danger)]">{error}</span>}
    </label>
  );
}
