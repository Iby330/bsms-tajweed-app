/**
 * The part of the exam done with the teacher in person, in the review: what the
 * paper asks for, and a box for its marks. The student is sent none of this.
 */
import { MixedText } from "@/components/app/mixed-text";
import { OptionList, QuestionPrompt, type RenderQuran } from "@/components/exam-builder/question-prompt";
import type { Practical } from "@/lib/exam-builder/types";
import type { ReviewQuestion } from "@/lib/exam-sitting/marking";
import { MarkInput } from "./online-marks";

export function OnlineInPersonQuestion({ q: { item, number }, label, imageUrls, renderQuran }: {
  q: ReviewQuestion;
  label: string;
  imageUrls: Record<string, string>;
  renderQuran: RenderQuran;
}) {
  const scheme = (item.answer ?? "").trim();
  const options = item.kind === "mcq" ? (item.options ?? []) : [];
  return (
    <article aria-label={label} className="grid gap-3 border border-line bg-card p-4 sm:p-5">
      <div className="flex items-start gap-3">
        <span className="font-semibold tabular-nums">{number}.</span>
        <div className="min-w-0 flex-1 font-medium">
          <QuestionPrompt prompt={item.prompt} images={item.prompt_images} imageUrls={imageUrls}
            quran={item.prompt_quran} renderQuran={renderQuran} variant="screen" />
        </div>
      </div>
      {options.length > 0 && <OptionList options={options} imageUrls={imageUrls} showCorrect renderQuran={renderQuran} variant="screen" />}
      {scheme && (
        <div className="grid gap-1 border-l-2 border-ok/60 pl-3">
          <h4 className="text-xs font-semibold text-ok">Mark scheme</h4>
          <MixedText text={scheme} variant="quran" className="text-sm" />
        </div>
      )}
      <MarkInput id={item.id} max={item.marks} label={label} />
    </article>
  );
}

/** A practical that is a marking table: one mark for all of it, as the printed paper has. */
export function OnlineInPersonTable({ sectionId, title, table }: { sectionId: string; title: string; table: Practical }) {
  const columns = table.columns.map((c) => c.trim()).filter(Boolean);
  return (
    <div className="grid gap-3 border border-line bg-card p-4 sm:p-5">
      <p className="text-sm">
        {table.rows} {table.rows === 1 ? "question" : "questions"}{columns.length > 0 && `, marked on: ${columns.join(", ")}`}.
        {" "}Enter one mark for the whole table.
      </p>
      <MarkInput id={sectionId} max={table.marks} label={title} />
    </div>
  );
}
