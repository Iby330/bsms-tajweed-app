/**
 * One question in the review: the question as on the paper, what the student
 * answered, the mark scheme, and what the record says about how the answer
 * was written. A server component: only the replay is interactive.
 */
import type { ReactNode } from "react";
import { OptionList, QuestionPrompt, type RenderQuran } from "@/components/exam-builder/question-prompt";
import { MixedText } from "@/components/app/mixed-text";
import { marksLabel } from "@/lib/exam-builder/numbering";
import type { PaperItem } from "@/lib/exam-builder/types";
import { clockSeconds, duration } from "@/lib/exam-sitting/format";
import type { ItemSummary, Paste, QuestionCopy } from "@/lib/exam-sitting/integrity";
import { chosen, markMcq, type McqMark, type ReviewQuestion } from "@/lib/exam-sitting/marking";
import type { ReplayStep } from "@/lib/exam-sitting/replay";
import type { Answer } from "@/lib/exam-sitting/types";
import { cn } from "@/lib/utils";
import { ANSWER_FONT } from "./online-answer-font";
import { Pill } from "./online-pills";
import { OnlineReplay } from "./online-replay";

export const questionAnchor = (itemId: string) => `question-${itemId}`;

export function OnlineReviewQuestion({ q, label, answer, hiddenWord, summary, steps, imageUrls, renderQuran, markInput }: {
  q: ReviewQuestion;
  /** "Question 3", or with its section when the paper has several. */
  label: string;
  answer: Answer | undefined;
  /** The word hidden in this written question. Null for multiple choice. */
  hiddenWord: string | null;
  summary: ItemSummary;
  steps: ReplayStep[];
  imageUrls: Record<string, string>;
  renderQuran: RenderQuran;
  /** Where the teacher enters the marks. Multiple choice has none. */
  markInput?: ReactNode;
}) {
  const { item, number } = q;
  const written = item.kind === "short";
  const when = whenLine(summary);
  const scheme = (item.answer ?? "").trim();
  return (
    <article id={questionAnchor(item.id)} aria-label={label} tabIndex={-1}
      className="grid scroll-mt-[calc(var(--chrome-top,0px)+1rem)] gap-4 border border-line bg-card p-4 outline-none target:border-brand sm:p-5">
      <div className="flex items-start gap-3">
        <span className="font-semibold tabular-nums">{number}.</span>
        <div className="min-w-0 flex-1 font-medium">
          <QuestionPrompt prompt={item.prompt} images={item.prompt_images} imageUrls={imageUrls}
            quran={item.prompt_quran} renderQuran={renderQuran} variant="screen" />
        </div>
        <span className="shrink-0 text-sm text-muted-foreground">{marksLabel(item.marks)}</span>
      </div>

      {item.kind === "mcq"
        ? <Choices item={item} answer={answer} imageUrls={imageUrls} renderQuran={renderQuran} />
        : <Written answer={answer} />}

      {(scheme || written) && (
        <div className="grid gap-1 border-l-2 border-ok/60 pl-3">
          <h4 className="text-xs font-semibold text-ok">Mark scheme</h4>
          {scheme
            ? <MixedText text={scheme} variant="quran" className="text-sm" />
            : <p className="text-sm text-muted-foreground">The paper has no answer written for this question.</p>}
        </div>
      )}

      {markInput}

      {(written || when) && (
        <p className="text-sm text-muted-foreground">
          {[written && numbersLine(summary), when].filter(Boolean).join(" ")}
          {/* Not on paper: it only works while students do not know of it. */}
          {written && hiddenWord && <span className="block print:hidden">Hidden word for this question: {hiddenWord}.</span>}
        </p>
      )}
      {summary.qcopies.map((c, i) => <CopiedBlock key={i} copy={c} />)}

      {written && (
        <>
          {!summary.matchesRecord && (
            <p className="rounded-lg bg-warn/15 px-3 py-2 text-sm text-warn">
              {summary.editCount === 0
                ? "There is an answer here but no record of it being typed."
                : "The saved answer is not the same as the one the record of typing gives. The replay shows what was recorded."}
            </p>
          )}
          {summary.pastes.map((p, i) => <PastedBlock key={i} paste={p} />)}
          <OnlineReplay itemId={item.id} steps={steps} label={label} />
        </>
      )}
    </article>
  );
}

