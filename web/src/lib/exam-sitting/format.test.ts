import { describe, expect, it } from "vitest";
import {
  clock, clockSeconds, device, duration, fromLondonFields, londonFields, longDay, roughly, stateSentence,
} from "./format";

const WINTER = "2026-12-29T18:14:32Z";
const SUMMER = "2026-07-01T18:14:32Z";

describe("clock times", () => {
  it("are the UK's, summer and winter", () => {
    expect(clockSeconds(WINTER)).toBe("6:14:32 pm");
    expect(clock(SUMMER)).toBe("7:14 pm");
    expect(clock("2026-12-29T00:05:00Z")).toBe("12:05 am");
    expect(clock("2026-12-29T12:05:00Z")).toBe("12:05 pm");
    expect(longDay(WINTER)).toBe("Tuesday 29 December");
  });
});

describe("stateSentence", () => {
  const now = "2026-12-29T20:00:00Z";
  it("says where the exam stands", () => {
    expect(stateSentence({ state: "locked", opens_at: null, closed_at: null }, now)).toBe("Locked. No opening time set yet.");
    expect(stateSentence({ state: "locked", opens_at: "2026-12-30T18:00:00Z", closed_at: null }, now))
      .toBe("Locked. Opens Wednesday 30 December at 6:00 pm, UK time.");
    expect(stateSentence({ state: "open", opens_at: "2026-12-29T18:00:00Z", closed_at: null }, now)).toBe("Open since 6:00 pm.");
    expect(stateSentence({ state: "closed", opens_at: null, closed_at: "2026-12-29T19:42:00Z" }, now)).toBe("Closed at 7:42 pm.");
    expect(stateSentence({ state: "closed", opens_at: null, closed_at: "2026-12-28T19:42:00Z" }, now))
      .toBe("Closed on Monday 28 December at 7:42 pm.");
  });
});

describe("lengths of time", () => {
  it("in full and roughly", () => {
    expect([0, 9_999, 60_000, 130_000, 3_600_000, 3_900_000, -5].map(duration))
      .toEqual(["0 s", "9 s", "1 min", "2 min 10 s", "1 h", "1 h 5 min", "0 s"]);
    expect([12_000, 125_000, 7_300_000, 200_000_000].map(roughly)).toEqual(["12 s", "2 min", "2 h", "2 days"]);
  });
});

describe("the opening time boxes", () => {
  it("read and write UK time, whatever the season", () => {
    expect(fromLondonFields("2026-12-29", "18:00")).toBe("2026-12-29T18:00:00.000Z");
    expect(fromLondonFields("2026-07-01", "18:00")).toBe("2026-07-01T17:00:00.000Z");
    expect(londonFields("2026-07-01T17:00:00.000Z")).toEqual({ date: "2026-07-01", time: "18:00" });
    expect(londonFields(null)).toEqual({ date: "", time: "" });
    expect(fromLondonFields("", "18:00")).toBeNull();
    expect(fromLondonFields("2026-07-01", "")).toBeNull();
  });
});

describe("device", () => {
  const CHROME = "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
  it.each([
    [`Mozilla/5.0 (Windows NT 10.0; Win64; x64) ${CHROME}`, "Chrome on Windows"],
    [`Mozilla/5.0 (Windows NT 10.0; Win64; x64) ${CHROME} Edg/131.0.0.0`, "Edge on Windows"],
    [`Mozilla/5.0 (Linux; Android 14; SM-S911B) ${CHROME}`, "Chrome on Android"],
    [`Mozilla/5.0 (X11; CrOS x86_64 14541.0.0) ${CHROME}`, "Chrome on Chromebook"],
    ["Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1", "Safari on iPhone"],
    ["Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0 Mobile/15E148 Safari/604.1", "Chrome on iPhone"],
    ["Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:133.0) Gecko/20100101 Firefox/133.0", "Firefox on Mac"],
    ["curl/8.4", "Not known"],
    [null, "Not known"],
  ])("%s", (ua, words) => expect(device(ua)).toBe(words));
});
