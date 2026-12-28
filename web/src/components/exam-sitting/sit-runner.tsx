"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import "@/components/exam-builder/exam-builder.css";
import { MixedText } from "@/components/app/mixed-text";
import { useFitPictures } from "@/components/exam-builder/fit-pictures";
import type { RenderQuran } from "@/components/exam-builder/question-prompt";
import { QuranSnippet } from "@/components/exam-builder/quran-snippet";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { snippetKey, type SnippetWord } from "@/lib/exam-builder/quran-lines";
import { trapWord } from "@/lib/exam-sitting/trap";
import type { Answers, StudentPaper } from "@/lib/exam-sitting/types";
import { reloadPage, syncWith } from "./sit-api";
import { SitQuestion } from "./sit-question";
import { browserStore, createRecorder, type RecorderStatus } from "./sit-recorder";
import { watchPage } from "./sit-signals";
import { isAnswered, sectionHeading, unansweredWords } from "./sit-text";
import "./sit.css";

export type SitRunnerProps = {
  token: string;
  candidateId: string;
  name: string;
  /** From `studentPaper()`, the only paper shape allowed here. */
  paper: StudentPaper;
  answers: Answers;
  lastSeq: number;
  words: Record<string, SnippetWord[]>;
  imageUrls: Record<string, string>;
};

const never = () => () => {};

/**
 * The exam. The server sends it readable but not writable; once the script is
 * running it is drawn again with the recorder behind it, so there is no moment
 * when something can be typed and not recorded.
 */
export function SitRunner(props: SitRunnerProps) {
  const live = useSyncExternalStore(never, () => true, () => false);
  return <Exam key={live ? "live" : "still"} live={live} {...props} />;
}

const STILL: RecorderStatus = { save: "saved", left: false, superseded: false };
const SAVE_WORDS = { saved: "Saved", saving: "Saving", failed: "Not saved, trying again" } as const;

