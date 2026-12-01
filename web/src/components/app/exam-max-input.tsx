"use client";

import { useState, useTransition } from "react";
import { Input } from "@/components/ui/input";
import { setExamMax } from "@/lib/exams/actions";

/** What one term's exam is marked out of. Saves on leaving the box, as the
 *  exam mark itself does; a refused save turns the box red and says why. */
export function ExamMaxInput({
  termId, initial, compact = false,
}: {
  termId: number;
  initial: number;
  /** Beside a student's own mark, as "mark / total": no term label, and the
   *  reason for a refused save sits under the pair. */
  compact?: boolean;
}) {
  const [value, setValue] = useState(String(initial));
  const [saved, setSaved] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const input = (
    <Input
      type="number" min={1} max={1000} step="1" inputMode="numeric"
      value={value} disabled={pending}
      aria-label={compact ? `Term ${termId} exam total` : undefined}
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
      className={compact ? "h-8 w-16 text-right tabular-nums" : "h-8 w-20 text-right tabular-nums"}
    />
  );
  const alert = error && <span role="alert" className="text-xs text-[var(--danger)]">{error}</span>;
  if (compact) {
    return (
      <>
        <span className="text-muted-foreground" aria-hidden>/</span>
        {input}
        {alert && <span className="basis-full text-right">{alert}</span>}
      </>
    );
  }
  return (
    <label className="flex flex-col gap-1.5">
      <span className="label">Term {termId}</span>
      <span className="flex items-center gap-2">
        <span className="text-sm text-muted-foreground">out of</span>
        {input}
      </span>
      {alert}
    </label>
  );
}
