import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { applyEdit } from "@/lib/exam-sitting/events";
import { summariseItem } from "@/lib/exam-sitting/integrity";
import { LIMITS, type Answers, type EditData, type SitEvent, type SyncRequest, type SyncResponse } from "@/lib/exam-sitting/types";
import type { Send, Sent } from "./sit-api";
import { createRecorder, markStarted, readMirror } from "./sit-recorder";

const ok = (over: Partial<Extract<SyncResponse, { ok: true }>> = {}): SyncResponse =>
  ({ ok: true, state: "open", candidate: "sitting", lastSeq: 0, now: 0, opensAt: null, ...over });

function setup({ answers = {} as Answers, lastSeq = 0, reply = (async () => ok()) as (body: SyncRequest) => Promise<Sent>, fresh = true } = {}) {
  const bodies: SyncRequest[] = [];
  const opts: Parameters<Send>[1][] = [];
  const send = vi.fn<Send>((body, o) => {
    bodies.push(structuredClone(body));
    opts.push(o);
    return reply(body);
  });
  if (fresh) markStarted("c");
  const rec = createRecorder({ candidateId: "c", lastSeq, answers, send, store: localStorage });
  rec.start();
  const events = () => bodies.flatMap((b) => b.events ?? []);
  return { rec, send, bodies, opts, events };
}
const type = (rec: ReturnType<typeof setup>["rec"], text: string, item = "w") => rec.edit(item, text, "insertText");
const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms);
const lastBody = (b: SyncRequest[]) => b[b.length - 1];

beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers();
});
afterEach(() => vi.useRealTimers());

describe("the record", () => {
  it("replays any run of edits to exactly what is in the box", async () => {
    let n = 7;
    const rand = (max: number) => (n = (n * 48271) % 2147483647) % max;
    const bits = ["a", "b", " ", "\n", "بِسْمِ", "ۭ", "😀", "👩‍🏫", "aa", "The quick brown fox"];
    for (let round = 0; round < 40; round++) {
      localStorage.clear();
      const { rec, events } = setup();
      let text = "";
      for (let i = 0; i < 40; i++) {
        const from = rand(text.length + 1);
        const to = Math.min(text.length, from + rand(5));
        text = text.slice(0, from) + (rand(3) ? bits[rand(bits.length)] : "") + text.slice(to);
        type(rec, text);
      }
      await wait(2_000);
      expect(events().reduce((t, e) => applyEdit(t, e.data as unknown as EditData), "")).toBe(text);
      expect(summariseItem("w", events(), { text }).matchesRecord).toBe(true);
      rec.stop();
    }
  });

  it("records nothing when the box has not changed, and a change it was never told about", async () => {
    const { rec, events } = setup({ answers: { w: { text: "abc" } } });
    rec.edit("w", "abc", "");
    rec.edit("w", "abXc", "");
    await wait(2_000);
    expect(events().map((e) => e.data)).toEqual([{ pos: 2, del: "", ins: "X", inputType: "" }]);
  });

  it("counts on from the server's seq, or this device's when that is further on", async () => {
    const a = setup({ lastSeq: 5 });
    type(a.rec, "a");
    await wait(2_000);
    expect(a.events()[0].seq).toBe(6);
    a.rec.stop();
    const b = setup({ lastSeq: 2 });
    type(b.rec, "b");
    await wait(2_000);
    expect(b.events()[0].seq).toBe(7);
  });

  it("records a reload, and not the first opening after Start", async () => {
    const first = setup();
    await wait(20_000);
    expect(first.events()).toEqual([]);
    first.rec.stop();
    const again = setup({ fresh: false });
    await wait(10_000);
    expect(again.events().map((e) => e.type)).toEqual(["resume"]);
  });
});

