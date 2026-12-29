"use client";

/**
 * The teacher's marks on one student's exam: a box for each question marked by
 * hand, and the totals, which follow as each mark is saved. Each box saves
 * itself. None of it reaches the student's page until the scores are released.
 */
import { createContext, useContext, useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { Input } from "@/components/ui/input";
import { formatMarks } from "@/lib/exam-builder/numbering";
import { setMark } from "@/lib/exam-sitting/actions";
import { isMark, scoreOf, type MarkSection, type Tally } from "@/lib/exam-sitting/marking";
import type { Marks } from "@/lib/exam-sitting/types";
import { cn } from "@/lib/utils";

const NO_NETWORK = "Not saved. Check your connection and try again.";
/** After the last key. Leaving the box saves at once. */
const SAVE_MS = 800;

type Shared = {
  candidateId: string;
  sections: MarkSection[];
  marks: Marks;
  keep: (id: string, value: number | null) => void;
};
const MarksContext = createContext<Shared | null>(null);

function useMarks(): Shared {
  const shared = useContext(MarksContext);
  if (!shared) throw new Error("Marks are shown inside MarksProvider.");
  return shared;
}

export function MarksProvider({ candidateId, sections, initial, children }: {
  candidateId: string;
  sections: MarkSection[];
  initial: Marks;
  children: ReactNode;
}) {
  const [marks, setMarks] = useState(initial);
  const shared = useMemo<Shared>(() => ({
    candidateId,
    sections,
    marks,
    keep: (id, value) => setMarks((was) => {
      const next = { ...was };
      if (value === null) delete next[id];
      else next[id] = value;
      return next;
    }),
  }), [candidateId, sections, marks]);
  return <MarksContext value={shared}>{children}</MarksContext>;
}

/** "1.5", "1,5" or empty (null: not marked). Undefined when it is not a number. */
function read(text: string): number | null | undefined {
  const t = text.trim().replace(",", ".");
  if (t === "") return null;
  return /^(\d+\.?\d*|\.\d+)$/.test(t) ? Number(t) : undefined;
}

type Status = { kind: "saving" | "saved" | "error"; text: string } | null;

/** Nothing to enter for a question worth no marks. */
export function MarkInput({ id, max, label }: { id: string; max: number; label: string }) {
  const { candidateId, marks, keep } = useMarks();
  const held = isMark(marks[id], max) ? marks[id] : null;
  const [text, setText] = useState(held === null ? "" : formatMarks(held));
  const [status, setStatus] = useState<Status>(null);
  /** The last value sent. Undefined after a failure, so the same one can be sent again. */
  const sent = useRef<number | null | undefined>(held);
  const turn = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const field = useId();
  useEffect(() => () => clearTimeout(timer.current), []);

  const save = async (typed: string, left: boolean) => {
    clearTimeout(timer.current);
    const value = read(typed);
    if (value === undefined || (value !== null && !isMark(value, max))) {
      // Part way through typing is not a mistake yet.
      if (left) setStatus({ kind: "error", text: `Not saved. Use 0 to ${formatMarks(max)}, in whole or half marks.` });
      return;
    }
    if (value === sent.current) return setStatus((s) => (s?.kind === "error" ? null : s));
    sent.current = value;
    const mine = ++turn.current;
    setStatus({ kind: "saving", text: "Saving" });
    let wrong: string | null = null;
    try {
      const res = await setMark(candidateId, id, value);
      if (!res.ok) wrong = res.error;
    } catch {
      wrong = NO_NETWORK;
    }
    if (wrong === null) keep(id, value);
    if (mine !== turn.current) return;
    if (wrong !== null) sent.current = undefined;
    setStatus(wrong === null ? { kind: "saved", text: "Saved" } : { kind: "error", text: wrong });
  };

  if (max <= 0) return null;
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
      <label htmlFor={field} className="font-semibold">Marks<span className="sr-only"> for {label}</span></label>
      {/* Not type="number": scrolling over one changes it, and it reads as empty when what is typed is not a number. */}
      <Input id={field} inputMode="decimal" autoComplete="off" value={text} className="h-9 w-16 text-center tabular-nums"
        aria-invalid={status?.kind === "error" || undefined} aria-describedby={`${field}-status`}
        onChange={(e) => {
          const typed = e.target.value;
          setText(typed);
          clearTimeout(timer.current);
          timer.current = setTimeout(() => void save(typed, false), SAVE_MS);
        }}
        onBlur={(e) => void save(e.target.value, true)}
        onKeyDown={(e) => { if (e.key === "Enter") void save(e.currentTarget.value, true); }} />
      <span className="tabular-nums">/ {formatMarks(max)}</span>
      <span id={`${field}-status`} aria-live="polite"
        className={cn("text-xs print:hidden", status?.kind === "error" ? "text-danger" : "text-muted-foreground")}>
        {status?.text}
      </span>
    </div>
  );
}

export function MarkTotals({ writing, released }: { writing: boolean; released: boolean }) {
  const { sections, marks } = useMarks();
  const score = scoreOf(sections, marks);
  if (score.sections.length === 0) return null;
  return (
    <section aria-labelledby="marks" className="grid gap-3 border border-line bg-card p-5">
      <h2 id="marks" className="text-lg font-semibold">Marks</h2>
      <dl className="grid gap-2 text-sm">
        {score.sections.map((s) => <Line key={s.id} label={s.title} tally={s} />)}
        <Line label="Total" tally={score} strong />
      </dl>
      <p className="text-sm text-muted-foreground">
        Multiple choice is marked for you.
        {writing && " It can still change while they write, so reload this page for the latest."}
        {released
          ? " The scores are released, so a mark you change here is what the student sees the next time they open their link."
          : " The student sees none of this until the exam is closed and you release the scores."}
      </p>
    </section>
  );
}

function Line({ label, tally, strong }: { label: string; tally: Tally; strong?: boolean }) {
  return (
    <div className={cn("flex flex-wrap justify-between gap-x-4 gap-y-0.5", strong && "border-t border-line pt-2 text-base font-semibold")}>
      <dt className="min-w-0 break-words">{label}</dt>
      <dd className="font-semibold tabular-nums">
        {formatMarks(tally.awarded)} / {formatMarks(tally.available)}
        {tally.unmarked > 0 && <span className="font-medium text-warn">, {tally.unmarked} to mark</span>}
      </dd>
    </div>
  );
}
