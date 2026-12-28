import { syncCandidate } from "@/lib/exam-sitting/public";
import { isToken } from "@/lib/exam-sitting/token";
import { LIMITS, type SyncResponse } from "@/lib/exam-sitting/types";

/**
 * Where the exam page saves to. A route handler and not a server action, so
 * that it answers `fetch(…, { keepalive: true })` from a closing tab, and so
 * that a page opened before a deploy can still save after it.
 */
export const dynamic = "force-dynamic";

function reply(status: number, body: SyncResponse): Response {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
}
const refuse = (status: number, error: string) => reply(status, { ok: false, error });

export async function POST(request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!isToken(token)) return refuse(404, "This link does not work.");

  // The header first, to turn a big body away unread; then the body itself,
  // because the header is only what the caller says.
  if (Number(request.headers.get("content-length") ?? 0) > LIMITS.bodyBytes) return refuse(413, "Too much at once.");
  let body: unknown;
  try {
    const bytes = await request.arrayBuffer();
    if (bytes.byteLength > LIMITS.bodyBytes) return refuse(413, "Too much at once.");
    body = JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    return refuse(400, "That was not JSON.");
  }
  if (typeof body !== "object" || body === null || Array.isArray(body)) return refuse(400, "That was not a request.");

  try {
    const result = await syncCandidate(token, body, { userAgent: request.headers.get("user-agent") });
    if (!result) return refuse(404, "This link does not work.");
    return reply(result.ok ? 200 : 500, result);
  } catch (e) {
    console.error("exam sitting sync", e instanceof Error ? e.message : e);
    return refuse(500, "That could not be saved.");
  }
}
