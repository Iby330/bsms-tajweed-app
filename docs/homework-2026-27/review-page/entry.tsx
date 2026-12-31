/**
 * The student homework page (web/src/app/(student)/homework/[n]/page.tsx) for
 * a paper nobody has started, with the server's reads replaced by review:data.
 * The markup from <header> down is that page's own: if it changes, change this.
 */
import { useEffect, useState, type CSSProperties } from "react";
import { createRoot } from "react-dom/client";
import { rows, paper } from "review:data";
import { parseStudentHomework } from "@/lib/homework/logic";
import { HomeworkForm } from "@/components/app/homework-form";
import { ClassBackdrop } from "@/components/app/class-backdrop";
import { MixedText } from "@/components/app/mixed-text";
import { Crumbs } from "@/components/app/crumbs";
import { homeworkLabel } from "@/components/app/homework-row";
import { seriesShort } from "@/lib/lessons/series";
import { moduleTitle } from "@/lib/curriculum/tree";
import { homeworkNav } from "@/lib/homework/back-link";
import Link from "next/link";

// The payload of get_homework_for_student (0048, 0081, 0094, 0138): no rubric,
// no scoring, and options rebuilt without their key.
const parsed = parseStudentHomework({
  homework: {
    id: "hw", number: paper.number, title: paper.title, series: paper.series,
    total_marks: paper.total_marks, due_at: null, is_graded: paper.is_graded,
  },
  questions: rows.map((r) => ({
    id: `q${r.position}`, position: r.position, qtype: r.qtype, prompt: r.prompt,
    points: r.points, is_bonus: r.is_bonus ?? false, is_task: r.is_task,
    options: r.options?.map((o) => ({ position: o.position, label: o.label, value: o.value })) ?? null,
    media: r.media,
  })),
})!;

function Page() {
  const [handedIn, setHandedIn] = useState(false);
  useEffect(() => {
    const on = () => setHandedIn(true);
    window.addEventListener("review:refresh", on);
    return () => window.removeEventListener("review:refresh", on);
  }, []);

  const label = homeworkLabel(parsed.homework.number, paper.series);
  const courseLabel = seriesShort(paper.series);
  const nav = homeworkNav(null, {
    lessonId: paper.has_video ? "lesson" : null, termId: paper.term, series: paper.series, courseLabel,
  });

  return (
    <>
      <div className="review-banner" role="note">
        <p>{paper.banner}</p>
      </div>
      {/* AppShell without its rail and bars, which report a height of 0. */}
      <div
        className="appshell"
        style={{ gridTemplateColumns: "minmax(0, 1fr)", "--rail-w": "0px", "--chrome-top": "0px", "--chrome-bottom": "0px" } as CSSProperties}
      >
        <div className="shellmain">
          {paper.backdrop_class && <ClassBackdrop className={paper.backdrop_class} />}
          <main id="content" className="shellview">
            <header className="masthead">
              <div className="flex flex-col items-start gap-1">
                <Crumbs
                  items={[
                    { label: "Courses", href: "/courses" },
                    { label: `Term ${paper.term}`, href: "/courses/term" },
                    { label: courseLabel, href: "/courses/term/course" },
                    { label },
                  ]}
                />
                {nav.video && (
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1" style={{ marginTop: 6 }}>
                    <Link href={nav.video.href} className="label backlink">
                      <span aria-hidden>▸</span> {nav.video.label}
                    </Link>
                  </div>
                )}
              </div>
              <h1 style={{ marginTop: 16 }}>
                <MixedText text={moduleTitle(parsed.homework.title) || label} />
              </h1>
              <div className="meta">
                <span className="label">
                  {label}
                  {` · Term ${paper.term}`} ·{" "}
                  {parsed.questions.length}{" "}
                  {parsed.questions.length === 1 ? "question" : "questions"}
                  {handedIn && " · handed in"}
                </span>
              </div>
            </header>

            <HomeworkForm
              submissionId="review-copy"
              questions={parsed.questions}
              existing={[]}
              voiceNotes={[]}
              attempt={1}
              status={handedIn ? "submitted" : "draft"}
              readOnly={handedIn}
            />
            {handedIn && (
              <p className="mt-3 text-sm text-muted-foreground">This is a review copy, nothing is sent.</p>
            )}
          </main>
        </div>
      </div>
    </>
  );
}

createRoot(document.getElementById("root")!).render(<Page />);