describe("sending", () => {
  it("sends one call 2 s after a change, with only the answers that changed", async () => {
    const { rec, bodies } = setup({ answers: { other: { text: "saved" } } });
    type(rec, "a");
    await wait(1_000);
    type(rec, "ab");
    await wait(999);
    expect(bodies).toHaveLength(0);
    await wait(1);
    expect(bodies).toHaveLength(1);
    expect(bodies[0].answers).toEqual({ w: { text: "ab" } });
    expect(bodies[0].events).toHaveLength(2);
    expect(rec.status().save).toBe("saved");
  });

  it("sends lone events within 10 s and asks how things stand every 20 s", async () => {
    const { rec, bodies } = setup();
    rec.record("winblur");
    await wait(9_999);
    expect(bodies).toHaveLength(0);
    await wait(1);
    expect(bodies[0].events).toHaveLength(1);
    await wait(20_000);
    expect(bodies[1]).toEqual({});
  });

  it("splits a long queue, and never overlaps calls", async () => {
    let out = 0;
    let most = 0;
    const { rec, bodies, events } = setup({
      reply: async () => {
        most = Math.max(most, ++out);
        await new Promise((r) => setTimeout(r, 500));
        out--;
        return ok();
      },
    });
    for (let i = 1; i <= 900; i++) type(rec, "x".repeat(i));
    await wait(5_000);
    expect(bodies.map((b) => b.events?.length)).toEqual([LIMITS.eventsPerSync, LIMITS.eventsPerSync, 100]);
    expect(new Set(events().map((e) => e.seq)).size).toBe(900);
    expect(most).toBe(1);
  });

  it("does not wait for events the server dropped", async () => {
    const { rec, bodies } = setup({ reply: async () => ok({ lastSeq: 0 }) });
    type(rec, "a");
    await wait(22_000);
    expect(bodies).toHaveLength(2);
    expect(bodies[1]).toEqual({});
  });

  it("keeps an answer changed while the last call was out", async () => {
    const { rec, bodies } = setup({ reply: () => new Promise((r) => setTimeout(() => r(ok()), 1_000)) });
    type(rec, "a");
    await wait(2_500);
    type(rec, "ab");
    expect(rec.status().save).toBe("saving");
    await wait(3_500);
    expect(lastBody(bodies).answers).toEqual({ w: { text: "ab" } });
    expect(rec.status().save).toBe("saved");
  });

  it.each([
    ["the network fails", async () => { throw new Error("offline"); }],
    ["the server says no", async (): Promise<Sent> => ({ ok: false, error: "x" })],
  ])("tries again after 2, 4, 8 and 15 s when %s, losing nothing", async (_, broken) => {
    let down = true;
    const { rec, bodies } = setup({ reply: async () => (down ? broken() : ok()) });
    type(rec, "a");
    const counts: number[] = [];
    for (const ms of [2_000, 2_000, 4_000, 8_000, 15_000, 15_000]) {
      await wait(ms);
      counts.push(bodies.length);
    }
    expect(counts).toEqual([1, 2, 3, 4, 5, 6]);
    expect(rec.status().save).toBe("failed");
    type(rec, "ab");
    down = false;
    rec.retryNow();
    await wait(0);
    expect(lastBody(bodies)).toMatchObject({ answers: { w: { text: "ab" } } });
    expect(lastBody(bodies).events).toHaveLength(2);
    expect(rec.status().save).toBe("saved");
  });

  it("gives up on a call that never comes back", async () => {
    const { rec, bodies } = setup({ reply: () => new Promise(() => {}) });
    type(rec, "a");
    await wait(2_000 + 15_000);
    expect(rec.status().save).toBe("failed");
    await wait(2_000);
    expect(bodies).toHaveLength(2);
  });
});

