import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/lib/exam-sitting/actions", () => ({
  addCandidate: vi.fn(), closeNow: vi.fn(), deleteSitting: vi.fn(), letBackIn: vi.fn(), openNow: vi.fn(), pulseSitting: vi.fn(),
  refreshSnapshot: vi.fn(), releaseScores: vi.fn(), removeCandidate: vi.fn(), reopen: vi.fn(), setOpensAt: vi.fn(), withdrawScores: vi.fn(),
}));

import { addCandidate, openNow, pulseSitting, releaseScores, setOpensAt, withdrawScores } from "@/lib/exam-sitting/actions";
import type { LiveCandidate, LiveSitting } from "@/lib/exam-sitting/live";
import { OnlineSitting, whatGoes } from "./online-sitting";

const NOW = Date.parse("2026-12-29T18:30:00Z");
const ago = (s: number) => new Date(NOW - s * 1000).toISOString();
const person = (over: Partial<LiveCandidate> = {}): LiveCandidate => ({
  id: "c1", name: "Aisha Khan", token: "tok", state: "waiting", started_at: null, submitted_at: null, last_seen_at: null, answered: 0, flagCount: 0, score: null, ...over,
});
const sitting = (over: Partial<LiveSitting> = {}): LiveSitting => ({
  id: "s1", title: "Exam", state: "locked", opens_at: null, closed_at: null, released_at: null, inPerson: false, paper_id: "p1", now: NOW, candidates: [], ...over,
});
const button = (name: RegExp | string) => screen.queryByRole("button", { name });
const next = (live: LiveSitting) => vi.mocked(pulseSitting).mockResolvedValue({ ok: true, live });

beforeEach(() => next(sitting()));
afterEach(() => { cleanup(); vi.useRealTimers(); vi.resetAllMocks(); });

