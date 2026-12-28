import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import type { PaperItem } from "@/lib/exam-builder/types";
import { summariseItem } from "@/lib/exam-sitting/integrity";
import type { Answer, SitEvent } from "@/lib/exam-sitting/types";
import { OnlineReviewQuestion, whenLine } from "./online-review-question";

afterEach(cleanup);

const base = { id: "q", section_id: "s", position: 1, prompt: "What is ghunnah?", prompt_images: [], prompt_quran: null, marks: 2, select_many: false, options: null, answer: "A nasal sound" };
function show(over: object, answer: Answer | undefined, events: SitEvent[] = [], hiddenWord: string | null = null) {
  const item = { ...base, ...over } as unknown as PaperItem;
  render(<OnlineReviewQuestion q={{ item, number: 1 }} label="Question 1" answer={answer} hiddenWord={hiddenWord} summary={summariseItem("q", events, answer)}
    steps={[]} imageUrls={{}} renderQuran={(_r, f) => f} />);
}

describe("OnlineReviewQuestion", () => {
  it("keeps a written answer's line breaks, with the mark scheme and any paste in full", () => {
    const events: SitEvent[] = [{ seq: 1, t: Date.parse("2026-12-29T18:14:32Z"), item: "q", type: "paste", data: { text: "from a website", len: 14 } }];
    show({ kind: "short" }, { text: "one\ntwo" }, events);
    const answer = document.querySelector("p[dir=auto].whitespace-pre-wrap")!;
    expect(answer.textContent).toBe("one\ntwo");
    expect(screen.getByText("A nasal sound")).toBeTruthy();
    expect(screen.getByText("from a website")).toBeTruthy();
    expect(screen.getByText(/dragged in at 6:14:32 pm, 14 characters/)).toBeTruthy();
    expect(screen.getByText("There is an answer here but no record of it being typed.")).toBeTruthy();
  });

  it("says right or wrong in words, and marks the student's choice", () => {
    const options = [{ text: "Yes", image: null, correct: true }, { text: "No", image: null, correct: false }];
    show({ kind: "mcq", options }, { choices: [1] });
    expect(screen.getByText("Wrong")).toBeTruthy();
    expect(screen.getByText("Their choice").closest(".online-review-option")!.textContent).toContain("No");
    expect(screen.getByText("Correct answer").closest(".online-review-option")!.textContent).toContain("Yes");
  });

  it("says so when there is no answer", () => {
    show({ kind: "short", answer: null }, undefined);
    expect(screen.getByText("No answer.")).toBeTruthy();
    expect(screen.getByText("The paper has no answer written for this question.")).toBeTruthy();
  });

  const T = Date.parse("2026-12-29T18:14:32Z");
  const pick = (seq: number, item: string): SitEvent => ({ seq, t: T + seq * 1000, item, type: "choice", data: { choices: [0] } });

  it("gives the hidden word, on the screen and not on paper", () => {
    show({ kind: "short" }, undefined, [], "tapestry");
    expect(screen.getByText("Hidden word for this question: tapestry.").className).toContain("print:hidden");
  });

  it("says when it was started and how often they came back, for multiple choice too", () => {
    const options = [{ text: "Yes", image: null, correct: true }];
    show({ kind: "mcq", options }, { choices: [0] }, [pick(0, "q"), pick(1, "x"), pick(2, "q"), pick(3, "x"), pick(4, "q")]);
    expect(screen.getByText("Started at 6:14:32 pm. Came back to it 2 times.")).toBeTruthy();
  });

  it("shows what was copied out of the question", () => {
    show({ kind: "short" }, undefined, [{ seq: 1, t: T, item: "q", type: "qcopy", data: { text: "is ghunnah" } }]);
    expect(screen.getByText("Copied from the question at 6:14:32 pm")).toBeTruthy();
    expect(screen.getByText("is ghunnah")).toBeTruthy();
  });
});

describe("whenLine", () => {
  const of = (...items: string[]) => whenLine(summariseItem("q", items.map((id, i) => pickAt(i, id)), undefined));
  const pickAt = (i: number, item: string): SitEvent => ({ seq: i + 1, t: Date.parse("2026-12-29T18:14:32Z") + i, item, type: "choice", data: { choices: [0] } });
  it("counts the returns", () => {
    expect(of()).toBe("");
    expect(of("q", "q")).toBe("Started at 6:14:32 pm.");
    expect(of("q", "x", "q")).toBe("Started at 6:14:32 pm. Came back to it once.");
  });
});