describe("leaving the page", () => {
  it("sends at once with keepalive, once, and under the browser's limit", async () => {
    const { rec, bodies, opts } = setup({ reply: () => new Promise((r) => setTimeout(() => r(ok()), 100)) });
    rec.edit("w", "م".repeat(20_000), "insertFromPaste");
    rec.edit("w", "م".repeat(19_999), "deleteContentBackward");
    rec.record("hidden");
    rec.flushKeepalive();
    rec.flushKeepalive();
    await wait(0);
    expect(bodies).toHaveLength(1);
    expect(opts[0]?.keepalive).toBe(true);
    expect(new TextEncoder().encode(JSON.stringify(bodies[0])).length).toBeLessThan(60_000);
    await wait(200);
    // The rest follows in an ordinary call.
    expect(bodies.flatMap((b) => b.events ?? []).map((e) => e.type)).toEqual(["edit", "edit", "hidden"]);
  });

  it("sends an answer again when two calls were out together", async () => {
    const { rec, bodies } = setup({ reply: () => new Promise((r) => setTimeout(() => r(ok()), 1_000)) });
    type(rec, "a");
    await wait(2_000);
    type(rec, "ab");
    rec.flushKeepalive();
    await wait(1_000);
    expect(rec.status().save).toBe("saving");
    await wait(3_000);
    expect(bodies).toHaveLength(3);
    expect(bodies[2].answers).toEqual({ w: { text: "ab" } });
    expect(rec.status().save).toBe("saved");
  });

  it("a reload opens with the unsent answer and sends it and its events again", async () => {
    const before = setup({ answers: { w: { text: "old" } }, reply: async () => { throw new Error("offline"); } });
    type(before.rec, "old and new");
    await wait(300);
    before.rec.stop();

    const after = setup({ answers: { w: { text: "old" }, v: { text: "v" } }, fresh: false });
    expect(after.rec.initial).toEqual({ w: { text: "old and new" }, v: { text: "v" } });
    await wait(2_000);
    expect(after.bodies[0].answers).toEqual({ w: { text: "old and new" } });
    expect(after.events().map((e) => [e.seq, e.type])).toEqual([[1, "edit"], [2, "resume"]]);
    expect(readMirror(localStorage, "c")).toEqual({ events: [], answers: {} });
  });

  it.each(["{", "[]", '{"events":5,"answers":[1]}', '{"events":[null],"answers":{"w":5}}'])("survives a damaged copy: %s", (raw) => {
    localStorage.setItem("bsms-sit:c", raw);
    expect(readMirror(localStorage, "c")).toEqual({ events: [], answers: {} });
  });
});

describe("the end", () => {
  it("stops when the exam closes, and keeps what the server did not take", async () => {
    const { rec, bodies } = setup({ reply: async () => ok({ state: "closed" }) });
    type(rec, "a");
    await wait(2_000);
    expect(rec.status().left).toBe(true);
    type(rec, "ab");
    await wait(60_000);
    expect(bodies).toHaveLength(1);
    expect(readMirror(localStorage, "c").answers).toEqual({ w: { text: "a" } });
  });

  it("stops when the link is gone", async () => {
    const { rec } = setup({ reply: async () => "gone" });
    await wait(20_000);
    expect(rec.status().left).toBe(true);
  });

  it("hands in with everything unsent, then forgets it", async () => {
    const { rec, bodies } = setup({ reply: async (b) => ok({ candidate: b.handIn ? "handed_in" : "sitting" }) });
    for (let i = 1; i <= 500; i++) type(rec, "x".repeat(i));
    const done = rec.handIn();
    await wait(0);
    expect(await done).toBe(true);
    expect(bodies.map((b) => !!b.handIn)).toEqual([false, true]);
    const all = bodies.flatMap((b) => b.events ?? []) as SitEvent[];
    expect(all).toHaveLength(501);
    expect(all.at(-1)?.type).toBe("handin");
    expect(rec.status().left).toBe(true);
    expect(localStorage.length).toBe(0);
  });

  it("waits for a call already out before handing in", async () => {
    const { rec, bodies } = setup({
      reply: (b) => new Promise((r) => setTimeout(() => r(ok({ candidate: b.handIn ? "handed_in" : "sitting" })), 1_000)),
    });
    type(rec, "a");
    await wait(2_000);
    const done = rec.handIn();
    await wait(900);
    expect(bodies).toHaveLength(1);
    await wait(1_200);
    expect(await done).toBe(true);
  });

  it("goes on as before when the hand-in fails, with no hand-in on the record", async () => {
    let down = true;
    const { rec, bodies } = setup({ reply: async () => { if (down) throw new Error("offline"); return ok(); } });
    type(rec, "a");
    const done = rec.handIn();
    await wait(0);
    expect(await done).toBe(false);
    expect(rec.status()).toEqual({ save: "failed", left: false });
    down = false;
    type(rec, "ab");
    await wait(2_000);
    expect(lastBody(bodies).answers).toEqual({ w: { text: "ab" } });
    expect(lastBody(bodies).events?.map((e) => e.type)).toEqual(["edit", "edit"]);
  });
});
