import { notFound } from "next/navigation";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { supabaseServer, currentProfile } from "@/lib/supabase/server";
import {
  getFullProgress,
  getIndividualLeaderboard,
  getTermsAndWeeks,
  currentTermId,
} from "@/lib/dashboard/queries";
import { getCachedSurahs } from "@/lib/reference/cached";
import { teacherClass } from "@/lib/teacher/scope";
import { currentSurah, expectedSurah } from "@/lib/teacher/class-progress";
import { expectedPassed, memorisationList, type Surah } from "@/lib/hifz/pace";
import { TermBars } from "@/components/app/term-bars";
import { PaceMarker } from "@/components/app/pace-marker";
import { ExamInput } from "@/components/app/exam-input";
import { ExamMaxInput } from "@/components/app/exam-max-input";
import { StrikeDots, REASON_LABELS } from "@/components/app/strike-dots";
import { StrikeManager, type StudentStrike } from "@/components/app/strike-manager";
import { MixedText } from "@/components/app/mixed-text";
import { homeworkLabel } from "@/components/app/homework-row";
import { cn } from "@/lib/utils";

export const dynamic = "force-dynamic";

const pct = (n: number | null | undefined) =>
  n === null || n === undefined ? "–" : `${n.toFixed(1)}%`;

/** `passed_at` is a timestamptz, so it renders in the reader's own zone. */
function on(iso: string | null): string {
  if (!iso) return "";
  const ms = Date.parse(iso);
  return Number.isNaN(ms)
    ? ""
    : new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" }).format(new Date(ms));
}

/**
 * One student, whole.
 *
 * The roster carries five facts per student; everything else the year has
 * recorded about them is here — the three terms broken into their parts,
 * every marked homework as a series, the hifdh run with its comments, and
 * the strike record. Exam entry lives here too rather than on the roster:
 * typing a mark into a row of twenty is how marks land against the wrong
 * name, and here the student's name is at the top of the page.
 */
