/** Sending a written answer's edits to the browser: small rows, turned back into events there. */
import type { SitEvent } from "./types";

/** `[time, position, deleted, inserted, inputType]` */
export type ReplayStep = [t: number, pos: number, del: string, ins: string, inputType: string];

export function replaySteps(itemId: string, events: SitEvent[]): ReplayStep[] {
  const seen = new Set<number>();
  return [...events].sort((a, b) => a.seq - b.seq).flatMap((e): ReplayStep[] => {
    if (e.type !== "edit" || e.item !== itemId || seen.has(e.seq)) return [];
    seen.add(e.seq);
    const { pos, del, ins, inputType } = e.data;
    if (typeof pos !== "number" || typeof del !== "string" || typeof ins !== "string") return [];
    return [[e.t, pos, del, ins, typeof inputType === "string" ? inputType : ""]];
  });
}

export function stepsToEvents(itemId: string, steps: ReplayStep[]): SitEvent[] {
  return steps.map(([t, pos, del, ins, inputType], i) => ({
    seq: i + 1, t, item: itemId, type: "edit", data: { pos, del, ins, inputType },
  }));
}
