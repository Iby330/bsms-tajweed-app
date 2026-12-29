import type { Metadata } from "next";
import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import { Crumbs } from "@/components/app/crumbs";
import type { RenderQuran } from "@/components/exam-builder/question-prompt";
import { QuranSnippet } from "@/components/exam-builder/quran-snippet";
import { OnlineInPersonQuestion, OnlineInPersonTable } from "@/components/exam-sitting/online-in-person";
import { MarkInput, MarksProvider, MarkTotals } from "@/components/exam-sitting/online-marks";
import { OnlineOrder, screensLine, windowLine } from "@/components/exam-sitting/online-order";
import { OnlinePrintButton } from "@/components/exam-sitting/online-print-button";
import { OnlineReviewQuestion, questionAnchor } from "@/components/exam-sitting/online-review-question";
import "@/components/exam-sitting/online-review.css";
import { collectImagePaths, signExamImages } from "@/lib/exam-builder/images";
import { loadQuranSnippets } from "@/lib/exam-builder/quran";
import { questionRefs, snippetKey, type SnippetWord } from "@/lib/exam-builder/quran-lines";
import { clock, clockSeconds, device, duration, longDay } from "@/lib/exam-sitting/format";
import { summariseCandidate, type CandidateSummary } from "@/lib/exam-sitting/integrity";
import { isWriting } from "@/lib/exam-sitting/live";
import { markSections, mcqTotal, reviewSections } from "@/lib/exam-sitting/marking";
import { loadCandidateReview } from "@/lib/exam-sitting/queries";
import { replaySteps } from "@/lib/exam-sitting/replay";
import { candidateState, sittingState } from "@/lib/exam-sitting/state";
import { pageTimeline } from "@/lib/exam-sitting/timeline";
import { trapWord } from "@/lib/exam-sitting/trap";

export const metadata: Metadata = { title: "Online exam answers" };
export const dynamic = "force-dynamic";

