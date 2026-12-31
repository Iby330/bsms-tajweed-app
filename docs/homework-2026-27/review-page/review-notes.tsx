import type { ReactNode } from "react";
import { rows, paper } from "review:data";
import { MixedText } from "@/components/app/mixed-text";
import { fmtMarks, type StudentQuestion } from "@/lib/homework/logic";

const marks = (n: number) => `${fmtMarks(n)} mark${n === 1 ? "" : "s"}`;

/** What teachers see and students do not, under one question. */
function ReviewNote({ q }: { q: StudentQuestion }) {
  const rubric = rows.find((r) => r.position === q.position)?.rubric ?? [];
  const note = paper.notes?.[String(q.position)];
  if (!rubric.length && !note) return null;
  return (
    <aside className="box c12 review-only" data-review-note={q.position}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="label">{rubric.length ? "Mark scheme" : "Note for teachers"}</span>
        <span className="label">Not shown to students</span>
      </div>
      {rubric.length > 0 && (
        <ul className="space-y-1.5 text-sm" data-mark-scheme>
          {rubric.map((c) => (
            <li key={c.id} className="flex items-start justify-between gap-4">
              <MixedText text={c.desc} className="min-w-0 flex-1" />
              <span className="shrink-0 tabular-nums text-muted-foreground">{marks(c.marks)}</span>
            </li>
          ))}
        </ul>
      )}
      {note && <p className={rubric.length ? "review-flag text-sm" : "text-sm"}>{note}</p>}
    </aside>
  );
}

/** Wrapped round each question by the transform in build.mjs. */
export function ReviewBlock({ qs, children }: { qs: StudentQuestion[]; children: ReactNode }) {
  return <>{children}{qs.map((q) => <ReviewNote key={q.id} q={q} />)}</>;
}
