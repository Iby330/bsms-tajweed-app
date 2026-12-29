import { cleanup, createEvent, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LIMITS, type Answer, type StudentItem } from "@/lib/exam-sitting/types";
import { SitQuestion } from "./sit-question";
import type { Recorder } from "./sit-recorder";

const item: StudentItem = {
  id: "w", sectionId: "a", number: 1, kind: "short", prompt: "Prompt", promptImages: [], promptQuran: null,
  options: [], selectMany: false, marks: 1, answerLines: 3,
};
const edit = vi.fn();
const onAnswered = vi.fn();
const recorder = { edit, record: vi.fn() } as unknown as Recorder;

const question = (over: { initial?: Answer; locked?: boolean; recorder?: Recorder | null } = {}) => (
  <SitQuestion
    item={item} hiddenWord={undefined} imageUrls={{}} renderQuran={() => null}
    recorder={recorder} initial={undefined} locked={false} onAnswered={onAnswered} {...over}
  />
);
const box = () => screen.getByRole("textbox") as HTMLTextAreaElement;
const toggle = () => screen.getByRole("button", { name: "Arabic keyboard" }) as HTMLButtonElement;
const key = (name: string) => screen.getByRole("button", { name });
const press = (name: string) => fireEvent.click(key(name));

beforeEach(() => {
  edit.mockClear();
  onAnswered.mockClear();
});
afterEach(cleanup);

describe("the Arabic keyboard", () => {
  it("is closed until asked for, and closes again", () => {
    render(question());
    expect(toggle().getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByRole("button", { name: "ب" })).toBeNull();
    fireEvent.click(toggle());
    expect(toggle().getAttribute("aria-expanded")).toBe("true");
    expect(document.getElementById(toggle().getAttribute("aria-controls")!)!.contains(key("ب"))).toBe(true);
    fireEvent.click(toggle());
    expect(toggle().getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByRole("button", { name: "ب" })).toBeNull();
  });

  it("puts a letter in at the caret, recorded as typing", () => {
    render(question({ initial: { text: "abcd" } }));
    fireEvent.click(toggle());
    box().setSelectionRange(2, 2);
    press("ب");
    press("ت");
    expect(box().value).toBe("abبتcd");
    expect([box().selectionStart, box().selectionEnd]).toEqual([4, 4]);
    expect(edit.mock.calls).toEqual([["w", "abبcd", "insertText"], ["w", "abبتcd", "insertText"]]);
    expect(onAnswered).toHaveBeenLastCalledWith("w", true);
  });

  it("puts in only the mark, not what it is drawn over", () => {
    render(question());
    fireEvent.click(toggle());
    press("ب");
    press("Fatḥah");
    press("Space");
    press("Arabic question mark");
    expect(box().value).toBe("ب\u064E ؟");
    expect(edit).toHaveBeenNthCalledWith(2, "w", "ب\u064E", "insertText");
  });

  it("deletes a character, then the selection", () => {
    render(question({ initial: { text: "abcd" } }));
    fireEvent.click(toggle());
    box().setSelectionRange(4, 4);
    press("Delete");
    box().setSelectionRange(0, 2);
    press("Delete");
    expect(edit.mock.calls).toEqual([["w", "abc", "deleteContentBackward"], ["w", "c", "deleteContentBackward"]]);
    press("Delete"); // nothing before the caret
    expect(edit).toHaveBeenCalledTimes(2);
    expect(box().value).toBe("c");
  });

  it("carries on from the end of a saved answer that has not been touched", () => {
    render(question({ initial: { text: "بت" } }));
    // Browsers differ on where an untouched box says its caret is.
    box().setSelectionRange(0, 0);
    fireEvent.click(toggle());
    press("ا");
    expect(box().value).toBe("بتا");
  });

  it("goes in at the start when the student put the caret there", () => {
    render(question({ initial: { text: "بت" } }));
    fireEvent.click(toggle());
    fireEvent.focus(box());
    box().setSelectionRange(0, 0);
    press("ا");
    expect(box().value).toBe("ابت");
  });

  it("stops at the limit", () => {
    const full = "a".repeat(LIMITS.answerChars);
    render(question({ initial: { text: full } }));
    fireEvent.click(toggle());
    press("ب");
    expect(box().value).toBe(full);
    expect(edit).not.toHaveBeenCalled();
  });

  it("neither takes the focus from the box nor gives it", () => {
    render(question());
    fireEvent.click(toggle());
    const down = createEvent.mouseDown(key("ب"));
    fireEvent(key("ب"), down);
    expect(down.defaultPrevented).toBe(true);
    press("ب");
    expect(document.activeElement).not.toBe(box());
  });

  it("cannot be used before the recorder is there, or once the exam has ended", () => {
    const { rerender } = render(question({ recorder: null }));
    expect(toggle().disabled).toBe(true);
    rerender(question());
    fireEvent.click(toggle());
    expect(key("ب")).toBeTruthy();
    rerender(question({ locked: true }));
    expect(toggle().disabled).toBe(true);
    expect(screen.queryByRole("button", { name: "ب" })).toBeNull();
  });
});
