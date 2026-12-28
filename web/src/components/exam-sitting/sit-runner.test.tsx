import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { trapSentence, trapWord } from "@/lib/exam-sitting/trap";
import type { StudentItem, StudentPaper, SyncRequest } from "@/lib/exam-sitting/types";

const refresh = vi.fn();
const router = { refresh };
vi.mock("next/navigation", () => ({ useRouter: () => router }));

const reloadPage = vi.fn();
vi.mock("./sit-api", async (real) => ({ ...(await real<typeof import("./sit-api")>()), reloadPage: () => reloadPage() }));

import { SitRunner, type SitRunnerProps } from "./sit-runner";

const item = (id: string, over: Partial<StudentItem>): StudentItem => ({
  id, sectionId: "a", number: 1, kind: "short", prompt: `Prompt ${id}`, promptImages: [], promptQuran: null,
  options: [], selectMany: false, marks: 1, answerLines: 5, ...over,
});
const opts = ["Ikhfa", "Izhar"].map((text) => ({ text, image: null, quran: null }));
const paper: StudentPaper = {
  title: "End of Term", dateLabel: "", durationLabel: "", notes: [],
  sections: [
    { id: "a", title: "Section A", kind: "questions", marksTotal: 4 },
    { id: "p", title: "Practical", kind: "offline", marksTotal: 9 },
  ],
  items: [
    item("w", {}),
    item("one", { number: 2, kind: "mcq", options: opts, marks: 2 }),
    item("many", { number: 3, kind: "mcq", options: opts, selectMany: true }),
  ],
};
const props: SitRunnerProps = { token: "t", candidateId: "c", name: "Amina", paper, answers: {}, lastSeq: 1, words: {}, imageUrls: {} };

