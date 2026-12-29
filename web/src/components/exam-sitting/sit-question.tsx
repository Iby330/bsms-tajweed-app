"use client";

import { memo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { MixedText } from "@/components/app/mixed-text";
import { QuestionPrompt, type RenderQuran } from "@/components/exam-builder/question-prompt";
import { Textarea } from "@/components/ui/textarea";
import { marksLabel } from "@/lib/exam-builder/numbering";
import { trapSentence } from "@/lib/exam-sitting/trap";
import { LIMITS, type Answer, type StudentItem } from "@/lib/exam-sitting/types";
import { SitArabicKeys } from "./sit-arabic-keys";
import { backspaceAt, insertAt, type Edited } from "./sit-arabic-layout";
import type { Recorder } from "./sit-recorder";
import { isAnswered } from "./sit-text";

type Props = {
  item: StudentItem;
  /** This student's hidden word for a written question. Undefined for multiple choice, which never has one. */
  hiddenWord: string | undefined;
  imageUrls: Record<string, string>;
  renderQuran: RenderQuran;
  /** Null while the server's HTML has no script behind it yet: nothing can be typed unrecorded. */
  recorder: Recorder | null;
  initial: Answer | undefined;
  /** The exam has ended under this page. */
  locked: boolean;
  onAnswered: (id: string, answered: boolean) => void;
};

/**
 * Out of sight and out of the way, but still in a selection and in what is
 * copied. So not `display: none`, `visibility: hidden` or `user-select: none`,
 * which would leave it out. Inline, so it cannot show before the CSS arrives.
 */
const UNSEEN: CSSProperties = {
  position: "absolute", width: "1px", height: "1px", overflow: "hidden", opacity: 0,
  fontSize: "1px", lineHeight: "1px", whiteSpace: "nowrap", pointerEvents: "none", userSelect: "text",
};

export const SitQuestion = memo(function SitQuestion(props: Props) {
  const { item, hiddenWord, imageUrls, renderQuran } = props;
  const labelledBy = `n-${item.id} p-${item.id}`;
  return (
    <div data-sit-question={item.id} className="sit-q space-y-3">
      <div className="flex items-baseline gap-2 font-bold">
        <span id={`n-${item.id}`}>{item.number}.</span>
        <div id={`p-${item.id}`} className="relative min-w-0 flex-1 break-words">
          <QuestionPrompt
            prompt={item.prompt} images={item.promptImages} imageUrls={imageUrls}
            quran={item.promptQuran} renderQuran={renderQuran} variant="screen"
          />
          {item.selectMany ? <p className="mt-1 font-normal">(Select all that apply)</p> : null}
          {item.kind === "short" && hiddenWord ? <span aria-hidden="true" style={UNSEEN}>{trapSentence(hiddenWord)}</span> : null}
        </div>
        <span className="shrink-0 whitespace-nowrap">{marksLabel(item.marks)}</span>
      </div>
      {item.kind === "mcq" ? <Choices {...props} labelledBy={labelledBy} /> : <Written {...props} labelledBy={labelledBy} />}
    </div>
  );
});

type AnswerProps = Props & { labelledBy: string };

/**
 * A written answer. The box is left to the browser (uncontrolled) and read on
 * every `input`, so what is recorded is what is really in it, whatever put it
 * there: a keyboard, an Arabic input method, dictation, undo.
 */
function Written({ item, recorder, initial, locked, onAnswered, labelledBy }: AnswerProps) {
  const rows = Math.max(3, item.answerLines);
  const id = item.id;
  const box = useRef<HTMLTextAreaElement>(null);
  /** The caret has been put somewhere, by the student or by a key on the screen. */
  const placed = useRef(false);

  const read = (el: HTMLTextAreaElement, inputType: string) => {
    if (!recorder) return;
    recorder.edit(id, el.value, inputType);
    onAnswered(id, isAnswered({ text: el.value }));
  };
  const selected = (el: HTMLTextAreaElement) =>
    ({ text: el.value.slice(el.selectionStart, el.selectionEnd).slice(0, LIMITS.copyChars) });

  /** A key on the screen. The box is not focused for it: on a phone that would bring up the phone's own keyboard. */
  const press = (change: (value: string, start: number, end: number) => Edited, inputType: string) => {
    const el = box.current;
    if (!el || !recorder || locked) return;
    // A box not yet touched reports its caret at the start, in front of an
    // answer saved earlier. The student means to carry on from the end.
    const untouched = !placed.current && el.selectionEnd === 0;
    const start = untouched ? el.value.length : el.selectionStart;
    const { value, caret } = change(el.value, start, untouched ? start : el.selectionEnd);
    placed.current = true;
    if (value === el.value) return;
    el.value = value;
    el.setSelectionRange(caret, caret);
    // Where the box does not grow with its text, keep the end in sight.
    if (caret === value.length) el.scrollTop = el.scrollHeight;
    read(el, inputType);
  };

  return (
    <div className="space-y-1">
      <Textarea
        ref={box}
        aria-labelledby={labelledBy}
        defaultValue={initial && "text" in initial ? initial.text : ""}
        readOnly={!recorder || locked}
        rows={rows}
        maxLength={LIMITS.answerChars}
        dir="auto" spellCheck={false} autoComplete="off" autoCorrect="off" autoCapitalize="sentences"
        // The box grows with its text (field-sizing), and then `rows` is not
        // read, so the lines the paper gives are set as a height too.
        style={{ minHeight: `calc(${rows} * 1.6em + 1.25rem)` }}
        className="border-ink-3 bg-white py-2.5 font-sans text-base leading-[1.6] md:text-base dark:bg-white"
        onInput={(e) => read(e.currentTarget, (e.nativeEvent as InputEvent).inputType ?? "")}
        onCompositionEnd={(e) => read(e.currentTarget, "insertCompositionText")}
        onFocus={() => {
          placed.current = true;
          recorder?.record("focus", id);
        }}
        onBlur={(e) => {
          read(e.currentTarget, "");
          recorder?.record("blur", id);
        }}
        onPaste={(e) => {
          const text = e.clipboardData.getData("text/plain");
          recorder?.record("paste", id, { text: text.slice(0, LIMITS.pasteChars), len: text.length });
        }}
        onDrop={(e) => {
          const text = e.dataTransfer.getData("text/plain");
          recorder?.record("drop", id, { text: text.slice(0, LIMITS.copyChars) });
        }}
        onCopy={(e) => recorder?.record("copy", id, selected(e.currentTarget))}
        onCut={(e) => recorder?.record("cut", id, selected(e.currentTarget))}
      />
      <SitArabicKeys
        disabled={!recorder || locked}
        onInsert={(text) => press((value, start, end) => insertAt(value, start, end, text), "insertText")}
        onDelete={() => press(backspaceAt, "deleteContentBackward")}
      />
    </div>
  );
}

function Choices({ item, imageUrls, renderQuran, recorder, initial, locked, onAnswered, labelledBy }: AnswerProps) {
  const [picked, setPicked] = useState<number[]>(initial && "choices" in initial ? initial.choices : []);
  const amongArabic = item.options.some((o) => o.quran || o.image);

  const pick = (i: number, on: boolean) => {
    if (!recorder) return;
    const next = item.selectMany ? [...picked.filter((n) => n !== i), ...(on ? [i] : [])].sort((a, b) => a - b) : [i];
    setPicked(next);
    recorder.choose(item.id, next);
    onAnswered(item.id, next.length > 0);
  };

  return (
    <div role={item.selectMany ? "group" : "radiogroup"} aria-labelledby={labelledBy} className="exam-q-options grid gap-2">
      {item.options.map((o, i) => (
        <label
          key={i}
          className="flex min-h-11 items-center gap-3 rounded-lg border border-ink-3 px-3 py-2 has-checked:border-primary has-checked:bg-primary/15 has-focus-visible:ring-3 has-focus-visible:ring-ring/60"
        >
          <input
            type={item.selectMany ? "checkbox" : "radio"}
            name={`q-${item.id}`}
            className="size-5 shrink-0 accent-primary outline-none"
            checked={picked.includes(i)}
            disabled={!recorder || locked}
            onChange={(e) => pick(i, e.currentTarget.checked)}
          />
          <span className="min-w-0 flex-1 space-y-1 break-words">
            {o.text ? (
              <MixedText text={o.text} variant="quran" className={amongArabic && !o.quran && !o.image ? "block text-[1.15em]" : "block"} />
            ) : null}
            <OptionArabic image={o.image} url={o.image ? imageUrls[o.image] : undefined}>
              {(picture) => (o.quran ? renderQuran(o.quran, picture, "option") : picture)}
            </OptionArabic>
          </span>
        </label>
      ))}
    </div>
  );
}

/** An option's picture, as the shared (display only) OptionList draws it. */
function OptionArabic({ image, url, children }: {
  image: string | null;
  url: string | undefined;
  children: (picture: ReactNode) => ReactNode;
}) {
  if (!image) return children(null);
  if (!url) return children(<span className="text-sm text-muted-foreground">Picture missing</span>);
  return children(
    // Signed, short-lived storage URLs: next/image would cache them past expiry.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={url} alt="Arabic text for this option" loading="lazy" className="exam-q-image block h-auto w-auto"
      style={{ maxWidth: "100%", maxHeight: "var(--exam-pic-max, 9rem)" }}
    />,
  );
}
