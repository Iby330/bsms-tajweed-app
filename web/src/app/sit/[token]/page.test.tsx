import { cleanup, render } from "@testing-library/react";
import type { ReactElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  notFound: () => { throw new Error("NOT_FOUND"); },
  useRouter: () => ({ refresh: vi.fn() }),
}));
vi.mock("@/lib/exam-sitting/public", () => ({
  candidateByToken: vi.fn(), lastSeqOf: async () => 3, signSittingImages: async () => ({}),
}));
vi.mock("@/lib/exam-builder/quran", () => ({ loadQuranSnippets: async () => ({}) }));

import { candidateByToken } from "@/lib/exam-sitting/public";
import SitPage from "./page";

const TOKEN = "t".repeat(43);
const PAST = "2020-01-01T10:00:00Z";
const FUTURE = "2099-01-01T10:00:00Z";

function given(sitting: object, candidate: object) {
  vi.mocked(candidateByToken).mockResolvedValue({
    sitting: {
      id: "s", title: "End of Term", opens_at: null, closed_at: null, created_by: "TEACHER-ID", ...sitting,
      snapshot: {
        paper: { title: "End of Term", date_label: "", duration_label: "", notes: ["Take your time."], code: "", season: "" },
        sections: [{ id: "a", title: "SECTION-TITLE", kind: "questions", position: 1, practical: null }],
        items: [{
          id: "q", section_id: "a", position: 1, kind: "mcq", prompt: "QUESTION-TEXT", prompt_images: [], prompt_quran: null,
          options: [{ text: "OPTION-TEXT", image: null, correct: true }], select_many: false, marks: 1, answer_lines: 0,
          answer: "SECRET-ANSWER",
        }],
      },
    },
    candidate: { id: "c", name: "Amina", token: TOKEN, started_at: null, submitted_at: null, answers: {}, ...candidate },
  } as never);
}

/** The page's element tree: `sent` is every prop in it, which is what reaches the browser. */
async function open() {
  const el = (await SitPage({ params: Promise.resolve({ token: TOKEN }) })) as ReactElement;
  const sent = JSON.stringify(el, (k, v) => (k === "_owner" || k === "_store" ? undefined : v));
  return { sent, text: render(el).container.textContent ?? "" };
}

afterEach(cleanup);

describe("/sit/[token]", () => {
  it("is a 404 for a link that is nobody's", async () => {
    vi.mocked(candidateByToken).mockResolvedValue(null);
    await expect(open()).rejects.toThrow("NOT_FOUND");
  });

  it.each([
    ["locked, no time", { opens_at: null }, {}, "has not set a time yet"],
    ["locked until later", { opens_at: FUTURE }, {}, "Thursday 1 January at 10:00 am, UK time"],
    ["locked again after starting", { opens_at: FUTURE }, { started_at: PAST }, "It opens on"],
    ["open, not started", { opens_at: PAST }, {}, "Your teacher sees this record"],
    ["handed in", { opens_at: PAST }, { started_at: PAST, submitted_at: PAST }, "Your answers are in."],
    ["closed", { opens_at: PAST, closed_at: PAST }, { started_at: PAST }, "Your answers were saved."],
  ])("sends no question when %s", async (_, sitting, candidate, says) => {
    given(sitting, candidate);
    const { sent, text } = await open();
    expect(text).toContain(says);
    expect(text).toContain("You are sitting this exam as Amina");
    for (const secret of ["QUESTION-TEXT", "OPTION-TEXT", "SECTION-TITLE", "SECRET", "TEACHER-ID", "snapshot"]) {
      expect(sent).not.toContain(secret);
    }
  });

  it("does not say answers were saved to someone who never started", async () => {
    given({ opens_at: PAST, closed_at: PAST }, {});
    expect((await open()).text).not.toContain("saved");
  });

  it("sends the paper without its answers once started", async () => {
    given({ opens_at: PAST }, { started_at: PAST });
    const { sent, text } = await open();
    expect(text).toContain("QUESTION-TEXT");
    for (const secret of ["SECRET", "correct", "TEACHER-ID", "snapshot"]) expect(sent).not.toContain(secret);
  });
});
