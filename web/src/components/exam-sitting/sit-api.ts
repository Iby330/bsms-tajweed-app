import type { SyncRequest, SyncResponse } from "@/lib/exam-sitting/types";

/** `gone`: the link is nobody's any more (the teacher deleted the sitting). */
export type Sent = SyncResponse | "gone";
export type Send = (body: SyncRequest, opts?: { keepalive?: boolean; signal?: AbortSignal }) => Promise<Sent>;

/** On its own so that a test can stand in for it. */
export function reloadPage() {
  window.location.reload();
}

/** Rejects when no readable answer came back, which is the caller's cue to try again. */
export function syncWith(token: string): Send {
  return async (body, opts) => {
    const res = await fetch(`/sit/${token}/sync`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      cache: "no-store",
      ...opts,
    });
    if (res.status === 404) return "gone";
    return (await res.json()) as SyncResponse;
  };
}
