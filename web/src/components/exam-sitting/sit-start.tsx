"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { MixedText } from "@/components/app/mixed-text";
import { Button } from "@/components/ui/button";
import { syncWith } from "./sit-api";
import { SitCard } from "./sit-card";
import { markStarted } from "./sit-recorder";
import { useSitWatch } from "./sit-watch";

/**
 * The exam is open and this student has not begun. Starting is a button and a
 * POST, because a mail scanner opens every link it is sent.
 */
export function SitStart({ token, candidateId, title, name, notes, opensAt }: {
  token: string;
  candidateId: string;
  title: string;
  name: string;
  notes: string[];
  opensAt: string | null;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  useSitWatch({ token, sitting: "open", candidate: "waiting", opensAt, everyMs: 20_000 });

  async function start() {
    setBusy(true);
    setFailed(false);
    try {
      const reply = await syncWith(token)(
        // The first event there is, so it is always number 1.
        { start: true, events: [{ seq: 1, t: Date.now(), item: null, type: "start", data: {} }] },
        { signal: AbortSignal.timeout(15_000) },
      );
      if (reply !== "gone" && !reply.ok) throw new Error(reply.error);
      if (reply !== "gone" && reply.candidate === "sitting") markStarted(candidateId);
      // Started, or closed in the meantime: either way the server knows the screen.
      router.refresh();
    } catch {
      setBusy(false);
      setFailed(true);
    }
  }

  return (
    <SitCard title={title} name={name}>
      {notes.length > 0 ? (
        <section className="space-y-2">
          <h2 className="text-base">Notes</h2>
          <ol className="list-decimal space-y-1 pl-5">
            {notes.map((n, i) => (
              <li key={i}>
                <MixedText text={n} variant="auto" />
              </li>
            ))}
          </ol>
        </section>
      ) : null}
      <section className="space-y-2">
        <h2 className="text-base">What this page records</h2>
        <p>
          This page records everything you type, paste, delete and change in each answer, and anything you copy. It
          also records when you leave this page and when you come back, the size of the window and whether a second
          screen is connected, and attempts to take a screenshot or print, where it can see them. Your teacher sees
          this record.
        </p>
        <p>Your answers save by themselves as you write.</p>
      </section>
      <Button size="lg" className="h-11 w-full px-8 text-base sm:w-auto" disabled={busy} onClick={start}>
        {busy ? "Starting" : "Start the exam"}
      </Button>
      <p role="alert" className="text-sm text-destructive empty:hidden">
        {failed ? "That did not go through. Check your connection and try again." : ""}
      </p>
    </SitCard>
  );
}
