import type { Metadata } from "next";
import Link from "next/link";
import { Globe } from "lucide-react";
import { Crumbs } from "@/components/app/crumbs";
import { SittingPill } from "@/components/exam-sitting/online-pills";
import { longDay } from "@/lib/exam-sitting/format";
import { listSittings } from "@/lib/exam-sitting/queries";

export const metadata: Metadata = { title: "Online exams" };
export const dynamic = "force-dynamic";

/** The teacher's own online exams, newest first. */
export default async function OnlineExams() {
  const sittings = await listSittings();
  return (
    <>
      <header className="masthead">
        <Crumbs items={[{ label: "Exam Builder", href: "/teacher/exam-builder" }, { label: "Online exams" }]} />
        <h1>Online exams <span>/ for students who cannot be in the room.</span></h1>
        <p>Each student gets a private link to the paper. You choose when it opens and when it closes.</p>
      </header>

      {sittings.length === 0 ? (
        <div className="grid justify-items-center gap-4 border border-dashed border-line bg-card px-6 py-14 text-center">
          <span className="flex size-12 items-center justify-center rounded-full bg-brand/15 text-brand">
            <Globe className="size-6" aria-hidden />
          </span>
          <div className="grid gap-1.5">
            <h2 className="text-lg font-semibold">No online exams yet</h2>
            <p className="max-w-[46ch] text-sm text-muted-foreground">Open a paper, then choose Print &amp; finish, Put online.</p>
          </div>
          <Link href="/teacher/exam-builder" className="text-sm font-medium text-brand underline-offset-4 hover:underline">Go to my papers</Link>
        </div>
      ) : (
        <ul className="grid gap-px border border-line bg-line">
          {sittings.map((s) => (
            <li key={s.id} className="relative grid gap-2 bg-card p-5 transition-colors hover:bg-[color-mix(in_oklab,var(--foreground)_3%,var(--card))]">
              <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1.5">
                <h2 className="min-w-0 text-lg leading-snug font-semibold">
                  <Link href={`/teacher/exam-builder/online/${s.id}`}
                    className="rounded-sm outline-none after:absolute after:inset-0 after:content-[''] hover:underline focus-visible:ring-2 focus-visible:ring-ring underline-offset-4">
                    {s.title}
                  </Link>
                </h2>
                <SittingPill state={s.state} opensAt={s.opens_at} />
              </div>
              <p className="text-sm text-muted-foreground">
                {s.candidates === 0
                  ? "No students added yet"
                  : `${s.candidates} ${s.candidates === 1 ? "student" : "students"}, ${s.started} started, ${s.handedIn} handed in`}
              </p>
              <p className="text-xs text-muted-foreground">Put online on {longDay(s.created_at)}</p>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