describe("OnlineSitting", () => {
  it("offers only what makes sense in each state", () => {
    render(<OnlineSitting initial={sitting()} questions={5} />);
    expect(button("Open now")).toBeTruthy();
    expect(button("Close now")).toBeNull();
    expect(button("Update from the paper")).toBeTruthy();
    cleanup();
    const started = person({ state: "sitting", started_at: ago(600), last_seen_at: ago(12), answered: 2, flagCount: 3 });
    render(<OnlineSitting initial={sitting({ state: "open", opens_at: ago(1800), candidates: [started] })} questions={5} />);
    expect(screen.getByText("Open since 6:00 pm.")).toBeTruthy();
    expect(button("Open now")).toBeNull();
    expect(button("Close now")).toBeTruthy();
    expect(button("Update from the paper")).toBeNull();
    expect(screen.queryByLabelText("Opening date")).toBeNull();
    expect(button(/Remove/)).toBeNull();
    expect(screen.getByText("12 s ago")).toBeTruthy();
    expect(screen.getByText("2 of 5")).toBeTruthy();
    cleanup();
    const done = { ...started, state: "handed_in" as const, submitted_at: ago(5) };
    render(<OnlineSitting initial={sitting({ state: "closed", closed_at: ago(1), candidates: [done] })} questions={5} />);
    expect(button("Reopen")).toBeTruthy();
    expect(button(/Let back in/)).toBeTruthy();
  });

  it("says when a student who is sitting has gone quiet", () => {
    const c = person({ state: "sitting", started_at: ago(600), last_seen_at: ago(130) });
    render(<OnlineSitting initial={sitting({ state: "open", opens_at: ago(1800), candidates: [c] })} questions={5} />);
    expect(screen.getByText("No contact for 2 min")).toBeTruthy();
  });

  it("sends the opening time as UK time", async () => {
    vi.mocked(setOpensAt).mockResolvedValue({ ok: true });
    render(<OnlineSitting initial={sitting()} questions={5} />);
    fireEvent.change(screen.getByLabelText("Opening date"), { target: { value: "2026-07-01" } });
    fireEvent.change(screen.getByLabelText("Time"), { target: { value: "18:00" } });
    fireEvent.click(button("Save")!);
    await waitFor(() => expect(setOpensAt).toHaveBeenCalledWith("s1", "2026-07-01T17:00:00.000Z"));
  });

  it("adds a student with Enter and shows their link", async () => {
    vi.mocked(addCandidate).mockResolvedValue({ ok: true, id: "c1" });
    next(sitting({ candidates: [person()] }));
    render(<OnlineSitting initial={sitting()} questions={5} />);
    const box = screen.getByLabelText("Student's name") as HTMLInputElement;
    fireEvent.change(box, { target: { value: "Aisha Khan" } });
    fireEvent.submit(box.form!);
    const link = (await screen.findByLabelText("Link for Aisha Khan")) as HTMLInputElement;
    expect(link.value).toBe(`${window.location.origin}/sit/tok`);
    expect(box.value).toBe("");
  });

  it("shows a refusal, and a lost connection, in words", async () => {
    vi.mocked(openNow).mockResolvedValueOnce({ ok: false, error: "Not yours." }).mockRejectedValueOnce(new Error("offline"));
    render(<OnlineSitting initial={sitting()} questions={5} />);
    fireEvent.click(button("Open now")!);
    expect((await screen.findByRole("alert")).textContent).toBe("Not yours.");
    await waitFor(() => expect((button("Open now") as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(button("Open now")!);
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("Could not reach the server"));
  });

  it("asks for news every 10 seconds, but not while the tab is hidden", async () => {
    vi.useFakeTimers();
    render(<OnlineSitting initial={sitting()} questions={5} />);
    next(sitting({ state: "open", opens_at: ago(1800) }));
    await act(() => vi.advanceTimersByTimeAsync(10_000));
    expect(screen.getByText("Open since 6:00 pm.")).toBeTruthy();
    const hidden = vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
    vi.mocked(pulseSitting).mockClear();
    await act(() => vi.advanceTimersByTimeAsync(30_000));
    expect(pulseSitting).not.toHaveBeenCalled();
    hidden.mockRestore();
  });
});

describe("scores", () => {
  const done = (id: string, name: string, awarded: number, unmarked: number) =>
    person({ id, name, state: "handed_in", started_at: ago(600), submitted_at: ago(5), score: { awarded, available: 20, unmarked } });
  const closed = { state: "closed", closed_at: ago(1), candidates: [done("c1", "Aisha", 12.5, 0), done("c2", "Omar", 3, 2)] } as const;

  it("cannot be released while the exam is open", () => {
    render(<OnlineSitting initial={sitting({ ...closed, state: "open", opens_at: ago(1800), closed_at: null, candidates: [...closed.candidates] })} questions={5} />);
    expect((button("Release scores") as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText("12.5 / 20")).toBeTruthy();
    expect(screen.getByText("2 to mark")).toBeTruthy();
  });

  it("asks first, says who is not fully marked, and shows when they are out", async () => {
    vi.mocked(releaseScores).mockResolvedValue({ ok: true });
    render(<OnlineSitting initial={sitting({ ...closed, candidates: [...closed.candidates] })} questions={5} />);
    fireEvent.click(button("Release scores")!);
    const dialog = await screen.findByRole("dialog");
    expect(dialog.textContent).toContain("1 student still has unmarked questions.");
    expect(releaseScores).not.toHaveBeenCalled();
    next(sitting({ ...closed, candidates: [...closed.candidates], released_at: "2026-12-29T18:29:00Z" }));
    fireEvent.click(within(dialog).getByRole("button", { name: "Release scores" }));
    expect(await screen.findByText("Scores released")).toBeTruthy();
    expect(releaseScores).toHaveBeenCalledWith("s1");
    vi.mocked(withdrawScores).mockResolvedValue({ ok: true });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    fireEvent.click(button("Take the scores back")!);
    await waitFor(() => expect(withdrawScores).toHaveBeenCalledWith("s1"));
  });

  it("offers marking before the student starts only when a part is done in person", () => {
    render(<OnlineSitting initial={sitting({ candidates: [person()] })} questions={5} />);
    expect(screen.queryByRole("link", { name: /Enter marks/ })).toBeNull();
    cleanup();
    render(<OnlineSitting initial={sitting({ candidates: [person()], inPerson: true })} questions={5} />);
    expect(screen.getByRole("link", { name: /Enter marks/ })).toBeTruthy();
  });
});

describe("whatGoes", () => {
  it("names how many students' answers are lost", () => {
    expect(whatGoes(0, 0)).toBe("No students have been added to it.");
    expect(whatGoes(1, 0)).toBe("Nobody has started. The student's link will stop working.");
    expect(whatGoes(3, 2)).toBe("The answers and records of 2 students will be deleted for good. All 3 students' links will stop working.");
  });
});
