"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef } from "react";
import type { CandidateState, SittingState } from "@/lib/exam-sitting/types";
import { syncWith } from "./sit-api";

/** Leaves a refresh time to arrive before asking for another. */
const REFRESH_MS = 4_000;

/**
 * For the screens with nothing to save: ask the server how things stand every
 * `everyMs`, and when that is not what is on the screen, load the right one.
 * A hidden tab does not ask, and asks at once when it is looked at again.
 * Returns the check, for a caller that knows the time has come.
 */
export function useSitWatch({ token, sitting, candidate, opensAt, everyMs }: {
  token: string;
  sitting: SittingState;
  candidate: CandidateState;
  opensAt: string | null;
  everyMs: number;
}): () => void {
  const router = useRouter();
  const quietUntil = useRef(0);

  const check = useCallback(() => {
    if (Date.now() < quietUntil.current) return;
    quietUntil.current = Infinity;
    syncWith(token)({}, { signal: AbortSignal.timeout(15_000) }).then(
      (r) => {
        const moved = r === "gone" || (r.ok && (r.state !== sitting || r.candidate !== candidate || r.opensAt !== opensAt));
        quietUntil.current = moved ? Date.now() + REFRESH_MS : 0;
        if (moved) router.refresh();
      },
      () => {
        quietUntil.current = 0;
      },
    );
  }, [token, sitting, candidate, opensAt, router]);

  useEffect(() => {
    const look = () => {
      if (document.visibilityState !== "hidden") check();
    };
    const id = setInterval(look, everyMs);
    document.addEventListener("visibilitychange", look);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", look);
    };
  }, [check, everyMs]);

  return check;
}
