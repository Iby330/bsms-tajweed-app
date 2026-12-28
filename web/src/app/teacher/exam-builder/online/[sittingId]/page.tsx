import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Crumbs } from "@/components/app/crumbs";
import { OnlineSitting } from "@/components/exam-sitting/online-sitting";
import { questionCount } from "@/lib/exam-builder/numbering";
import { loadLive, loadSitting } from "@/lib/exam-sitting/queries";

export const metadata: Metadata = { title: "Online exam" };
export const dynamic = "force-dynamic";

/** The control room for one online exam. */
export default async function OnlineExam({ params }: { params: Promise<{ sittingId: string }> }) {
  const { sittingId } = await params;
  const [live, sitting] = await Promise.all([loadLive(sittingId), loadSitting(sittingId)]);
  if (!live || !sitting) notFound();
  // Only the count goes to the browser, never the frozen paper.
  const questions = questionCount(sitting.snapshot.sections, sitting.snapshot.items);
  return (
    <>
      <header className="masthead">
        <Crumbs items={[
          { label: "Exam Builder", href: "/teacher/exam-builder" },
          { label: "Online exams", href: "/teacher/exam-builder/online" },
          { label: live.title },
        ]} />
        <h1>{live.title}</h1>
      </header>
      <OnlineSitting key={live.id} initial={live} questions={questions} />
    </>
  );
}
