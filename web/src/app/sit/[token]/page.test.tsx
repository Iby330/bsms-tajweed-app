import { cleanup, render } from "@testing-library/react";
import type { ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  notFound: () => { throw new Error("NOT_FOUND"); },
  useRouter: () => ({ refresh: vi.fn() }),
}));
vi.mock("@/lib/exam-sitting/public", () => ({
  candidateByToken: vi.fn(), markingOf: vi.fn(), lastSeqOf: async () => 3, signSittingImages: vi.fn(async () => ({})),
}));
vi.mock("@/lib/exam-builder/quran", () => ({ loadQuranSnippets: vi.fn(async () => ({})) }));

import { loadQuranSnippets } from "@/lib/exam-builder/quran";
import { candidateByToken, markingOf, signSittingImages } from "@/lib/exam-sitting/public";
import SitPage from "./page";

const TOKEN = "t".repeat(43);
const PAST = "2020-01-01T10:00:00Z";
const RELEASED = "2026-12-31T09:09:09Z";
const FUTURE = "2099-01-01T10:00:00Z";

function given(sitting: object, candidate: object) {
  vi.mocked(candidateByToken).mockResolvedValue({
    sitting: {
      id: "s", title: "PRIVATE-NAME", opens_at: null, closed_at: null, created_by: "TEACHER-ID", released_at: RELEASED, ...sitting,
      snapshot: {
        paper: { title: "End of Term", date_label: "", duration_label: "", notes: ["Take your time."], code: "", season: "" },
        sections: [{ id: "a", title: "SECTION-TITLE", kind: "questions", position: 1, practical: null },
          { id: "b", title: "Practical part", kind: "questions", position: 2, practical: null }],
        items: [{
          id: "q", section_id: "a", position: 1, kind: "mcq", prompt: "QUESTION-TEXT", prompt_images: [], prompt_quran: null,
          options: [{ text: "OPTION-TEXT", image: null, correct: true }], select_many: false, marks: 1, answer_lines: 0,
          answer: "SECRET-ANSWER",
        }, {
          id: "w", section_id: "b", position: 1, kind: "short", prompt: "AYAH-TEXT", prompt_images: [], prompt_quran: null,
          options: null, select_many: false, marks: 4, answer_lines: 0, answer: "SECRET-CRITERIA",
        }],
      },
    },
    candidate: { id: "c", name: "Amina", token: TOKEN, started_at: null, submitted_at: null, answers: {}, marks: { w: 2.5 }, ...candidate },
  } as never);
}

/** The page's element tree: `sent` is every prop in it, which is what reaches the browser. */
async function open() {
  const el = (await SitPage({ params: Promise.resolve({ token: TOKEN }) })) as ReactElement;
  const sent = JSON.stringify(el, (k, v) => (k === "_owner" || k === "_store" ? undefined : v));
  return { sent, text: render(el).container.textContent ?? "" };
}

beforeEach(() => void vi.mocked(markingOf).mockReset().mockResolvedValue({ marks: {}, releasedAt: null }));
afterEach(cleanup);

const NO_MARKS = /2\.5|2026-12-31|released|Your scores|Not marked/;

