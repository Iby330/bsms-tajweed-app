/** Where a sitting or a student stands, as a pill. Said in words: the colour only helps. */
import type { ReactNode } from "react";
import { clock, longDay } from "@/lib/exam-sitting/format";
import type { CandidateState, SittingState } from "@/lib/exam-sitting/types";
import { cn } from "@/lib/utils";

const TONES = {
  ok: "bg-ok/15 text-ok",
  brand: "bg-brand/15 text-brand",
  warn: "bg-warn/15 text-warn",
  danger: "bg-danger/15 text-danger",
  quiet: "bg-muted text-muted-foreground",
} as const;

export function Pill({ tone, children, className }: { tone: keyof typeof TONES; children: ReactNode; className?: string }) {
  return (
    <span className={cn("inline-flex w-fit items-center rounded-full px-2.5 py-0.5 text-xs font-semibold", TONES[tone], className)}>
      {children}
    </span>
  );
}

export function SittingPill({ state, opensAt }: { state: SittingState; opensAt: string | null }) {
  if (state === "open") return <Pill tone="ok">Open</Pill>;
  if (state === "closed") return <Pill tone="quiet">Closed</Pill>;
  return <Pill tone="brand">{opensAt ? `Locked until ${longDay(opensAt)}, ${clock(opensAt)}` : "Locked"}</Pill>;
}

export function CandidatePill({ state }: { state: CandidateState }) {
  if (state === "handed_in") return <Pill tone="ok">Handed in</Pill>;
  if (state === "sitting") return <Pill tone="brand">Sitting</Pill>;
  return <Pill tone="quiet">Not started</Pill>;
}
