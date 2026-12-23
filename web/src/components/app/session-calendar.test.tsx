// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, fireEvent, cleanup, screen } from "@testing-library/react";
import { SessionCalendar } from "./session-calendar";
import { timetableFor } from "@/lib/attendance/calendar";

// The grid is what's under test, not the router.
const push = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

/** Open the popover and return the day cells of the month on show. */
function openGrid() {
  fireEvent.click(screen.getByRole("button", { name: /Mon, 5 Oct 2026/ }));
  // Weekday headers are spans; every numbered cell is one of these.
  return Array.from(document.querySelectorAll("button, span")).filter((el) =>
    /^\d{1,2}$/.test(el.textContent ?? ""),
  );
}

beforeEach(() => push.mockClear());
afterEach(cleanup);

describe("SessionCalendar", () => {
  const setup = (value = "2026-10-05", section: "brothers" | "sisters" = "brothers") =>
    render(
      <SessionCalendar
        value={value}
        today="2026-10-05"
        basePath="/teacher/attendance"
        timetable={timetableFor(section)}
      />,
    );

  it("shows the whole month, not just the lesson days", () => {
    setup();
    const days = openGrid().map((el) => el.textContent);
    // October 2026 has 31 days and every one of them is on the calendar.
    expect(days).toHaveLength(31);
    expect(days[0]).toBe("1");
    expect(days[30]).toBe("31");
  });

  it("makes only the brothers' Mondays and Thursdays selectable", () => {
    setup();
    const selectable = openGrid()
      .filter((el) => el.tagName === "BUTTON")
      .map((el) => Number(el.textContent));
    // Oct 2026: Mondays 5/12/19/26, Thursdays 1/8/15/22/29 — but 1 Oct falls
    // before the year opens on the 5th, so it is not offered.
    expect(selectable).toEqual([5, 8, 12, 15, 19, 22, 26, 29]);
  });

  it("renders every other day as inert text rather than a dead button", () => {
    setup();
    const inert = openGrid()
      .filter((el) => el.tagName !== "BUTTON")
      .map((el) => Number(el.textContent));
    expect(inert).toContain(6); // Tuesday
    expect(inert).toContain(7); // Wednesday
    expect(inert).toContain(10); // Saturday
    expect(inert).toContain(1); // Thursday, but before the year starts
  });

  it("offers the sisters Wednesdays where the brothers get Thursdays", () => {
    // The same October, drawn for the other section. This is the whole reason
    // the calendar takes a section at all.
    setup("2026-10-05", "sisters");
    const selectable = openGrid()
      .filter((el) => el.tagName === "BUTTON")
      .map((el) => Number(el.textContent));
    expect(selectable).toEqual([5, 7, 12, 14, 19, 21, 26, 28]);
  });

  it("closes the winter break, and opens on Term 2's first days", () => {
    // December is the Term 1 -> Term 2 gap until Term 2 opens on Monday the
    // 28th, so of its four Mondays and five Thursdays only the last of each
    // is a lesson day.
    setup("2026-11-23");
    fireEvent.click(screen.getByRole("button", { name: /Mon, 23 Nov 2026/ }));
    fireEvent.click(screen.getByLabelText("Next month"));
    const selectable = Array.from(document.querySelectorAll("button")).filter((el) =>
      /^\d{1,2}$/.test(el.textContent ?? ""),
    );
    expect(selectable.map((el) => Number(el.textContent))).toEqual([28, 31]);
  });

  it("navigates to the date that was picked", () => {
    setup();
    const thursday = openGrid().find((el) => el.tagName === "BUTTON" && el.textContent === "8")!;
    fireEvent.click(thursday);
    expect(push).toHaveBeenCalledWith("/teacher/attendance?date=2026-10-08");
  });

  it("cannot page back before the year starts", () => {
    setup();
    fireEvent.click(screen.getByRole("button", { name: /Mon, 5 Oct 2026/ }));
    expect((screen.getByLabelText("Previous month") as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByLabelText("Next month") as HTMLButtonElement).disabled).toBe(false);
  });
});
