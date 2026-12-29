"use client";

import { useSyncExternalStore, type ReactNode } from "react";
import { formatMarks } from "@/lib/exam-builder/numbering";
import type { StudentScores } from "@/lib/exam-sitting/marking";
import type { CandidateState } from "@/lib/exam-sitting/types";
import { SitCard } from "./sit-card";
import { browserStore, readMirror } from "./sit-recorder";
import { useSitWatch } from "./sit-watch";

const never = () => () => {};

/**
 * Handed in, or closed. It still asks the server now and then, because a
 * teacher can let a student back in or open the exam again.
 */
export function SitEnded({ token, candidateId, title, name, sitting, candidate, opensAt, scores = null }: {
  token: string;
  candidateId: string;
  title: string;
  name: string;
  sitting: "locked" | "open" | "closed";
  candidate: CandidateState;
  opensAt: string | null;
  /** Null until the exam is closed and the teacher has released them. */
  scores?: StudentScores | null;
}) {
  useSitWatch({ token, sitting, candidate, opensAt, everyMs: 30_000 });
  // Answers this device never got through before the exam closed. Saying they
  // were saved would not be true, and the teacher can still open it again.
  const unsent = useSyncExternalStore(
    never,
    () => Object.keys(readMirror(browserStore(), candidateId).answers).length > 0,
    () => false,
  );

  return (
    <SitCard title={title} name={name}>
      {sitting === "closed" ? (
        <>
          <p className="text-lg font-bold">This exam has closed.</p>
          {candidate === "waiting" ? null : unsent && candidate === "sitting" ? (
            <p>
              Your answers were saved, but your last changes did not reach us in time. They are still on this device.
              Tell your teacher, and do not clear your browser.
            </p>
          ) : (
            <p>Your answers were saved.</p>
          )}
          {scores && <Scores scores={scores} />}
        </>
      ) : (
        <>
          <p className="text-lg font-bold">Your answers are in.</p>
          <p>You can close this page.</p>
        </>
      )}
    </SitCard>
  );
}

function Scores({ scores: { sections, total } }: { scores: StudentScores }) {
  return (
    <section aria-labelledby="scores" className="space-y-3 border-t border-border pt-5">
      <h2 id="scores" className="text-lg font-bold">Your scores</h2>
      <dl className="divide-y divide-border">
        {sections.map((s, i) => (
          <Row key={i} label={s.title}>
            {s.awarded === null
              ? <span className="text-muted-foreground">Not marked yet</span>
              : `${formatMarks(s.awarded)} / ${formatMarks(s.available)}`}
          </Row>
        ))}
        {total && <Row label="Total" strong>{formatMarks(total.awarded)} / {formatMarks(total.available)}</Row>}
      </dl>
    </section>
  );
}

function Row({ label, strong, children }: { label: string; strong?: boolean; children: ReactNode }) {
  return (
    <div className={strong ? "flex justify-between gap-4 py-2.5 text-lg font-bold" : "flex justify-between gap-4 py-2.5"}>
      <dt className="min-w-0 break-words">{label}</dt>
      <dd className="shrink-0 font-bold tabular-nums">{children}</dd>
    </div>
  );
}
