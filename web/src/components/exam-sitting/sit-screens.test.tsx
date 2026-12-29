import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SyncResponse } from "@/lib/exam-sitting/types";

const router = { refresh: vi.fn() };
vi.mock("next/navigation", () => ({ useRouter: () => router }));

import { SitEnded } from "./sit-ended";
import { SitLocked } from "./sit-locked";
import { SitStart } from "./sit-start";

const OPENS = "2026-12-29T18:00:00+00:00";
const now = Date.parse(OPENS) - 40_000;
let reply: SyncResponse;
const fetchMock = vi.fn<(url: string, init: RequestInit) => Promise<Response>>(async () => Response.json(reply));
const still = { ok: true, state: "locked", candidate: "waiting", lastSeq: 0, now, opensAt: OPENS } as const;

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockClear();
  router.refresh.mockClear();
  localStorage.clear();
  reply = still;
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
const locked = (opensAt: string | null = OPENS) =>
  render(<SitLocked token="t" title="End of Term" name="Amina" opensAt={opensAt} now={now} candidate="waiting" />).container;

describe("SitLocked", () => {
  it("counts down by the server's clock and moves on at zero", async () => {
    const page = locked();
    expect(screen.getByRole("timer").textContent).toBe("40 seconds");
    await wait(10_000);
    expect(screen.getByRole("timer").textContent).toBe("30 seconds");
    await wait(29_000);
    expect(router.refresh).not.toHaveBeenCalled();
    reply = { ...still, state: "open" };
    await wait(1_000);
    expect(page.textContent).toContain("Opening now");
    expect(router.refresh).toHaveBeenCalledTimes(1);
  });

  it("asks every 15 s and redraws when the teacher changes the time", async () => {
    locked(null);
    reply = { ...still, opensAt: null };
    await wait(15_000);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(router.refresh).not.toHaveBeenCalled();
    reply = still;
    await wait(15_000);
    expect(router.refresh).toHaveBeenCalledTimes(1);
  });

  it("keeps asking when the connection drops", async () => {
    locked();
    fetchMock.mockRejectedValueOnce(new Error("offline"));
    await wait(15_000);
    await wait(15_000);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});

describe("SitStart", () => {
  const start = () => render(
    <SitStart token="t" candidateId="c" title="End of Term" name="Amina" notes={["Take your time."]} opensAt={OPENS} />,
  ).container;

  it("starts only when the button is pressed", async () => {
    const page = start();
    expect(page.textContent).toContain("Your answers save by themselves as you write.");
    expect(page.textContent).not.toMatch(/record|paste|screenshot|second screen/i);
    expect(page.textContent).toContain("There is an Arabic keyboard under each written answer box");
    expect(page.textContent).not.toMatch(/hidden/i);
    expect(fetchMock).not.toHaveBeenCalled();
    reply = { ...still, state: "open", candidate: "sitting" };
    fireEvent.click(screen.getByRole("button", { name: "Start the exam" }));
    await wait(0);
    expect(JSON.parse(String(fetchMock.mock.calls[0][1].body))).toMatchObject({ start: true, events: [{ seq: 1, type: "start" }] });
    expect(router.refresh).toHaveBeenCalledTimes(1);
  });

  it("says so when it did not go through, and lets them try again", async () => {
    start();
    reply = { ok: false, error: "x" };
    fireEvent.click(screen.getByRole("button"));
    await wait(0);
    expect(screen.getByRole("alert").textContent).toContain("did not go through");
    expect((screen.getByRole("button") as HTMLButtonElement).disabled).toBe(false);
  });
});

it("does not claim everything was saved when this device still holds an answer", () => {
  localStorage.setItem("bsms-sit:c", JSON.stringify({ events: [], answers: { w: { text: "late" } } }));
  const { container } = render(
    <SitEnded token="t" candidateId="c" title="End of Term" name="Amina" sitting="closed" candidate="sitting" opensAt={OPENS} />,
  );
  expect(container.textContent).toContain("your last changes did not reach us in time");
});
