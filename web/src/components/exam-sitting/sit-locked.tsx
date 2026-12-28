"use client";

import { useEffect, useState } from "react";
import type { CandidateState } from "@/lib/exam-sitting/types";
import { SitCard } from "./sit-card";
import { countdownWords, openingWords } from "./sit-text";
import { useSitWatch } from "./sit-watch";

/** Before the opening time. Moves on by itself, so nobody has to know to reload. */
export function SitLocked({ token, title, name, opensAt, now, candidate }: {
  token: string;
  title: string;
  name: string;
  opensAt: string | null;
  /** The server's clock when it drew this, epoch ms. The countdown runs from it, not from the student's clock. */
  now: number;
  candidate: CandidateState;
}) {
  const opens = opensAt === null ? null : Date.parse(opensAt);
  const check = useSitWatch({ token, sitting: "locked", candidate, opensAt, everyMs: 15_000 });
  const [clock, setClock] = useState(now);

  useEffect(() => {
    const drawn = Date.now();
    const id = setInterval(() => {
      const at = now + Date.now() - drawn;
      setClock(at);
      if (opens !== null && at >= opens) check();
    }, 1000);
    return () => clearInterval(id);
  }, [now, opens, check]);

  return (
    <SitCard title={title} name={name}>
      {opensAt === null || opens === null ? (
        <p>Your teacher has not set a time yet.</p>
      ) : (
        <>
          <p>
            It opens on <b>{openingWords(opensAt)}</b>.
          </p>
          <p role="timer" className="text-xl font-bold tabular-nums">
            {clock >= opens ? "Opening now" : countdownWords(opens - clock)}
          </p>
        </>
      )}
      <p className="text-sm text-muted-foreground">Keep this page open. It will move on by itself when the exam opens.</p>
    </SitCard>
  );
}
