import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/exam-sitting/actions", () => ({ setMark: vi.fn() }));

import { setMark } from "@/lib/exam-sitting/actions";
import type { MarkSection } from "@/lib/exam-sitting/marking";
import type { Marks } from "@/lib/exam-sitting/types";
import { OnlineInPersonTable } from "./online-in-person";
import { MarkInput, MarksProvider, MarkTotals } from "./online-marks";

const sections: MarkSection[] = [
  { id: "a", title: "Section A", slots: [{ id: "m", max: 1, by: "auto", awarded: 1 }, { id: "w", max: 3, by: "hand" }] },
  { id: "t", title: "Hifdh", slots: [{ id: "t", max: 9, by: "hand" }] },
];
const show = (initial: Marks = {}) => render(
  <MarksProvider candidateId="c" sections={sections} initial={initial}>
    <MarkTotals writing released={false} />
    <MarkInput id="w" max={3} label="Question 2" />
    <OnlineInPersonTable sectionId="t" title="Hifdh" table={{ rows: 3, marks: 9, columns: ["Fluency", "Tajweed"] }} />
  </MarksProvider>,
);
const box = (name: string) => screen.getByLabelText(`Marks for ${name}`) as HTMLInputElement;
const type = (name: string, value: string) => fireEvent.change(box(name), { target: { value } });
const wait = (ms = 0) => act(() => vi.advanceTimersByTimeAsync(ms));
const total = () => screen.getByText("Total").parentElement!.textContent;

beforeEach(() => { vi.useFakeTimers(); vi.mocked(setMark).mockReset().mockResolvedValue({ ok: true }); });
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe("marks", () => {
  it("saves on leaving the box, once, and the totals follow", async () => {
    show();
    expect(total()).toBe("Total1 / 13, 2 to mark");
    type("Question 2", "2.5");
    fireEvent.blur(box("Question 2"));
    await wait(5000);
    expect(vi.mocked(setMark).mock.calls).toEqual([["c", "w", 2.5]]);
    expect(screen.getByText("Saved")).toBeTruthy();
    expect(total()).toBe("Total3.5 / 13, 1 to mark");
  });

  it("saves by itself after a pause, and an empty box clears the mark", async () => {
    show({ w: 2, t: 9 });
    expect(total()).toBe("Total12 / 13");
    type("Hifdh", "");
    await wait(1000);
    expect(setMark).toHaveBeenCalledWith("c", "t", null);
    expect(total()).toBe("Total3 / 13, 1 to mark");
  });

  it("sends nothing that does not fit, and never reads it as clearing the mark", async () => {
    show({ w: 2 });
    for (const bad of ["4", "1.25", "-1", "two"]) {
      type("Question 2", bad);
      fireEvent.blur(box("Question 2"));
      await wait(1000);
      expect(screen.getByText("Not saved. Use 0 to 3, in whole or half marks.")).toBeTruthy();
    }
    expect(setMark).not.toHaveBeenCalled();
    type("Question 2", "2");
    fireEvent.blur(box("Question 2"));
    await wait();
    expect(screen.queryByText(/Not saved/)).toBeNull();
  });

  it("says when it was not saved, keeps the total, and tries the same mark again", async () => {
    vi.mocked(setMark).mockRejectedValueOnce(new Error("offline"));
    show();
    type("Question 2", "3");
    fireEvent.blur(box("Question 2"));
    await wait();
    expect(screen.getByText(/Check your connection/)).toBeTruthy();
    expect(total()).toContain("1 / 13");
    fireEvent.blur(box("Question 2"));
    await wait();
    expect(setMark).toHaveBeenCalledTimes(2);
    expect(total()).toContain("4 / 13");
  });
});
