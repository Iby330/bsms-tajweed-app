/**
 * Times, lengths of time and devices in words, for the teacher's sitting
 * pages. Clock times are the UK's, whatever the reader's own. Built from
 * parts, so the server and the browser write exactly the same text.
 */
import { londonIso, londonParts, pad } from "@/components/app/schedule/dates";
import type { SittingState } from "./types";

type When = number | string;
const ms = (w: When) => (typeof w === "number" ? w : Date.parse(w));

const TZ = "Europe/London";
const clockFmt = new Intl.DateTimeFormat("en-GB", {
  timeZone: TZ, hourCycle: "h23", hour: "2-digit", minute: "2-digit", second: "2-digit",
});
const dayFmt = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, weekday: "long", day: "numeric", month: "long" });

function clockParts(w: When) {
  const p = Object.fromEntries(clockFmt.formatToParts(new Date(ms(w))).map((x) => [x.type, x.value]));
  const h = Number(p.hour);
  return { h: h % 12 || 12, mi: p.minute, s: p.second, half: h < 12 ? "am" : "pm" };
}

/** "6:14:32 pm" */
export function clockSeconds(w: When): string {
  const { h, mi, s, half } = clockParts(w);
  return `${h}:${mi}:${s} ${half}`;
}

/** "6:14 pm" */
export function clock(w: When): string {
  const { h, mi, half } = clockParts(w);
  return `${h}:${mi} ${half}`;
}

/** "Monday 29 December" */
export function longDay(w: When): string {
  const p = Object.fromEntries(dayFmt.formatToParts(new Date(ms(w))).map((x) => [x.type, x.value]));
  return `${p.weekday} ${p.day} ${p.month}`;
}

function sameDay(a: When, b: When): boolean {
  const [x, y] = [londonParts(ms(a)), londonParts(ms(b))];
  return x.y === y.y && x.mo === y.mo && x.d === y.d;
}

/** Just the time when it is today, the day as well when it is not. */
function sinceWhen(w: When, now: When): string {
  return sameDay(w, now) ? clock(w) : `${longDay(w)} at ${clock(w)}`;
}

/** Where a sitting stands, in one sentence. */
export function stateSentence(
  s: { state: SittingState; opens_at: string | null; closed_at: string | null },
  now: When,
): string {
  if (s.state === "closed") return s.closed_at ? `Closed ${sameDay(s.closed_at, now) ? "at " : "on "}${sinceWhen(s.closed_at, now)}.` : "Closed.";
  if (s.state === "open") return s.opens_at ? `Open since ${sinceWhen(s.opens_at, now)}.` : "Open.";
  return s.opens_at
    ? `Locked. Opens ${longDay(s.opens_at)} at ${clock(s.opens_at)}, UK time.`
    : "Locked. No opening time set yet.";
}

/** 130000 → "2 min 10 s". Seconds are left out from an hour up. */
export function duration(length: number): string {
  const total = Math.max(0, Math.floor(length / 1000));
  const h = Math.floor(total / 3600);
  const min = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h) return min ? `${h} h ${min} min` : `${h} h`;
  if (min) return s ? `${min} min ${s} s` : `${min} min`;
  return `${s} s`;
}

/** The same in one unit: "12 s", "2 min", "3 h", "2 days". For "last seen". */
export function roughly(length: number): string {
  const s = Math.max(0, Math.floor(length / 1000));
  if (s < 60) return `${s} s`;
  if (s < 3600) return `${Math.floor(s / 60)} min`;
  if (s < 48 * 3600) return `${Math.floor(s / 3600)} h`;
  return `${Math.floor(s / 86400)} days`;
}

/** An instant as the values of a date box and a time box, on the UK clock. */
export function londonFields(iso: string | null): { date: string; time: string } {
  if (!iso) return { date: "", time: "" };
  const p = londonParts(Date.parse(iso));
  return { date: `${p.y}-${pad(p.mo)}-${pad(p.d)}`, time: `${pad(p.h)}:${pad(p.mi)}` };
}

/** A date box and a time box, read as the UK clock, as an instant. Null when either is not filled in. */
export function fromLondonFields(date: string, time: string): string | null {
  const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  const t = /^(\d{2}):(\d{2})/.exec(time);
  if (!d || !t) return null;
  return londonIso(+d[1], +d[2], +d[3], +t[1], +t[2]);
}

// Order matters: most browsers also claim to be Chrome, and Chrome to be Safari.
const BROWSERS: [RegExp, string][] = [
  [/Edg(e|A|iOS)?\//, "Edge"],
  [/OPR\/|OPT\//, "Opera"],
  [/SamsungBrowser\//, "Samsung Internet"],
  [/Firefox\/|FxiOS\//, "Firefox"],
  [/Chrome\/|CriOS\//, "Chrome"],
  [/Safari\//, "Safari"],
];
const SYSTEMS: [RegExp, string][] = [
  [/iPhone/, "iPhone"],
  [/iPad/, "iPad"],
  [/Android/, "Android"],
  [/Windows/, "Windows"],
  [/CrOS/, "Chromebook"],
  [/Macintosh|Mac OS X/, "Mac"],
  [/Linux/, "Linux"],
];

/** "Chrome on Windows". An iPad often calls itself a Mac, which cannot be told apart here. */
export function device(userAgent: string | null): string {
  const find = (list: [RegExp, string][]) => list.find(([re]) => re.test(userAgent ?? ""))?.[1];
  const browser = find(BROWSERS);
  const system = find(SYSTEMS);
  if (browser && system) return `${browser} on ${system}`;
  return browser ?? system ?? "Not known";
}
