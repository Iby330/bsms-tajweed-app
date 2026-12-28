// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/exam-sitting/public", () => ({ syncCandidate: vi.fn() }));

import { syncCandidate } from "@/lib/exam-sitting/public";
import { POST } from "./route";

const TOKEN = "t".repeat(43);
const post = (body: string, token = TOKEN, headers: Record<string, string> = {}) =>
  POST(new Request("https://x.test/", { method: "POST", body, headers }), { params: Promise.resolve({ token }) });

beforeEach(() => vi.mocked(syncCandidate).mockReset().mockResolvedValue({
  ok: true, state: "open", candidate: "sitting", lastSeq: 0, now: 0, opensAt: null,
}));

describe("POST /sit/[token]/sync", () => {
  it("passes a good call on and is never cached", async () => {
    const res = await post('{"start":true}', TOKEN, { "user-agent": "UA" });
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(syncCandidate).toHaveBeenCalledWith(TOKEN, { start: true }, { userAgent: "UA" });
  });

  it.each([
    ["a malformed token", () => post("{}", "nope"), 404],
    ["a body that is not JSON", () => post("start"), 400],
    ["a body that is not an object", () => post("[]"), 400],
    ["a body over the limit", () => post(JSON.stringify({ a: "x".repeat(256_000) })), 413],
    ["a body that says it is over the limit", () => post("{}", TOKEN, { "content-length": "256001" }), 413],
  ])("refuses %s", async (_, call, status) => {
    const res = await call();
    expect(res.status).toBe(status);
    expect(await res.json()).toMatchObject({ ok: false });
    expect(syncCandidate).not.toHaveBeenCalled();
  });

  it("says 404 for a token that is nobody's and 500 when the database fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.mocked(syncCandidate).mockResolvedValueOnce(null);
    expect((await post("{}")).status).toBe(404);
    vi.mocked(syncCandidate).mockRejectedValueOnce(new Error("down"));
    expect((await post("{}")).status).toBe(500);
  });
});
