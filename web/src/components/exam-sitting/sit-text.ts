/** The words and small sums on the student's page. No React, so each has a test. */
import { formatMarks } from "@/lib/exam-builder/numbering";
import type { Answer, CandidateState, SittingState, StudentSection } from "@/lib/exam-sitting/types";

export type Screen = "closed" | "handed-in" | "locked" | "start" | "exam";

/** Closed wins over everything; work handed in stays handed in if the time is then moved. */
export function screenFor(sitting: SittingState, candidate: CandidateState): Screen {
  if (sitting === "closed") return "closed";
  if (candidate === "handed_in") return "handed-in";
  if (sitting === "locked") return "locked";
  return candidate === "waiting" ? "start" : "exam";
}

const opening = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/London", weekday: "long", day: "numeric", month: "long",
  hour: "numeric", minute: "2-digit", hourCycle: "h12",
});

/** "Monday 29 December at 6:00 pm, UK time", whatever the reader's own clock or browser. */
export function openingWords(iso: string): string {
  const p = Object.fromEntries(opening.formatToParts(new Date(iso)).map((x) => [x.type, x.value]));
  return `${p.weekday} ${p.day} ${p.month} at ${p.hour}:${p.minute} ${p.dayPeriod.toLowerCase()}, UK time`;
}

/** "2 days 3 hours 4 minutes", then "3 hours 4 minutes 5 seconds" on the last day. */
export function countdownWords(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const days = Math.floor(total / 86_400);
  const parts: [number, string][] = [
    [days, "day"],
    [Math.floor((total % 86_400) / 3600), "hour"],
    [Math.floor((total % 3600) / 60), "minute"],
    ...(days ? [] : [[total % 60, "second"] as [number, string]]),
  ];
  const from = parts.findIndex(([n]) => n > 0);
  if (from < 0) return "0 seconds";
  return parts.slice(from).map(([n, unit]) => `${n} ${unit}${n === 1 ? "" : "s"}`).join(" ");
}

export function isAnswered(answer: Answer | undefined): boolean {
  if (!answer) return false;
  return "text" in answer ? answer.text.trim() !== "" : answer.choices.length > 0;
}

/** Some titles already end with their marks, as on the printed paper. */
const ENDS_WITH_MARKS = /\d+(?:\.\d+)?\s*marks?\s*\)?\s*$/i;

export function sectionHeading({ title, marksTotal }: Pick<StudentSection, "title" | "marksTotal">): string {
  const t = title.trim();
  return ENDS_WITH_MARKS.test(t) ? t : `${t} (${formatMarks(marksTotal)} ${marksTotal === 1 ? "mark" : "marks"})`;
}

export function unansweredWords(left: number): string {
  if (left === 0) return "Every question has an answer.";
  return left === 1 ? "1 question has no answer yet." : `${left} questions have no answer yet.`;
}