/** One student's answers, beside the mark scheme and the record of how they were written. */
export default async function OnlineReview({ params }: { params: Promise<{ sittingId: string; candidateId: string }> }) {
  const { sittingId, candidateId } = await params;
  const loaded = await loadCandidateReview(sittingId, candidateId);
  if (!loaded) notFound();
  const { sitting, candidate, events } = loaded;

  const sections = reviewSections(sitting.snapshot);
  const questions = sections.flatMap((s) => s.questions);
  const items = questions.map((q) => q.item);
  const shown = [...items, ...sections.flatMap((s) => s.inPerson.map((q) => q.item))];
  const [imageUrls, words] = await Promise.all([
    signExamImages(shown.flatMap(collectImagePaths)),
    loadQuranSnippets(shown.flatMap(questionRefs)).catch((): Record<string, SnippetWord[]> => ({})),
  ]);
  const renderQuran = screenQuranFrom(words);

  const summary = summariseCandidate(events, candidate.answers, items.map((i) => i.id), { candidateId: candidate.id });
  const mcq = mcqTotal(sections, candidate.answers);
  const timeline = pageTimeline(events);
  const writing = isWriting(sittingState(sitting, new Date()), candidateState(candidate));
  // Numbers restart in each section, so with several a number alone is not enough.
  const several = sections.filter((s) => s.questions.length > 0).length > 1;
  const labels = new Map(sections.flatMap((s) =>
    s.questions.map((q) => [q.item.id, several ? `${s.title}, question ${q.number}` : `Question ${q.number}`] as const)));
  const { started_at: started, submitted_at: submitted } = candidate;

  // Before they start there are no answers, but the part done in person can be marked.
  const inPerson = sections.filter((s) => s.offline);
  const paper = (started ? sections : inPerson).map((s) => (
    <section key={s.id} aria-label={s.title} className="grid gap-3">
      <h2 className="text-lg font-semibold">{s.title}</h2>
      {s.offline && (
        <p className="text-sm text-muted-foreground">
          Done with you in person. The student cannot see these marks until the exam is closed and you release the scores.
        </p>
      )}
      {s.questions.map((q) => (
        <OnlineReviewQuestion key={q.item.id} q={q} label={labels.get(q.item.id)!}
          answer={candidate.answers[q.item.id]}
          hiddenWord={q.item.kind === "short" ? trapWord(candidate.id, q.item.id) : null} summary={summary.items[q.item.id]}
          steps={q.item.kind === "short" ? replaySteps(q.item.id, events) : []}
          imageUrls={imageUrls} renderQuran={renderQuran}
          markInput={q.item.kind === "mcq" ? null : <MarkInput id={q.item.id} max={q.item.marks} label={labels.get(q.item.id)!} />} />
      ))}
      {s.inPerson.map((q) => (
        <OnlineInPersonQuestion key={q.item.id} q={q} label={`${s.title}, question ${q.number}`} imageUrls={imageUrls} renderQuran={renderQuran} />
      ))}
      {s.table && <OnlineInPersonTable sectionId={s.id} title={s.title} table={s.table} />}
    </section>
  ));

  return (
    <div className="online-review">
      <MarksProvider key={candidate.id} candidateId={candidate.id} initial={candidate.marks}
        sections={markSections(sitting.snapshot, candidate.answers)}>
        <header className="masthead">
          <Crumbs items={[
            { label: "Exam Builder", href: "/teacher/exam-builder" },
            { label: "Online exams", href: "/teacher/exam-builder/online" },
            { label: sitting.title, href: `/teacher/exam-builder/online/${sitting.id}` },
            { label: candidate.name },
          ]} />
          <h1 dir="auto">{candidate.name}</h1>
          <p>{sitting.title}</p>
        </header>

        {!started ? (
          <div className="grid gap-8">
            <p className="border border-line bg-card p-5">
              {candidate.name} has not started this exam yet.
              {inPerson.length > 0 && " You can already enter marks for the part you do in person."}
            </p>
            {paper}
          </div>
        ) : (
          <div className="grid gap-8">
            <section aria-label="Summary" className="grid gap-4 border border-line bg-card p-5">
              <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
                <Fact label="Started">{longDay(started)}, {clock(started)}</Fact>
                <Fact label="Handed in">{submitted ? `${longDay(submitted)}, ${clock(submitted)}` : "Not handed in"}</Fact>
                {submitted && <Fact label="Time taken">{duration(Date.parse(submitted) - Date.parse(started))}</Fact>}
                <Fact label="Device">{device(candidate.user_agent)}</Fact>
                <Fact label="Away from the page">{awayLine(summary)}</Fact>
                <Fact label="Exam window">{windowLine(summary.window)}</Fact>
                <Fact label="Second screen">{screensLine(summary.window)}</Fact>
                {(mcq.total > 0 || mcq.notMarked > 0) && (
                  <Fact label="Multiple choice">
                    {mcq.total > 0 && `MCQs: ${mcq.right} of ${mcq.total} correct. `}
                    {mcq.notMarked > 0 && `${mcq.notMarked} left out: the paper has no correct option for ${mcq.notMarked === 1 ? "it" : "them"}.`}
                  </Fact>
                )}
              </dl>
              <OnlinePrintButton />
            </section>

            <MarkTotals writing={writing} released={sitting.released_at !== null} />

            <section aria-labelledby="flags" className="grid gap-3">
              <h2 id="flags" className="text-lg font-semibold">Things to look at</h2>
              {writing && <p className="text-sm">This student is still writing. The record may be a few seconds behind.</p>}
              {summary.flags.length === 0 ? <p>Nothing stood out in the record.</p> : (
                <>
                  <p className="text-sm text-muted-foreground">
                    These are things to look at, not proof. Read the answer and the record together.
                  </p>
                  <ul className="grid gap-px border border-line bg-line">
                    {summary.flags.map((f, i) => (
                      <li key={i} className="flex flex-wrap gap-x-3 gap-y-0.5 bg-card px-4 py-2.5 text-sm">
                        <a href={f.item ? `#${questionAnchor(f.item)}` : "#page-record"} className="font-medium text-brand underline-offset-4 hover:underline">
                          {f.item ? labels.get(f.item) : "The page"}
                        </a>
                        <span className="flex-1 basis-60">{f.detail}</span>
                        {f.t !== null && <span className="text-muted-foreground tabular-nums">{clockSeconds(f.t)}</span>}
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </section>

            <OnlineOrder items={summary.items} labels={labels} />

            {paper}

            <section aria-labelledby="page-record" className="grid gap-3">
              <h2 id="page-record" className="scroll-mt-[calc(var(--chrome-top,0px)+1rem)] text-lg font-semibold">What happened on the page</h2>
              <p className="text-sm text-muted-foreground">
                Times in the record come from the clock on the student&apos;s own device.
              </p>
              {timeline.length === 0 ? <p>Nothing was recorded.</p> : (
                <ol className="grid gap-px border border-line bg-line">
                  {timeline.map((m, i) => (
                    <li key={i} className="flex gap-4 bg-card px-4 py-2 text-sm">
                      <span className="w-24 shrink-0 text-muted-foreground tabular-nums">{clockSeconds(m.t)}</span>
                      <span>{m.text}</span>
                    </li>
                  ))}
                </ol>
              )}
            </section>
          </div>
        )}
      </MarksProvider>
    </div>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="font-medium">{children}</dd>
    </div>
  );
}

function awayLine({ awayCount, awayMs, longestAwayMs }: CandidateSummary): string {
  if (awayCount === 0) return "Never left the page";
  if (awayCount === 1) return `Left the page once, for ${duration(awayMs)}`;
  return `Left the page ${awayCount} times, ${duration(awayMs)} in total, longest ${duration(longestAwayMs)}`;
}

/** The words loaded with the page, or the question's picture without them. */
function screenQuranFrom(words: Record<string, SnippetWord[]>): RenderQuran {
  return function ReviewQuran(ref, fallback, where) {
    const got = words[snippetKey(ref)];
    if (!got?.length) return fallback;
    return <QuranSnippet words={got} variant="screen" size={where === "option" ? "option" : "passage"} basmala={ref.basmala} circle={ref.circle} />;
  };
}
