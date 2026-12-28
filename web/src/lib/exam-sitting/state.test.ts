import { describe, expect, it } from "vitest";
import { candidateState, sittingState } from "./state";

const NOW = new Date("2027-01-10T10:00:00.000Z");
const BEFORE = "2027-01-10T09:59:59.999Z";
const AFTER = "2027-01-10T10:00:00.001Z";

describe("sittingState", () => {
  it("is locked with no opening time, or one in the future", () => {
    expect(sittingState({ opens_at: null, closed_at: null }, NOW)).toBe("locked");
    expect(sittingState({ opens_at: AFTER, closed_at: null }, NOW)).toBe("locked");
  });

  it("is open from the opening time itself", () => {
    expect(sittingState({ opens_at: NOW.toISOString(), closed_at: null }, NOW)).toBe("open");
    expect(sittingState({ opens_at: BEFORE, closed_at: null }, NOW)).toBe("open");
  });

  it("reads Postgres's offset form", () => {
    expect(sittingState({ opens_at: "2027-01-10T11:00:00+01:00", closed_at: null }, NOW)).toBe("open");
  });

  it("is closed whenever closed_at is set", () => {
    expect(sittingState({ opens_at: BEFORE, closed_at: BEFORE }, NOW)).toBe("closed");
    expect(sittingState({ opens_at: null, closed_at: BEFORE }, NOW)).toBe("closed");
    expect(sittingState({ opens_at: AFTER, closed_at: AFTER }, NOW)).toBe("closed");
  });

  it("stays locked when the opening time cannot be read", () => {
    expect(sittingState({ opens_at: "soon", closed_at: null }, NOW)).toBe("locked");
  });
});

describe("candidateState", () => {
  it("goes from waiting to sitting to handed in", () => {
    expect(candidateState({ started_at: null, submitted_at: null })).toBe("waiting");
    expect(candidateState({ started_at: BEFORE, submitted_at: null })).toBe("sitting");
    expect(candidateState({ started_at: BEFORE, submitted_at: AFTER })).toBe("handed_in");
  });
});
