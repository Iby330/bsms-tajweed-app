/** The order a student took the questions in, and how much of the screen the exam had. For the review page. */
import { clockSeconds, duration } from "@/lib/exam-sitting/format";
import { isNarrow, roughShare, type ItemSummary, type WindowSummary } from "@/lib/exam-sitting/integrity";

/** Closed until asked for; online-review.css opens it on paper. */
export function OnlineOrder({ items, labels }: { items: Record<string, ItemSummary>; labels: Map<string, string> }) {
  const rows = Object.entries(items)
    .flatMap(([id, s]) => (s.firstAt === null ? [] : [{ id, at: s.firstAt, spent: timeSpent(s) }]))
    .sort((a, b) => a.at - b.at);
  if (rows.length === 0) return null;
  return (
    <details className="grid gap-3">
      <summary className="w-fit cursor-pointer text-lg font-semibold">Order the questions were answered in</summary>
      <p className="mt-2 text-sm text-muted-foreground">
        When each question was first answered, and the time spent in its answer box.
      </p>
      <ol className="mt-3 grid gap-px border border-line bg-line">
        {rows.map(({ id, at, spent }) => (
          <li key={id} className="flex flex-wrap gap-x-4 gap-y-0.5 bg-card px-4 py-2 text-sm">
            <span className="w-24 shrink-0 text-muted-foreground tabular-nums">{clockSeconds(at)}</span>
            <span className="flex-1 basis-40">{labels.get(id)}</span>
            <span className="text-muted-foreground tabular-nums">{spent}</span>
          </li>
        ))}
      </ol>
    </details>
  );
}

function timeSpent({ focusMs, activeMs }: ItemSummary): string {
  if (focusMs === null) return "Multiple choice, not timed";
  // A record that starts part way through may have the typing and not the focus.
  const ms = focusMs || activeMs;
  return ms < 1000 ? "Under a second" : duration(ms);
}

export function windowLine({ seen, share }: WindowSummary): string {
  if (!seen) return "Not recorded";
  if (share === null) return "Phone or small screen, so not compared";
  return isNarrow(share) ? `At its narrowest, ${roughShare(share)} of the screen` : "Most or all of the screen throughout";
}

export function screensLine({ seen, second }: WindowSummary): string {
  if (!seen) return "Not recorded";
  return second ? "A second screen was connected" : "None that the browser told us about";
}
