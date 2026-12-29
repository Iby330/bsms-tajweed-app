import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { SitEnded } from "@/components/exam-sitting/sit-ended";
import { SitLocked } from "@/components/exam-sitting/sit-locked";
import { SitRunner } from "@/components/exam-sitting/sit-runner";
import { SitStart } from "@/components/exam-sitting/sit-start";
import { screenFor } from "@/components/exam-sitting/sit-text";
import { loadQuranSnippets } from "@/lib/exam-builder/quran";
import type { SnippetWord } from "@/lib/exam-builder/quran-lines";
import { studentScores } from "@/lib/exam-sitting/marking";
import { candidateByToken, lastSeqOf, markingOf, signSittingImages } from "@/lib/exam-sitting/public";
import { imagePaths, quranRefs, studentPaper } from "@/lib/exam-sitting/snapshot";
import { candidateState, sittingState } from "@/lib/exam-sitting/state";
import { BRAND_LOGO } from "@/lib/theme/brand";

/** The state is the server's clock at this moment, never a copy of an earlier page. */
export const dynamic = "force-dynamic";

/** The address is the student's whole identity: keep it out of search engines and Referer headers. */
export const metadata: Metadata = {
  title: "Exam",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

/**
 * One student's exam. Reading this page changes nothing: links are opened by
 * mail scanners as well as students, so starting is a POST.
 *
 * The rows hold the answers and the token, so each screen is handed the plain
 * fields it shows. Only the exam itself gets the paper, only through
 * `studentPaper()`, and only once the student has started. Marks are read only
 * for a closed exam, and only what `studentScores()` allows goes out: nothing
 * at all until the teacher has released them.
 */
export default async function SitPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const found = await candidateByToken(token);
  if (!found) notFound();
  const { sitting, candidate } = found;

  const at = new Date();
  const now = at.getTime();
  const state = sittingState(sitting, at);
  const who = candidateState(candidate);
  const { opens_at: opensAt } = sitting;
  // The printed title. `sitting.title` may be the teacher's private name for the paper.
  const title = sitting.snapshot.paper.title.trim() || "Exam paper";
  const { id: candidateId, name } = candidate;

  switch (screenFor(state, who)) {
    case "closed":
    case "handed-in": {
      // Someone who never started has no scores to see.
      const marking = state === "closed" && who !== "waiting"
        ? await markingOf(sitting.id, candidateId).catch(without<Partial<Awaited<ReturnType<typeof markingOf>>>>("scores"))
        : {};
      const scores = studentScores(sitting.snapshot, candidate.answers, marking.marks ?? {}, {
        closed: state === "closed", releasedAt: marking.releasedAt ?? null,
      });
      return (
        <Shell>
          <SitEnded token={token} candidateId={candidateId} title={title} name={name} sitting={state} candidate={who} opensAt={opensAt} scores={scores} />
        </Shell>
      );
    }
    case "locked":
      return (
        <Shell>
          <SitLocked token={token} title={title} name={name} opensAt={opensAt} now={now} candidate={who} />
        </Shell>
      );
    case "start": {
      const notes = studentPaper(sitting.snapshot).notes.map((n) => n.trim()).filter(Boolean);
      return (
        <Shell>
          <SitStart token={token} candidateId={candidateId} title={title} name={name} notes={notes} opensAt={opensAt} />
        </Shell>
      );
    }
    case "exam": {
      const paper = studentPaper(sitting.snapshot);
      const [lastSeq, words, imageUrls] = await Promise.all([
        lastSeqOf(candidateId),
        // Without these a question shows "Picture missing" or its plain text. Without the page there is no exam.
        loadQuranSnippets(quranRefs(paper)).catch(without<Record<string, SnippetWord[]>>("ayahs")),
        signSittingImages(imagePaths(paper)).catch(without<Record<string, string>>("pictures")),
      ]);
      return (
        <Shell>
          {/* Drawn again only when the recorder has stopped and asked what is
              next. If that is still the exam (closed and opened again in the
              same second), the key gives it a new recorder. */}
          <SitRunner
            key={now} token={token} candidateId={candidateId} name={name} paper={paper}
            answers={candidate.answers} lastSeq={lastSeq} words={words} imageUrls={imageUrls}
          />
        </Shell>
      );
    }
  }
}

/** Log it and carry on with none. */
function without<T extends object>(what: string) {
  return (e: unknown): T => {
    console.error("exam sitting page", what, e instanceof Error ? e.message : e);
    return {} as T;
  };
}

/** The mark and nothing else: no menu, and no link that leads out of the exam. */
function Shell({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-3xl px-4 pb-16 sm:px-6">
      <header className="flex items-center gap-3 py-4">
        <Image src={BRAND_LOGO} alt="" width={40} height={40} className="rounded-lg" priority />
        <p className="text-sm font-bold">BSMS Tajweed</p>
      </header>
      <main>{children}</main>
    </div>
  );
}
