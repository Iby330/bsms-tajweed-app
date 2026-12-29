/**
 * Narrowing the sitting rows the database hands back to the shapes in
 * types.ts. The jsonb columns are typed `Json` by the generator, so nothing in
 * them is trusted: a value that is not what it should be reads as empty.
 */
import type { Database, Json } from "@/lib/database.types";
import { toPaperItem, toSection, type ItemRow, type SectionRow } from "@/lib/exam-builder/parse";
import { SIT_EVENT_TYPES, type Answers, type Marks, type SitEvent, type SitEventType, type Snapshot } from "./types";

type EventCols = Pick<
  Database["public"]["Tables"]["exam_sitting_events"]["Row"],
  "seq" | "item_id" | "type" | "data" | "client_at"
>;

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);
const text = (v: unknown) => (typeof v === "string" ? v : "");
const objects = (v: unknown) => (Array.isArray(v) ? v.filter(isObject) : []);

export function parseSnapshot(v: Json): Snapshot {
  const snap: Record<string, unknown> = isObject(v) ? v : {};
  const paper = isObject(snap.paper) ? snap.paper : {};
  return {
    paper: {
      title: text(paper.title),
      date_label: text(paper.date_label),
      duration_label: text(paper.duration_label),
      notes: Array.isArray(paper.notes) ? paper.notes.filter((n): n is string => typeof n === "string") : [],
      code: text(paper.code),
      season: text(paper.season),
    },
    // Written by buildSnapshot from these very row types.
    sections: objects(snap.sections).map((s) => toSection(s as unknown as SectionRow)),
    items: objects(snap.items).map((i) => toPaperItem(i as unknown as ItemRow)),
  };
}

export function parseAnswers(v: Json): Answers {
  const out: Answers = {};
  if (!isObject(v)) return out;
  for (const [id, answer] of Object.entries(v)) {
    if (!isObject(answer)) continue;
    if (typeof answer.text === "string") out[id] = { text: answer.text };
    else if (Array.isArray(answer.choices)) {
      out[id] = { choices: answer.choices.filter((n): n is number => typeof n === "number") };
    }
  }
  return out;
}

/** Numbers only. Whether one fits its question is `markOf`'s to say. */
export function parseMarks(v: Json): Marks {
  if (!isObject(v)) return {};
  return Object.fromEntries(Object.entries(v).filter((e): e is [string, number] => typeof e[1] === "number"));
}

const TYPES: ReadonlySet<string> = new Set(SIT_EVENT_TYPES);

/** Database rows as the events the integrity functions read. A type this code does not know is left out. */
export function toSitEvents(rows: EventCols[]): SitEvent[] {
  return rows.flatMap((r) =>
    TYPES.has(r.type)
      ? [{
          seq: r.seq,
          t: Date.parse(r.client_at),
          item: r.item_id,
          type: r.type as SitEventType,
          data: isObject(r.data) ? r.data : {},
        }]
      : [],
  );
}