function Exam({ live, token, candidateId, name, paper, answers, lastSeq, words, imageUrls }: SitRunnerProps & { live: boolean }) {
  const router = useRouter();
  const [recorder] = useState(() =>
    live ? createRecorder({ candidateId, lastSeq, answers, send: syncWith(token), store: browserStore() }) : null,
  );
  const status = useSyncExternalStore(
    recorder?.subscribe ?? never,
    recorder?.status ?? (() => STILL),
    () => STILL,
  );
  const initial = recorder?.initial ?? answers;
  const [answered, setAnswered] = useState(() => new Set(paper.items.filter((i) => isAnswered(initial[i.id])).map((i) => i.id)));
  const onAnswered = useCallback((id: string, on: boolean) => {
    setAnswered((was) => {
      if (was.has(id) === on) return was;
      const next = new Set(was);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  }, []);

  const renderQuran = useMemo<RenderQuran>(() => function SitQuran(ref, fallback, where) {
    const got = words[snippetKey(ref)];
    if (!got?.length) return fallback;
    return (
      <QuranSnippet words={got} variant="screen" size={where === "option" ? "option" : "passage"} basmala={ref.basmala} circle={ref.circle} />
    );
  }, [words]);
  useFitPictures();

  useEffect(() => {
    if (!recorder) return;
    recorder.start();
    const onVisibility = () => {
      const hidden = document.visibilityState === "hidden";
      recorder.record(hidden ? "hidden" : "visible");
      if (hidden) recorder.flushKeepalive();
    };
    const onBlur = () => recorder.record("winblur");
    const onFocus = () => recorder.record("winfocus");
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", recorder.flushKeepalive);
    window.addEventListener("blur", onBlur);
    window.addEventListener("focus", onFocus);
    window.addEventListener("online", recorder.retryNow);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", recorder.flushKeepalive);
      window.removeEventListener("blur", onBlur);
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("online", recorder.retryNow);
      recorder.stop();
    };
  }, [recorder]);

  const { left, superseded } = status;
  const hiddenWords = useMemo(
    () => new Map(paper.items.filter((i) => i.kind === "short").map((i) => [i.id, trapWord(candidateId, i.id)])),
    [paper.items, candidateId],
  );
  // After the effect above, so the record opens with the reload it may be.
  useEffect(() => {
    if (!recorder || left || superseded) return;
    return watchPage(recorder, hiddenWords);
  }, [recorder, left, superseded, hiddenWords]);

  // Closed, handed in or gone: the server draws what comes next. Asked again
  // until it does, in case the connection has just dropped.
  useEffect(() => {
    if (!left) return;
    router.refresh();
    const id = setInterval(() => router.refresh(), 5_000);
    return () => clearInterval(id);
  }, [left, router]);

  if (superseded) return <OpenElsewhere />;

  const total = paper.items.length;
  const notes = paper.notes.map((n) => n.trim()).filter(Boolean);

  return (
    <>
      <div className="sit-bar sticky top-0 z-20 -mx-4 mb-4 border-b border-border bg-background px-4 pb-2 sm:-mx-6 sm:px-6">
        <div className="flex items-center gap-3">
          <div className="min-w-0 flex-1 text-sm">
            <p className={status.save === "failed" ? "font-bold text-destructive" : "font-bold"}>{SAVE_WORDS[status.save]}</p>
            <p className="text-muted-foreground tabular-nums">{answered.size} of {total} answered</p>
          </div>
          <HandIn left={total - answered.size} disabled={!recorder || left} handIn={async () => (recorder ? recorder.handIn() : false)} />
        </div>
        {/* Only trouble is read out. "Saving, Saved" every few seconds would talk over the exam. */}
        <p role="status" className="sr-only">{status.save === "failed" ? "Not saved, trying again" : ""}</p>
      </div>

      <article className="exam-sheet space-y-8 rounded-xl px-4 py-6 text-base sm:px-8 sm:py-8">
        <header className="space-y-1 border-b border-foreground pb-4">
          <h1 className="text-center font-sans text-xl leading-tight break-words">{paper.title.trim() || "Exam paper"}</h1>
          {paper.dateLabel.trim() ? <p className="text-center italic">{paper.dateLabel}</p> : null}
          <div className="flex flex-wrap justify-between gap-x-4 pt-2">
            <p>Name: {name}</p>
            {paper.durationLabel.trim() ? <p>Duration: {paper.durationLabel}</p> : null}
          </div>
          {notes.length > 0 ? (
            <div className="pt-2">
              <p>Note:</p>
              <ol className="list-decimal pl-6">
                {notes.map((n, i) => (
                  <li key={i}>
                    <MixedText text={n} variant="auto" />
                  </li>
                ))}
              </ol>
            </div>
          ) : null}
        </header>
        {paper.sections.map((section) => (
          <section key={section.id} aria-labelledby={`s-${section.id}`} className="space-y-6">
            <h2 id={`s-${section.id}`} className="text-center font-sans text-lg leading-tight break-words">{sectionHeading(section)}</h2>
            {section.kind === "offline" ? (
              <p className="text-center">Your teacher will do this part with you.</p>
            ) : (
              paper.items.filter((i) => i.sectionId === section.id).map((item) => (
                <SitQuestion
                  key={item.id} item={item} hiddenWord={hiddenWords.get(item.id)} imageUrls={imageUrls} renderQuran={renderQuran} recorder={recorder}
                  initial={initial[item.id]} locked={left} onAnswered={onAnswered}
                />
              ))
            )}
          </section>
        ))}
      </article>
    </>
  );
}

/**
 * In place of the exam, so nothing more can be written here. Carrying on is a
 * reload: that claims the exam again and draws the answers the server has now.
 */
function OpenElsewhere() {
  return (
    <div role="alert" className="flex min-h-[70svh] flex-col items-center justify-center gap-5 text-center">
      <p className="max-w-md text-lg">
        This exam is open somewhere else. Carry on there, or press the button to carry on here instead.
      </p>
      <Button size="lg" className="h-11 px-8 text-base" onClick={reloadPage}>Carry on here</Button>
    </div>
  );
}

function HandIn({ left, disabled, handIn }: { left: number; disabled: boolean; handIn: () => Promise<boolean> }) {
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<"ask" | "sending" | "failed">("ask");
  const sending = state === "sending";

  async function go() {
    setState("sending");
    // When it goes through this stays as it is until the next screen arrives.
    if (!(await handIn())) setState("failed");
  }

  return (
    <>
      <Button size="lg" className="px-5" disabled={disabled} onClick={() => { setState("ask"); setOpen(true); }}>
        Hand in
      </Button>
      <Dialog open={open} onOpenChange={(next) => { if (!sending) setOpen(next); }}>
        <DialogContent showCloseButton={false}>
          <DialogHeader>
            <DialogTitle>Hand in your exam?</DialogTitle>
            <DialogDescription>
              {unansweredWords(left)} You cannot change your answers after you hand in.
            </DialogDescription>
          </DialogHeader>
          <p role="alert" className="text-sm text-destructive empty:hidden">
            {state === "failed" ? "That did not go through. Your answers are safe on this device. Check your connection and try again." : ""}
          </p>
          <DialogFooter>
            <Button variant="outline" size="lg" disabled={sending} onClick={() => setOpen(false)}>Keep working</Button>
            <Button size="lg" disabled={sending} onClick={go}>{sending ? "Handing in" : "Hand in"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
