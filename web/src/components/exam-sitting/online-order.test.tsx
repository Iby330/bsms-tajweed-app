import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { summariseCandidate } from "@/lib/exam-sitting/integrity";
import type { SitEvent, SitEventType } from "@/lib/exam-sitting/types";
import { OnlineOrder, windowLine } from "./online-order";

afterEach(cleanup);
const T = Date.parse("2026-12-29T18:00:00Z");
const ev = (seq: number, s: number, item: string, type: SitEventType, data = {}): SitEvent => ({ seq, t: T + s * 1000, item, type, data });
const typed = { pos: 0, del: "", ins: "a", inputType: "insertText" };

describe("OnlineOrder", () => {
  const { items } = summariseCandidate([
    ev(1, 0, "b", "focus"), ev(2, 1, "b", "edit", typed), ev(3, 90, "b", "blur"), ev(4, 100, "m", "choice", { choices: [0] }), ev(5, 200, "a", "edit", typed),
  ], {}, ["a", "b", "m", "blank"]);
  const labels = new Map([["a", "Question 1"], ["b", "Question 2"], ["m", "Question 3"], ["blank", "Question 4"]]);

  it("lists the questions as they were first answered, with the time spent", () => {
    const { container } = render(<OnlineOrder items={items} labels={labels} />);
    expect(container.querySelector("details")!.open).toBe(false);
    expect(container.querySelector("summary")!.textContent).toBe("Order the questions were answered in");
    expect([...container.querySelectorAll("li")].map((li) => [...li.children].map((c) => c.textContent))).toEqual([
      ["6:00:01 pm", "Question 2", "1 min 30 s"],
      ["6:01:40 pm", "Question 3", "Multiple choice, not timed"],
      ["6:03:20 pm", "Question 1", "Under a second"],
    ]);
  });

  it("is left out when nothing was answered", () => {
    expect(render(<OnlineOrder items={{}} labels={labels} />).container.innerHTML).toBe("");
  });
});

it("says how much of the screen the exam had", () => {
  const w = { seen: true, share: 1, second: false };
  expect(windowLine({ ...w, seen: false })).toBe("Not recorded");
  expect(windowLine({ ...w, share: null })).toBe("Phone or small screen, so not compared");
  expect(windowLine(w)).toBe("Most or all of the screen throughout");
  expect(windowLine({ ...w, share: 0.5 })).toBe("At its narrowest, about half of the screen");
});