export default async function StudentRecord({
  params,
}: {
  params: Promise<{ studentId: string }>;
}) {
  const { studentId } = await params;
  const db = await supabaseServer();

  // Every read is keyed on the student id or on nothing at all, the class
  // guard included — it decides whether to render, not what to fetch.
  const [
    { terms, weeksFor },
    mine,
    { data: student },
    full,
    lb,
    { data: hwPct },
    { data: homeworks },
    { data: strikeRows },
    surahs,
    { data: records },
    { data: submissions },
  ] = await Promise.all([
    getTermsAndWeeks(),
    teacherClass(),
    db.from("profiles").select("full_name, class_id, is_active, section").eq("id", studentId).maybeSingle(),
    getFullProgress(studentId),
    getIndividualLeaderboard(),
    db.from("v_hw_pct").select("number, pct, term_id").eq("student_id", studentId),
    db.from("homeworks").select("id, number, title, series").order("number"),
    db.from("strikes").select("id, term_id, reason, note, issued_at").eq("student_id", studentId).order("issued_at"),
    getCachedSurahs(),
    db.from("hifz_records").select("surah_number, teacher_comment, passed_at").eq("student_id", studentId).order("passed_at"),
    // Which submission each mark came from, so a bar can open this student's
    // own script rather than the list of everyone who sat the homework.
    // Drafts are excluded: a mark implies work handed in, and a draft is the
    // student's own business until it is.
    db
      .from("submissions")
      .select("id, homework_id")
      .eq("student_id", studentId)
      .in("status", ["submitted", "auto_marked", "approved"]),
  ]);

  if (!student) notFound();
  // A teacher with a class of their own sees only their own students. This is
  // the same usability scoping the roster applies, not a security boundary —
  // RLS remains the thing that actually decides.
  // An admin oversees every class, their own among them.
  if (mine && !(await currentProfile())?.is_admin && student.class_id !== mine.id) notFound();

  const termId = currentTermId(terms);
  const rank = lb.find((r) => r.name === student.full_name);

  const title = new Map(
    (homeworks ?? []).map((h) => [h.number, `${homeworkLabel(h.number, h.series)} · ${h.title}`]),
  );
  const marks = (hwPct ?? [])
    .filter((r) => r.number !== null && r.pct !== null)
    .map((r) => ({ number: r.number!, pct: Number(r.pct), termId: r.term_id }))
    .sort((a, b) => a.number - b.number);

  // homework number → this student's submission for it. Two hops because the
  // chart is keyed on the human-facing number while a submission points at the
  // homework's id.
  const subIdByHwId = new Map((submissions ?? []).map((s) => [s.homework_id, s.id]));
  const hwIdByNumber = new Map((homeworks ?? []).map((h) => [h.number, h.id]));
  const submissionFor = (number: number): string | null => {
    const hwId = hwIdByNumber.get(number);
    return (hwId && subIdByHwId.get(hwId)) || null;
  };

  const surahName = new Map(surahs.map((s) => [s.number, s]));
  const comments = (records ?? []).filter((r) => r.teacher_comment?.trim());

  // The current term's strikes are the ones that count towards removal;
  // earlier terms are history and are shown as such.
  const thisTerm: StudentStrike[] = (strikeRows ?? [])
    .filter((s) => s.term_id === termId)
    .map((s) => ({ id: s.id, reason: s.reason, note: s.note, issued_at: s.issued_at! }));
  const earlier = (strikeRows ?? []).filter((s) => s.term_id !== termId);

  // the student's section's calendar, as her own Hifdh page reads it
  const expected = expectedPassed(new Date(), weeksFor(student.section), full.hifz?.target ?? 43);

  // Where they ARE and where the calendar puts them, as surahs rather than
  // counts. `currentSurah` is the first in their own run not yet signed off —
  // not the deepest record, because sign-offs land out of order and the
  // furthest surah passed would name one nobody is reciting on Thursday.
  const run = full.hifz
    ? memorisationList(full.hifz.startSurah, full.hifz.target, surahs as Surah[])
    : [];
  const onSurah = currentSurah(run, new Set((records ?? []).map((r) => r.surah_number)));
  const dueSurah = expectedSurah(run, expected);

  return (
    <>
      <header className="masthead">
        <Link href="/teacher/roster" className="backstep">
          <ArrowLeft className="size-[13px]" aria-hidden />
          Back to my students
        </Link>
        <h1><b>{student.full_name}</b></h1>
        <p>
          {mine?.name ?? "All classes"}
          {rank ? ` · ${rank.rank} of ${lb.length} overall` : ""}
          {!student.is_active && " · no longer enrolled"}
        </p>
      </header>

      {/* — the headline figures — */}
      <div className="field">
        <div className="box c3">
          <span className="label">Overall · year to date</span>
          <div className="stat">
            <span className="v sm">{full.eoyPct === null ? "–" : full.eoyPct.toFixed(1)}</span>
            {full.eoyPct !== null && <span className="u">%</span>}
          </div>
          <p className="note">80% exam, 20% homework</p>
        </div>

        <div className="box c3">
          <span className="label">Rank in the year</span>
          <div className="stat">
            <span className="v sm">{rank?.rank ?? "–"}</span>
            {rank && <span className="u">of {lb.length}</span>}
          </div>
          <p className="note">{rank?.classRank ? `${rank.classRank} in class` : "not ranked yet"}</p>
        </div>

        <div className="box c3">
          <span className="label">Hifdh signed off</span>
          <div className="stat">
            <span className="v sm">{full.hifz?.passed ?? 0}</span>
            <span className="u">of {full.hifz?.target ?? 43}</span>
          </div>
          {/* The count says how far along; the name says which surah to ask
              for. Null once the target is done — nothing left to be on. */}
          <p className="note">
            {onSurah ? <>on {onSurah.name_en} · </> : full.hifz ? <>target complete · </> : null}
            {expected} expected by now
          </p>
        </div>

        <div className="box c3">
          <span className="label">Strikes · Term {termId}</span>
          <div className="stat">
            <span className={cn("v sm", thisTerm.length >= 2 && "text-danger")}>
              {thisTerm.length}
            </span>
            <span className="u">of 3</span>
          </div>
          <p className="note">{earlier.length ? `${earlier.length} in earlier terms` : "none earlier"}</p>
        </div>
      </div>

      <div className="divider"><span className="r" /><span className="m" /><span className="r" /></div>

      {/* — the year, term by term — */}
      <div className="field">
        <div className="box c5">
          <span className="label">The year</span>
          <TermBars terms={full.terms} currentTermId={termId} />
        </div>

        <div className="box c7" style={{ padding: 0 }}>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[420px] text-sm max-md:min-w-0">
              <thead>
                <tr className="border-b border-line text-left text-[10px] uppercase tracking-wider text-muted-foreground">
                  <th className="px-4 py-2.5 font-medium max-md:px-3">Term</th>
                  <th className="px-2 py-2.5 text-right font-medium">Homework</th>
                  <th className="px-2 py-2.5 text-right font-medium">Exam</th>
                  <th className="px-4 py-2.5 text-right font-medium max-md:px-3">Term %</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {full.terms.map((t) => (
                  <tr key={t.termId} className={cn(t.termId === termId && "bg-foreground/4")}>
                    <td className="px-4 py-2.5 font-medium max-md:px-3">
                      Term {t.termId}
                      {t.termId === termId && <span className="label ml-2 max-md:ml-0 max-md:block">current</span>}
                    </td>
                    <td className="px-2 py-2.5 text-right tabular-nums">{pct(t.hwAvg)}</td>
                    <td className="px-2 py-2.5">
                      {/* The mark, then what it is out of. Keyed on the total so
                          the mark's own box picks up a changed limit. */}
                      <span className="flex flex-wrap items-center justify-end gap-1.5">
                        <ExamInput
                          key={t.examMax}
                          studentId={studentId}
                          termId={t.termId}
                          max={t.examMax}
                          initial={t.examScore}
                        />
                        <ExamMaxInput termId={t.termId} initial={t.examMax} compact />
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-right font-medium tabular-nums max-md:px-3">
                      {pct(t.termPct)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="px-4 pb-4 text-xs text-muted-foreground">
            Exam marks save when you click away from the box. The second box is what the exam
            is out of: changing it changes that term&apos;s total for every student, not only this one. Unsubmitted homework is excluded
            from the average, not counted as zero.
          </p>
        </div>
      </div>

      {/* — every marked homework, in order — */}
      <div className="field" style={{ marginTop: 1 }}>
        <div className="box c12">
          <span className="label">Homework · every mark this year</span>
          {marks.length ? (
            <>
              {/* Was role="img" with a summary label. That hides every
                  descendant from assistive tech, which was harmless while the
                  bars were inert spans and would have made them unreachable
                  now they are links. A labelled group keeps the summary and
                  the individual bars both readable. */}
              <div
                className="flex h-32 items-end gap-[3px]"
                role="group"
                aria-label={`${marks.length} marked homeworks, averaging ${(marks.reduce((a, m) => a + m.pct, 0) / marks.length).toFixed(1)} per cent`}
              >
                {/* Each bar opens THIS student's script for that homework, not
                    the homework's list of every student. The reader is already
                    looking at one person; sending them to a picker to choose
                    the person they are looking at is a step for nothing.
                    `?from=student` tells the marking screen to send them back
                    here rather than to the homework they never visited. */}
                {marks.map((m) => {
                  const subId = submissionFor(m.number);
                  return (
                  <Link
                    key={m.number}
                    href={
                      subId
                        ? `/teacher/homework/submission/${subId}?from=student`
                        : `/teacher/homework/${m.number}`
                    }
                    aria-label={`${title.get(m.number) ?? `Homework ${m.number}`}: ${m.pct.toFixed(1)}%`}
                    className={cn(
                      "min-w-0 flex-1 rounded-t-sm transition-colors hover:opacity-80",
                      "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      m.pct >= 80 ? "bg-ok/70" : m.pct >= 50 ? "bg-warn/70" : "bg-danger/70",
                    )}
                    style={{ height: `${Math.max(m.pct, 2)}%` }}
                    data-tip={title.get(m.number) ?? `Homework ${m.number}`}
                    data-tip-value={`${m.pct.toFixed(1)}%`}
                  />
                  );
                })}
              </div>
              <p className="note">
                {marks.length} marked · average {(marks.reduce((a, m) => a + m.pct, 0) / marks.length).toFixed(1)}%
                {" · "}best {Math.max(...marks.map((m) => m.pct)).toFixed(1)}%
                {" · "}lowest {Math.min(...marks.map((m) => m.pct)).toFixed(1)}%
              </p>
            </>
          ) : (
            <p className="empty">Nothing marked yet.</p>
          )}
        </div>
      </div>

      {/* — hifdh, and what was said about it — */}
      <div className="field" style={{ marginTop: 1 }}>
        <div className="box c6">
          <span className="label">Hifdh</span>
          <PaceMarker
            passed={full.hifz?.passed ?? 0}
            expected={expected}
            target={full.hifz?.target ?? 43}
          />
          {/* The track above counts; these name the two positions, so the gap
              between them reads as a gap rather than as arithmetic. */}
          {onSurah && (
            <p className="text-sm">
              On{" "}
              <span className="font-medium">{onSurah.name_en}</span>
              <span dir="rtl" lang="ar" className="ar-quran ml-2 text-ok">{onSurah.name_ar}</span>
              {dueSurah && dueSurah.number !== onSurah.number && (
                <span className="text-muted-foreground"> · due to be on {dueSurah.name_en}</span>
              )}
            </p>
          )}
          <Link href={`/teacher/hifdh/${studentId}`} className="backstep" style={{ marginTop: 4 }}>
            Open the register to sign a surah off
          </Link>
        </div>

        <div className="box c6">
          <span className="label">Comments left on the register</span>
          {comments.length ? (
            <ul className="divide-y divide-line">
              {comments.map((c) => {
                const s = surahName.get(c.surah_number);
                return (
                  <li key={c.surah_number} className="py-3 first:pt-0 last:pb-0">
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="flex min-w-0 items-baseline gap-2 text-sm font-medium">
                        <span className="truncate">{s?.name_en ?? `Surah ${c.surah_number}`}</span>
                        {s && (
                          <span dir="rtl" lang="ar" className="ar-quran shrink-0 text-ok">
                            {s.name_ar}
                          </span>
                        )}
                      </span>
                      <span className="shrink-0 text-xs text-muted-foreground">
                        {on(c.passed_at)}
                      </span>
                    </div>
                    {/* A teacher's own words, so they are set as prose — the
                        mono meta style the rest of the rows use is for
                        figures, and turns a sentence into shouting. */}
                    <p className="mt-1 text-sm leading-relaxed text-ink-2">
                      <MixedText text={c.teacher_comment!} />
                    </p>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="empty">No comments yet.</p>
          )}
        </div>
      </div>

      {/* — the strike record — */}
      <div className="field" style={{ marginTop: 1 }}>
        <StrikeDots strikes={thisTerm} />

        <div className="box c8">
          <span className="label">Strike record</span>
          <div>
            <StrikeManager
              studentId={studentId}
              studentName={student.full_name}
              termId={termId}
              strikes={thisTerm}
            />
          </div>
          {earlier.length > 0 && (
            <>
              <p className="label">Earlier terms · history only</p>
              <ul className="divide-y divide-line">
                {earlier.map((s) => (
                  <li key={s.id} className="py-3 first:pt-0 last:pb-0">
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="text-sm font-medium">
                        {REASON_LABELS[s.reason] ?? s.reason}
                      </span>
                      <span className="shrink-0 text-xs text-muted-foreground">
                        Term {s.term_id} · {on(s.issued_at)}
                      </span>
                    </div>
                    {s.note && (
                      <p className="mt-1 text-sm leading-relaxed text-ink-2">{s.note}</p>
                    )}
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      </div>
    </>
  );
}
