import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ReplayStep } from "@/lib/exam-sitting/replay";
import { OnlineReplay, whatHappened } from "./online-replay";

afterEach(() => { cleanup(); vi.useRealTimers(); });

const T = Date.parse("2026-12-29T18:14:32Z");
const STEPS: ReplayStep[] = [
  [T, 0, "", "H", "insertText"],
  [T + 1000, 1, "", "i there", "insertFromPaste"],
  [T + 2000, 2, " there", "", "deleteContentBackward"],
];
const text = () => screen.getByTestId("replay-text").textContent;
const show = (steps = STEPS) => {
  render(<OnlineReplay itemId="q" steps={steps} label="Question 1" />);
  fireEvent.click(screen.getByRole("button", { name: /Replay how this answer was written/ }));
};

describe("OnlineReplay", () => {
  it("stays shut until asked for, and is not offered with nothing to replay", () => {
    const { rerender } = render(<OnlineReplay itemId="q" steps={STEPS} label="Question 1" />);
    expect(screen.queryByRole("slider")).toBeNull();
    rerender(<OnlineReplay itemId="q" steps={[]} label="Question 1" />);
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("steps with the slider and the buttons, showing the text, time and what was put in", () => {
    show();
    expect(text()).toBe("H");
    fireEvent.change(screen.getByRole("slider"), { target: { value: "1" } });
    expect(text()).toBe("Hi there");
    expect(document.querySelector("mark")!.textContent).toBe("i there");
    expect(screen.getByRole("slider").getAttribute("aria-valuetext")).toBe("Step 2 of 3, 6:14:33 pm");
    expect(screen.getByText("Pasted 7 characters")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "One step on" }));
    expect(text()).toBe("Hi");
    expect(document.querySelector("mark")).toBeNull();
  });

  it("plays to the end, stops there, and plays again from the start", () => {
    vi.useFakeTimers();
    show();
    fireEvent.click(screen.getByRole("button", { name: "Play" }));
    act(() => { vi.advanceTimersByTime(200); });
    expect(text()).toBe("Hi there");
    fireEvent.click(screen.getByRole("button", { name: "Pause" }));
    act(() => { vi.advanceTimersByTime(1000); });
    expect(text()).toBe("Hi there");
    fireEvent.click(screen.getByRole("button", { name: "Play" }));
    act(() => { vi.advanceTimersByTime(1000); });
    expect(text()).toBe("Hi");
    fireEvent.click(screen.getByRole("button", { name: "Play" }));
    expect(text()).toBe("H");
  });
});

describe("whatHappened", () => {
  const frame = { t: 0, text: "" };
  it("says it in words", () => {
    expect(whatHappened({ ...frame, kind: "type", ins: "a", del: "" })).toBe("Typed “a”");
    expect(whatHappened({ ...frame, kind: "type", ins: "a", del: "b" })).toBe("Typed “a” in place of “b”");
    expect(whatHappened({ ...frame, kind: "delete", ins: "", del: "b" })).toBe("Deleted “b”");
    expect(whatHappened({ ...frame, kind: "other", ins: "", del: "" })).toBe("Nothing changed");
  });
});
