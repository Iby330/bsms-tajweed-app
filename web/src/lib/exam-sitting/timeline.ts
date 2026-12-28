/** What happened to the page during a sitting, as a list a teacher reads. */
import { awayPeriods, shotWords } from "./integrity";
import { duration } from "./format";
import type { SitEvent, SitEventType } from "./types";

export type Moment = { t: number; text: string };

const RETURNS: ReadonlySet<SitEventType> = new Set(["visible", "winfocus", "start", "handin"]);

export function pageTimeline(events: SitEvent[]): Moment[] {
  const log = [...events].sort((a, b) => a.seq - b.seq).filter((e, i, all) => i === 0 || e.seq !== all[i - 1].seq);
  const returns = new Set(log.filter((e) => RETURNS.has(e.type)).map((e) => e.t));
  const away = awayPeriods(log).flatMap((p): Moment[] => {
    // A period with no return runs to the last event of any kind, or the last before a reload.
    if (!returns.has(p.to)) return [{ t: p.from, text: "Left the page. The record does not show them coming back." }];
    return [
      { t: p.from, text: "Left the page" },
      { t: p.to, text: `Came back after ${duration(p.ms)}` },
    ];
  });
  const marks = log.flatMap((e): Moment[] => {
    if (e.type === "start") return [{ t: e.t, text: "Started the exam" }];
    if (e.type === "resume") return [{ t: e.t, text: "Opened the page again after a reload" }];
    if (e.type === "handin") return [{ t: e.t, text: "Handed in" }];
    if (e.type === "shot") return [{ t: e.t, text: shotWords(e) }];
    if (e.type === "print") return [{ t: e.t, text: "Opened the print window" }];
    // Copied from one question, it is shown under that question.
    if (e.type === "qcopy" && e.item === null && typeof e.data.text === "string") {
      return [{ t: e.t, text: `Copied from the exam page: “${e.data.text}”` }];
    }
    return [];
  });
  // Stable, so coming back is listed before the hand-in that showed it.
  return [...away, ...marks].sort((a, b) => a.t - b.t);
}