/** "Typed 412 characters, deleted 38, pasted 0. About 3 min 20 s of writing." Exported for tests. */
export function numbersLine(s: ItemSummary): string {
  if (s.editCount === 0) return "No typing was recorded here.";
  const typed = `Typed ${s.typedChars} ${s.typedChars === 1 ? "character" : "characters"}`;
  const time = s.activeMs < 1000 ? "Under a second of writing." : `About ${duration(s.activeMs)} of writing.`;
  return `${typed}, deleted ${s.deletedChars}, pasted ${s.pastedChars}. ${time}`;
}

/** "Started at 6:14:32 pm. Came back to it 2 times." Empty when it was never answered. Exported for tests. */
export function whenLine({ firstAt, visits }: ItemSummary): string {
  if (firstAt === null) return "";
  const back = visits - 1;
  return `Started at ${clockSeconds(firstAt)}.${back > 0 ? ` Came back to it ${back === 1 ? "once" : `${back} times`}.` : ""}`;
}

function Written({ answer }: { answer: Answer | undefined }) {
  const text = answer && "text" in answer ? answer.text : "";
  return (
    <div className="grid gap-1">
      <h4 className="text-xs font-semibold text-muted-foreground">Their answer</h4>
      {text.trim()
        ? <p dir="auto" style={{ fontFamily: ANSWER_FONT }} className="bg-muted px-3 py-2 break-words whitespace-pre-wrap">{text}</p>
        : <p className="text-sm text-muted-foreground">No answer.</p>}
    </div>
  );
}

const MARKS: Record<McqMark, { tone: "ok" | "danger" | "warn" | "quiet"; text: string }> = {
  right: { tone: "ok", text: "Correct" },
  wrong: { tone: "danger", text: "Wrong" },
  unanswered: { tone: "quiet", text: "No answer" },
  not_marked: { tone: "warn", text: "Not marked: the paper has no correct option" },
};

function Choices({ item, answer, imageUrls, renderQuran }: {
  item: PaperItem;
  answer: Answer | undefined;
  imageUrls: Record<string, string>;
  renderQuran: RenderQuran;
}) {
  const mark = markMcq(item, answer);
  const picks = new Set(chosen(answer));
  return (
    <div className="grid gap-2">
      <Pill tone={MARKS[mark].tone}>{MARKS[mark].text}</Pill>
      {mark === "not_marked" && picks.size === 0 && <p className="text-sm text-muted-foreground">No answer.</p>}
      <div className="grid gap-1">
        {(item.options ?? []).map((o, i) => {
          const picked = picks.has(i);
          return (
            <div key={i}
              className={cn(
                "online-review-option flex flex-wrap items-start justify-between gap-x-3 gap-y-1 rounded-md px-2 py-1.5 text-sm",
                picked && (mark === "not_marked" ? "bg-muted" : o.correct ? "bg-ok/15" : "bg-danger/15"),
              )}>
              {/* One option at a time, so each can carry its own labels. The tick is the mark scheme's. */}
              <div className="min-w-0 flex-1">
                <OptionList options={[o]} imageUrls={imageUrls} showCorrect renderQuran={renderQuran} variant="screen" />
              </div>
              <span className="flex shrink-0 flex-wrap gap-2 text-xs font-semibold">
                {picked && <span>Their choice</span>}
                {o.correct && <span className="text-ok" aria-hidden>Correct answer</span>}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function CopiedBlock({ copy }: { copy: QuestionCopy }) {
  return (
    <div className="grid gap-1 border-l-2 border-warn bg-warn/15 px-3 py-2">
      <p className="text-xs font-semibold text-warn">Copied from the question at {clockSeconds(copy.t)}</p>
      <p dir="auto" className="text-sm break-words whitespace-pre-wrap">{copy.text}</p>
    </div>
  );
}

function PastedBlock({ paste }: { paste: Paste }) {
  return (
    <div className="grid gap-1 border-l-2 border-warn bg-warn/15 px-3 py-2">
      <p className="text-xs font-semibold text-warn">
        Pasted or dragged in at {clockSeconds(paste.t)}, {paste.len} {paste.len === 1 ? "character" : "characters"}
      </p>
      <p dir="auto" style={{ fontFamily: ANSWER_FONT }} className="text-sm break-words whitespace-pre-wrap">{paste.text}</p>
      {paste.len > paste.text.length && (
        <p className="text-xs text-muted-foreground">Only the first {paste.text.length} characters were kept.</p>
      )}
    </div>
  );
}
