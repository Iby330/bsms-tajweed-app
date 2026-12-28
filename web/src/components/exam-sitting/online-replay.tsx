"use client";

/**
 * A written answer played back edit by edit: a slider over every step, with
 * the text as it stood, what the step did and when. Closed until asked for,
 * and the steps are only worked out then.
 */
import { useEffect, useId, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Pause, Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { clockSeconds } from "@/lib/exam-sitting/format";
import { replayFrames, type ReplayFrame } from "@/lib/exam-sitting/integrity";
import { stepsToEvents, type ReplayStep } from "@/lib/exam-sitting/replay";
import { cn } from "@/lib/utils";
import { ANSWER_FONT } from "./online-answer-font";

/** Slow enough to read a short answer, and about a minute at most for a long one. */
const stepMs = (steps: number) => Math.min(200, Math.max(25, 60_000 / steps));

export function OnlineReplay({ itemId, steps, label }: { itemId: string; steps: ReplayStep[]; label: string }) {
  const [open, setOpen] = useState(false);
  const panel = useId();
  if (steps.length === 0) return null;
  return (
    <div className="grid gap-3 print:hidden">
      <button type="button" aria-expanded={open} aria-controls={panel} onClick={() => setOpen(!open)}
        className="flex min-h-9 w-fit cursor-pointer items-center gap-1 rounded-sm text-sm font-medium text-brand underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
        <ChevronRight className={cn("size-4", open && "rotate-90")} aria-hidden /> Replay how this answer was written
        <span className="sr-only">, {label}</span>
      </button>
      <div id={panel} hidden={!open}>{open && <Player itemId={itemId} steps={steps} />}</div>
    </div>
  );
}

function Player({ itemId, steps }: { itemId: string; steps: ReplayStep[] }) {
  const frames = useMemo(() => replayFrames(itemId, stepsToEvents(itemId, steps)), [itemId, steps]);
  const last = frames.length - 1;
  const [at, setAt] = useState(0);
  const [wantsPlay, setWantsPlay] = useState(false);
  const playing = wantsPlay && at < last;

  useEffect(() => {
    if (!playing) return;
    const timer = setInterval(() => setAt((n) => Math.min(n + 1, last)), stepMs(last + 1));
    return () => clearInterval(timer);
  }, [playing, last]);

  const go = (n: number) => {
    setWantsPlay(false);
    setAt(Math.min(last, Math.max(0, n)));
  };
  const play = () => {
    if (playing) return setWantsPlay(false);
    if (at >= last) setAt(0);
    setWantsPlay(true);
  };

  const frame = frames[at];
  const pos = steps[at][1];
  const where = `Step ${at + 1} of ${frames.length}, ${clockSeconds(frame.t)}`;
  return (
    <div className="grid gap-3 border border-line p-3">
      <div className="flex items-center gap-2">
        <Button variant="outline" size="lg" onClick={play} disabled={last === 0}>
          {playing ? <Pause aria-hidden /> : <Play aria-hidden />} {playing ? "Pause" : "Play"}
        </Button>
        <Button variant="ghost" size="icon-lg" aria-label="One step back" disabled={at === 0} onClick={() => go(at - 1)}><ChevronLeft aria-hidden /></Button>
        <input type="range" min={0} max={last} value={at} aria-label="Step" aria-valuetext={where}
          onChange={(e) => go(Number(e.target.value))} className="h-9 min-w-0 flex-1 cursor-pointer accent-[var(--brand)]" />
        <Button variant="ghost" size="icon-lg" aria-label="One step on" disabled={at === last} onClick={() => go(at + 1)}><ChevronRight aria-hidden /></Button>
      </div>
      <p className="text-sm text-muted-foreground">
        <span className="tabular-nums">{where}.</span>{" "}
        <span className={cn(frame.kind === "paste" && "font-semibold text-warn")} dir="auto">{whatHappened(frame)}</span>
      </p>
      <p dir="auto" data-testid="replay-text" style={{ fontFamily: ANSWER_FONT }}
        className="min-h-12 bg-muted px-3 py-2 break-words whitespace-pre-wrap">
        {frame.text.slice(0, pos)}
        {frame.ins && (
          <mark className={cn("text-inherit", frame.kind === "paste" ? "bg-warn/30" : "bg-brand/28")}>
            {frame.text.slice(pos, pos + frame.ins.length)}
          </mark>
        )}
        {frame.text.slice(pos + frame.ins.length)}
      </p>
    </div>
  );
}

const SHOWN = 60;
const quote = (s: string) => `“${s.length > SHOWN ? `${s.slice(0, SHOWN)}…` : s}”`;
const chars = (n: number) => `${n} ${n === 1 ? "character" : "characters"}`;

/** What one step did. Exported for tests. */
export function whatHappened({ kind, ins, del }: ReplayFrame): string {
  if (kind === "delete") return `Deleted ${quote(del)}`;
  if (!ins) return del ? `Took out ${quote(del)}` : "Nothing changed";
  const over = del ? ` in place of ${quote(del)}` : "";
  if (kind === "paste") return `Pasted ${chars(ins.length)}${over}`;
  if (kind === "other") return `Undo, redo or a spelling fix put in ${quote(ins)}${over}`;
  if (ins === "\n" && !del) return "Started a new line";
  if (ins === " " && !del) return "Typed a space";
  return `Typed ${quote(ins)}${over}`;
}