describe("scores", () => {
  const CLOSED = { opens_at: PAST, closed_at: PAST };
  const SAT = { started_at: PAST, answers: { q: { choices: [0] } } };

  it.each([
    ["locked", { opens_at: FUTURE }, {}], ["not started", { opens_at: PAST }, {}], ["sitting", { opens_at: PAST }, SAT],
    ["handed in", { opens_at: PAST }, { ...SAT, submitted_at: PAST }], ["closed, never started", CLOSED, {}],
  ])("are neither read nor sent when %s, even with a release on the row", async (_, sitting, candidate) => {
    vi.mocked(markingOf).mockReset().mockResolvedValue({ marks: { w: 2.5 }, releasedAt: RELEASED });
    given(sitting, candidate);
    const { sent, text } = await open();
    expect(markingOf).not.toHaveBeenCalled();
    expect(sent).not.toMatch(NO_MARKS);
    expect(text).not.toMatch(NO_MARKS);
  });

  it("look the same closed and not released, whatever has been marked", async () => {
    given(CLOSED, SAT);
    vi.mocked(markingOf).mockResolvedValue({ marks: {}, releasedAt: null });
    const before = await open();
    cleanup();
    vi.mocked(markingOf).mockResolvedValue({ marks: { w: 2.5 }, releasedAt: null });
    expect(await open()).toEqual(before);
    expect(before.sent).not.toMatch(NO_MARKS);
  });

  it("show by section once closed and released, with no question and no answer", async () => {
    given(CLOSED, SAT);
    vi.mocked(markingOf).mockResolvedValue({ marks: { w: 2.5 }, releasedAt: RELEASED });
    const { sent, text } = await open();
    expect(text).toContain("SECTION-TITLE1 / 1");
    expect(text).toContain("Practical part2.5 / 4");
    expect(text).toContain("Total3.5 / 5");
    for (const secret of ["QUESTION-TEXT", "AYAH-TEXT", "OPTION-TEXT", "SECRET", "snapshot", RELEASED]) expect(sent).not.toContain(secret);
  });

  it("say what is not marked yet, with no total", async () => {
    given(CLOSED, SAT);
    vi.mocked(markingOf).mockResolvedValue({ marks: {}, releasedAt: RELEASED });
    const { text } = await open();
    expect(text).toContain("Practical partNot marked yet");
    expect(text).not.toContain("Total");
  });

  it("still say the exam has closed when the marks cannot be read", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    given(CLOSED, SAT);
    vi.mocked(markingOf).mockRejectedValue(new Error("down"));
    const { text } = await open();
    expect(text).toContain("This exam has closed.");
    expect(text).not.toContain("Your scores");
    log.mockRestore();
  });
});

describe("/sit/[token]", () => {
  it("is a 404 for a link that is nobody's", async () => {
    vi.mocked(candidateByToken).mockResolvedValue(null);
    await expect(open()).rejects.toThrow("NOT_FOUND");
  });

  it.each([
    ["locked, no time", { opens_at: null }, {}, "has not set a time yet"],
    ["locked until later", { opens_at: FUTURE }, {}, "Thursday 1 January at 10:00 am, UK time"],
    ["locked again after starting", { opens_at: FUTURE }, { started_at: PAST }, "It opens on"],
    ["open, not started", { opens_at: PAST }, {}, "Your answers save by themselves as you write"],
    ["handed in", { opens_at: PAST }, { started_at: PAST, submitted_at: PAST }, "Your answers are in."],
    ["closed", { opens_at: PAST, closed_at: PAST }, { started_at: PAST }, "Your answers were saved."],
  ])("sends no question when %s", async (_, sitting, candidate, says) => {
    given(sitting, candidate);
    const { sent, text } = await open();
    expect(text).toContain(says);
    expect(text).toContain("You are sitting this exam as Amina");
    expect(text).toContain("End of Term");
    for (const secret of ["PRIVATE-NAME", "QUESTION-TEXT", "OPTION-TEXT", "SECTION-TITLE", "SECRET", "TEACHER-ID", "snapshot"]) {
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
    for (const secret of ["PRIVATE-NAME", "SECRET", "correct", "TEACHER-ID", "snapshot"]) expect(sent).not.toContain(secret);
  });

  it("still opens the exam when the ayahs or the pictures cannot be loaded", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.mocked(loadQuranSnippets).mockRejectedValueOnce(new Error("down"));
    vi.mocked(signSittingImages).mockRejectedValueOnce(new Error("down"));
    given({ opens_at: PAST }, { started_at: PAST });
    expect((await open()).text).toContain("QUESTION-TEXT");
    expect(log).toHaveBeenCalledTimes(2);
    log.mockRestore();
  });
});
