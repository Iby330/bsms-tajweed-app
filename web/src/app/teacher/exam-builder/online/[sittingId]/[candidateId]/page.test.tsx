import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ notFound: () => { throw new Error("NOT_FOUND"); }, usePathname: () => "/" }));
vi.mock("@/lib/exam-sitting/queries", () => ({ loadCandidateReview: vi.fn() }));
vi.mock("@/lib/exam-sitting/actions", () => ({ setMark: vi.fn() }));
vi.mock("@/lib/exam-builder/images", () => ({ collectImagePaths: () => [], signExamImages: async () => ({}) }));
vi.mock("@/lib/exam-builder/quran", () => ({ loadQuranSnippets: async () => ({}) }));

import { loadCandidateReview } from "@/lib/exam-sitting/queries";
import OnlineReview from "./page";

const PAST = "2026-12-29T18:00:00Z";
const item = (id: string, section_id: string, position: number, kind: string, marks: number) => ({
  id, section_id, position, kind, marks, prompt: `PROMPT ${id}`, prompt_images: [], prompt_quran: null, select_many: false, answer: null, answer_lines: 1,
  options: kind === "mcq" ? [{ text: "Yes", image: null, correct: true }] : null,
});
const snapshot = {
  paper: { title: "T", date_label: "", duration_label: "", notes: [], code: "", season: "" },
  sections: [
    { id: "a", title: "Section A", kind: "questions", practical: null },
    { id: "b", title: "Practical recitation", kind: "questions", practical: null },
    { id: "t", title: "Hifdh table", kind: "practical", practical: { rows: 3, marks: 9, columns: ["Fluency"] } },
  ],
  items: [item("m", "a", 1, "mcq", 1), item("w", "a", 2, "short", 2), item("r", "b", 1, "short", 1)],
};
async function open(started_at: string | null) {
  vi.mocked(loadCandidateReview).mockResolvedValue({
    sitting: { id: "s", title: "Exam", snapshot, opens_at: PAST, closed_at: null, released_at: null },
    candidate: { id: "c", name: "Amina", started_at, submitted_at: null, answers: { m: { choices: [0] } }, marks: { r: 0.5 }, user_agent: null },
    events: [],
  } as never);
  render(await OnlineReview({ params: Promise.resolve({ sittingId: "s", candidateId: "c" }) }));
  return screen.queryAllByRole("textbox").map((b) => `${b.closest("div")!.querySelector("label")!.textContent}: ${(b as HTMLInputElement).value}`);
}
afterEach(cleanup);

describe("the review", () => {
  it("has a box for everything but multiple choice while the student is sitting, and the totals", async () => {
    expect(await open(PAST)).toEqual([
      "Marks for Question 2: ", "Marks for Practical recitation, question 1: 0.5", "Marks for Hifdh table: ",
    ]);
    expect(screen.getByText("PROMPT r")).toBeTruthy();
    expect(screen.getByText("Total").parentElement!.textContent).toBe("Total1.5 / 13, 2 to mark");
  });

  it("offers only the part done in person before they start", async () => {
    expect(await open(null)).toEqual(["Marks for Practical recitation, question 1: 0.5", "Marks for Hifdh table: "]);
    expect(screen.queryByText("PROMPT w")).toBeNull();
  });
});
