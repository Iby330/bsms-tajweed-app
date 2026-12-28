import { describe, expect, it } from "vitest";
import type { ClassSchedule } from "@/lib/curriculum/tree";
import { ruleShown, ruleToStore } from "./dates";

const schedule = {
  courses: [], firstUnlockByTerm: {},
  weeksByTerm: {
    // the sisters on the brothers' days, week 1 with its own deadline
    2: [
      { number: 1, unlock_at: "2026-12-24T18:00:00Z", due_at: "2027-01-05T18:00:00Z" },
      { number: 2, unlock_at: "2026-12-31T13:00:00Z", due_at: "2027-01-04T14:00:00Z" },
    ],
    // back on their own, in British Summer Time
    3: [{ number: 8, unlock_at: "2027-05-05T17:00:00Z", due_at: "2027-05-11T17:00:00Z" }],
  },
} as ClassSchedule;
const thu = { weekday: 4, time: "13:00" }, mon = { weekday: 1, time: "14:00", weeksAfter: 0 };

describe("the default dates a schedule states", () => {
  it("are the viewed term's own", () => {
    expect(ruleShown(schedule, "sisters", 2)).toEqual({ open: thu, due: mon });
    expect(ruleShown(schedule, "sisters", 3)).toEqual({
      open: { weekday: 3, time: "18:00" }, due: { weekday: 2, time: "18:00", weeksAfter: 0 },
    });
  });
  it("fall back to the section's when there are no weeks to read", () => {
    expect(ruleShown({ ...schedule, weeksByTerm: undefined }, "brothers", 2)).toEqual({ open: thu, due: mon });
  });
  it("store nothing when they match the term's calendar", () => {
    expect(ruleToStore(schedule, "sisters", 2, thu, mon)).toBeNull();
    expect(ruleToStore(schedule, "sisters", 2, { weekday: 3, time: "18:00" }, mon))
      .toEqual({ open: { weekday: 3, time: "18:00" }, due: null });
  });
});