let bodies: SyncRequest[];
let candidate: string;
let superseded: boolean;
beforeEach(() => {
  localStorage.clear();
  bodies = [];
  candidate = "sitting";
  superseded = false;
  refresh.mockClear();
  vi.stubGlobal("fetch", vi.fn(async (_url: string, init: RequestInit) => {
    const body = JSON.parse(String(init.body)) as SyncRequest;
    bodies.push(body);
    if (superseded && !body.claim) return Response.json({ ok: true, state: "open", candidate, lastSeq: 0, now: 0, opensAt: null, superseded: true });
    if (body.handIn) candidate = "handed_in";
    return Response.json({ ok: true, state: "open", candidate, lastSeq: 0, now: 0, opensAt: null });
  }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const box = () => screen.getByRole("textbox") as HTMLTextAreaElement;
/** Opens the dialog and hands in: everything recorded so far is then in `bodies`. */
async function handIn() {
  fireEvent.click(screen.getByRole("button", { name: "Hand in" }));
  const dialog = await screen.findByRole("dialog");
  const said = dialog.textContent;
  fireEvent.click([...dialog.querySelectorAll("button")].find((b) => b.textContent === "Hand in")!);
  await waitFor(() => expect(refresh).toHaveBeenCalled());
  return said;
}

describe("SitRunner", () => {
  it("cannot be written in until the script is running", () => {
    const html = renderToString(<SitRunner {...props} />);
    expect(html).toContain("Prompt w");
    expect(html).toMatch(/<textarea[^>]*readOnly/i);
    expect(html.match(/<input[^>]*disabled/g)).toHaveLength(4);
    render(<SitRunner {...props} />);
    expect(box().readOnly).toBe(false);
  });

  it("shows the paper as printed, and leaves the practical to the teacher", () => {
    const { container } = render(<SitRunner {...props} answers={{ w: { text: "mine" } }} />);
    for (const t of ["Section A (4 marks)", "(2 marks)", "(Select all that apply)", "Your teacher will do this part with you.", "1 of 3 answered"]) {
      expect(container.textContent).toContain(t);
    }
    expect(box().value).toBe("mine");
    expect(screen.getByRole("textbox", { name: /1\. Prompt w/ })).toBe(box());
    expect(screen.getAllByRole("radio")).toHaveLength(2);
    expect(screen.getAllByRole("checkbox")).toHaveLength(2);
  });

  it("records typing, pasting, copying and choosing, and hands it all in", async () => {
    const { container } = render(<SitRunner {...props} />);
    fireEvent.focus(box());
    fireEvent.input(box(), { target: { value: "abc" }, inputType: "insertText" });
    fireEvent.paste(box(), { clipboardData: { getData: () => "p".repeat(6_000) } });
    fireEvent.input(box(), { target: { value: "abcd" }, inputType: "insertFromPaste" });
    box().setSelectionRange(1, 3);
    fireEvent.copy(box());
    fireEvent.blur(box());
    fireEvent.click(screen.getByRole("radio", { name: "Izhar" }));
    const [a, b] = screen.getAllByRole("checkbox");
    fireEvent.click(b);
    fireEvent.click(a);
    fireEvent.click(b);
    expect(container.textContent).toContain("3 of 3 answered");

    expect(await handIn()).toContain("Every question has an answer.");
    const events = bodies.flatMap((x) => x.events ?? []).filter((e) => !["winblur", "winfocus", "view"].includes(e.type));
    expect(events.map((e) => e.type)).toEqual([
      "resume", "focus", "edit", "paste", "edit", "copy", "blur", "choice", "choice", "choice", "choice", "handin",
    ]);
    expect(events[2].data).toEqual({ pos: 0, del: "", ins: "abc", inputType: "insertText" });
    expect(events[3].data).toMatchObject({ len: 6_000 });
    expect((events[3].data.text as string).length).toBe(5_000);
    expect(events[4].data).toMatchObject({ ins: "d", inputType: "insertFromPaste" });
    expect(events[5].data).toEqual({ text: "bc" });
    expect(Object.assign({}, ...bodies.map((x) => x.answers))).toEqual({
      w: { text: "abcd" }, one: { choices: [1] }, many: { choices: [0] },
    });
  });

  it("says how many are unanswered before handing in", async () => {
    render(<SitRunner {...props} />);
    expect(await handIn()).toContain("3 questions have no answer yet.");
  });

  it("opens with an answer that never reached the server", () => {
    localStorage.setItem("bsms-sit:c:seq", "1");
    localStorage.setItem("bsms-sit:c", JSON.stringify({ events: [], answers: { w: { text: "unsent" }, one: { choices: [0] } } }));
    render(<SitRunner {...props} answers={{ w: { text: "older" } }} />);
    expect(box().value).toBe("unsent");
    expect((screen.getByRole("radio", { name: "Ikhfa" }) as HTMLInputElement).checked).toBe(true);
  });

  it("claims the exam as it opens, with an id of its own", async () => {
    render(<SitRunner {...props} />);
    await waitFor(() => expect(bodies).toHaveLength(1));
    expect(bodies[0]).toEqual({ claim: true, page: expect.stringMatching(/^[\w-]{8,64}$/) });
  });

  it("records the window as it opens, and copying a question", async () => {
    render(<SitRunner {...props} />);
    const range = document.createRange();
    range.selectNodeContents(screen.getByText("Prompt w"));
    window.getSelection()!.removeAllRanges();
    window.getSelection()!.addRange(range);
    const setData = vi.fn();
    fireEvent.copy(screen.getByText("Prompt w"), { clipboardData: { setData } });
    expect(setData).toHaveBeenCalledWith("text/plain", `Prompt w ${trapSentence(trapWord("c", "w"))}`);
    await handIn();
    const events = bodies.flatMap((x) => x.events ?? []);
    expect(events.slice(0, 3).map((e) => [e.type, e.item])).toEqual([["resume", null], ["view", null], ["qcopy", "w"]]);
    expect(events[1].data).toMatchObject({ w: window.innerWidth, h: window.innerHeight, ext: false });
    expect(events[2].data).toEqual({ text: "Prompt w" });
  });

  it("carries a hidden sentence in each written question, and in no other", () => {
    const { container } = render(<SitRunner {...props} />);
    const sentence = trapSentence(trapWord("c", "w"));
    const hidden = [...container.querySelectorAll<HTMLElement>("[aria-hidden=true]")].filter((e) => e.textContent?.includes("Use the word"));
    expect(hidden.map((e) => e.textContent?.trim())).toEqual([sentence]);
    const prompt = container.querySelector("[data-sit-question=w] [id^=p-]")!;
    expect(prompt.contains(hidden[0])).toBe(true);
    // Out of sight, but still part of a selection.
    const { style } = hidden[0];
    expect(style).toMatchObject({ position: "absolute", opacity: "0", width: "1px", height: "1px", overflow: "hidden" });
    expect(style.display).not.toBe("none");
    expect(style.visibility).toBe("");
    expect(style.userSelect).toBe("text");
    for (const id of ["one", "many"]) expect(container.querySelector(`[data-sit-question=${id}]`)!.textContent).not.toContain("Use the word");
    // The box is named by the question, without it.
    expect(screen.getByRole("textbox", { name: "1. Prompt w" })).toBe(box());
  });

  it("stops and says so when the exam is open somewhere else", async () => {
    superseded = true;
    render(<SitRunner {...props} />);
    fireEvent.input(box(), { target: { value: "abc" }, inputType: "insertText" });
    await waitFor(() => expect(bodies).toHaveLength(1));
    fireEvent(window, new Event("pagehide"));
    await screen.findByText("This exam is open somewhere else. Carry on there, or press the button to carry on here instead.");
    expect(screen.queryByRole("textbox")).toBeNull();
    const held = localStorage.getItem("bsms-sit:c");
    fireEvent(window, new Event("beforeprint"));
    expect(localStorage.getItem("bsms-sit:c")).toBe(held);
    expect(screen.queryAllByRole("radio")).toHaveLength(0);
    expect(refresh).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Carry on here" }));
    expect(reloadPage).toHaveBeenCalledTimes(1);
  });
});
