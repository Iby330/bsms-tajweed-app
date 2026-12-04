import { supabaseServer } from "@/lib/supabase/server";
import { getCachedTerms, getCachedWeeks, getCachedSectionWeeks, getCachedSurahs } from "@/lib/reference/cached";
import { weeksForSection } from "@/lib/curriculum/section-weeks";
import { expectedPassed, memorisationList, paceStatus, type Surah } from "@/lib/hifz/pace";
import { currentSurah, expectedSurah, type ClassRow } from "@/lib/teacher/class-progress";
import { passRecords } from "@/lib/hifz/roster";

/** Shared server-side reads. Every grade number comes from a view — the
 *  verified formulas live in SQL and are never recomputed in JS. */

export async function getTermsAndWeeks() {
  const [terms, weeks, sectionWeeks] = await Promise.all([
    getCachedTerms(), getCachedWeeks(), getCachedSectionWeeks(),
  ]);
  return {
    terms,
    /** The SHARED weeks. A student's or class's calendar is `weeksFor`. */
    weeks,
    /**
     * The weeks as `section` reads them (0052): a sister's week opens on her
     * Wednesday. A function rather than a parameter so the section can come
     * from a read fired alongside this one.
     */
    weeksFor: (section: string | null | undefined) => weeksForSection(weeks, sectionWeeks, section),
  };
}

/** The week currently in progress: latest unlocked week. */
export function currentWeek<T extends { unlock_at: string }>(weeks: T[], now = new Date()): T | null {
  const unlocked = weeks.filter((w) => Date.parse(w.unlock_at) <= now.getTime());
  return unlocked.length ? unlocked[unlocked.length - 1] : null;
}

/**
 * When `week` stops being the current week: the moment the next one opens.
 * Weeks are not always seven days apart — 2026/27's week 1 opened on a
 * Saturday and week 2 the Thursday after — so a fixed seven days from the
 * opening runs into the next week. The last week on the calendar gets seven.
 */
export function weekEndsAt<T extends { unlock_at: string }>(weeks: T[], week: T): number {
  const start = Date.parse(week.unlock_at);
  const later = weeks.map((w) => Date.parse(w.unlock_at)).filter((t) => t > start);
  return later.length ? Math.min(...later) : start + 7 * 24 * 60 * 60 * 1000;
}

export function currentTermId(
  terms: { id: number; starts_on: string; ends_on: string }[],
  now = new Date(),
): number {
  const t = terms.find(
    (x) => Date.parse(x.starts_on) <= now.getTime() && now.getTime() <= Date.parse(x.ends_on),
  );
  if (t) return t.id;
  // between terms → the most recent one that has started
  const started = terms.filter((x) => Date.parse(x.starts_on) <= now.getTime());
  return started.length ? started[started.length - 1].id : 1;
}

/**
 * What Home needs: the figures a student can act on *today*.
 *
 * Deliberately does NOT read v_term_pct or v_eoy. Both inner-join
 * `exam_scores`, so mid-term they return no row at all and rendered as two
 * permanently blank tiles for most of the year. Those end-of-term figures
 * live on the Progress tab, in a table that has room to explain why they are
 * empty. Home answers "what do I need to do now"; Progress answers "how has
 * the year gone".
 *
 * Deliberately takes NO term. Every arm here is keyed on the student alone,
 * so the call can be fired the moment the profile is known instead of waiting
 * on the calendar to say which term today falls in. Both term-scoped figures
 * come back keyed by term and the caller picks the one it wants — a filter in
 * JS over three rows, in exchange for one fewer sequential round trip.
 */
export async function getStudentProgress(studentId: string) {
  const db = await supabaseServer();
  const [avgs, hifz, records, strikes] = await Promise.all([
    db.from("v_termly_avg").select("term_id, hw_avg").eq("student_id", studentId),
    db.from("v_hifz_progress").select("passed, target_count, start_surah, pct").eq("student_id", studentId).maybeSingle(),
    // The records themselves, not just the view's count of them. The count is
    // LIFETIME — hifz_records has no year column — so it cannot say how far
    // through THIS year's list a returning student is, and a card about this
    // year's target has to ask that question. See `passedOfList`.
    db.from("hifz_records").select("surah_number").eq("student_id", studentId),
    db.from("strikes").select("term_id, reason, note, issued_at").eq("student_id", studentId).order("issued_at"),
  ]);

  // The view exposes both columns as nullable; a row that lost its term can
  // not be attributed to one. A zero average is treated as "no marks", which
  // is what the single-row read this replaced did.
  const hwAvgByTerm: Record<number, number> = {};
  for (const r of avgs.data ?? []) {
    if (r.term_id === null || !r.hw_avg) continue;
    hwAvgByTerm[r.term_id] = Number(r.hw_avg);
  }

  return {
    hwAvgByTerm,
    hifz: hifz.data
      ? {
          /** LIFETIME surahs passed, which may exceed `target`. */
          passed: Number(hifz.data.passed),
          target: Number(hifz.data.target_count),
          startSurah: Number(hifz.data.start_surah),
          /** Every surah ever passed. Scope it with `passedOfList`. */
          passedSurahs: (records.data ?? []).map((r) => Number(r.surah_number)),
        }
      : null,
    /** Every term's strikes, each carrying its `term_id`. Callers filter. */
    strikes: strikes.data ?? [],
  };
}

/** Per-term marks for the Progress tab. `getStudentProgress` answers "how am I
 *  doing right now"; this answers "how has the whole year gone". */
export type TermProgress = {
  termId: number;
  /** What this student's exam is out of: their own total where they have
   *  one (exam_scores.out_of), else `termExamMax`. */
  examMax: number;
  /** The usual total for this student: their class's for the term
   *  (class_exam_totals), else the programme's (terms.exam_max). */
  termExamMax: number;
  /** This student's own total, or null when they follow the term's. */
  examOutOf: number | null;
  hwAvg: number | null;
  termPct: number | null;
  examScore: number | null;
};

export async function getFullProgress(studentId: string) {
  const db = await supabaseServer();
  const [terms, avgs, pcts, exams, eoy, hifz, strikes, classMax] = await Promise.all([
    // The calendar is the same for everybody and already in the shared cache —
    // reading `terms` again here would be a round trip for rows we hold.
    getCachedTerms(),
    db.from("v_termly_avg").select("term_id, hw_avg").eq("student_id", studentId),
    db.from("v_term_pct").select("term_id, term_pct").eq("student_id", studentId),
    db.from("exam_scores").select("term_id, score, out_of").eq("student_id", studentId),
    db.from("v_eoy").select("eoy_pct").eq("student_id", studentId).maybeSingle(),
    db.from("v_hifz_progress").select("passed, target_count, start_surah, pct")
      .eq("student_id", studentId).maybeSingle(),
    db.from("strikes").select("term_id, reason, note, issued_at")
      .eq("student_id", studentId).order("issued_at"),
    db.from("v_student_class_exam_max").select("term_id, out_of").eq("student_id", studentId),
  ]);

  const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));
  // views expose term_id as nullable — drop any row that lost its term
  const byTerm = <T extends { term_id: number | null }>(rows: T[] | null) =>
    new Map<number, T>(
      (rows ?? [])
        .filter((r) => r.term_id !== null)
        .map((r) => [r.term_id as number, r] as const),
    );

  const avgMap = byTerm(avgs.data);
  const pctMap = byTerm(pcts.data);
  const examMap = byTerm(exams.data);
  const classMaxMap = byTerm(classMax.data);

  return {
    terms: terms.map(
      (t): TermProgress => ({
        termId: t.id,
        examMax: num(examMap.get(t.id)?.out_of) ?? num(classMaxMap.get(t.id)?.out_of) ?? t.exam_max,
        termExamMax: num(classMaxMap.get(t.id)?.out_of) ?? t.exam_max,
        examOutOf: num(examMap.get(t.id)?.out_of),
        hwAvg: num(avgMap.get(t.id)?.hw_avg),
        termPct: num(pctMap.get(t.id)?.term_pct),
        examScore: num(examMap.get(t.id)?.score),
      }),
    ),
    eoyPct: num(eoy.data?.eoy_pct),
    hifz: hifz.data
      ? {
          passed: Number(hifz.data.passed),
          target: Number(hifz.data.target_count),
          startSurah: Number(hifz.data.start_surah),
        }
      : null,
    strikes: strikes.data ?? [],
  };
}

export async function getIndividualLeaderboard() {
  const db = await supabaseServer();
  const { data } = await db
    .from("v_lb_individual")
    .select("full_name, class_name, pct, rank, class_rank")
    .order("rank");
  return (data ?? []).map((r) => ({
    name: r.full_name as string,
    className: r.class_name as string,
    pct: Number(r.pct),
    rank: Number(r.rank),
    classRank: Number(r.class_rank),
  }));
}

export type LbRow = { name: string; pct: number; rank: number };

/**
 * The two toggleable leaderboards on Home.
 *
 * Both ranks come from SQL — the cohort scope reads `rank`, the class scope
 * reads `class_rank`. Narrowing a cohort list to one class in JS would leave
 * ranks 3, 7, 12 with no 1st place, and renumbering them here would move a
 * standing calculation out of the database. Filtering is all that happens.
 *
 * Takes the class NAME, not its id. The views rank by name, so an id would
 * only ever be turned back into one — and the callers already hold the name
 * (`currentProfile` embeds `classes(name)`, `teacherClass` returns it), so
 * looking it up here was a round trip spent on a string we were handed.
 */
export async function getHomeLeaderboards(className: string | null) {
  const db = await supabaseServer();
  const [hwInd, hifzInd, hifzClass, hwAll, hifzClassAll] = await Promise.all([
    db.from("v_lb_individual").select("full_name, class_name, pct, rank, class_rank").order("rank"),
    db.from("v_lb_hifz_individual").select("full_name, class_name, pct, rank, class_rank").order("rank"),
    db.from("v_lb_hifz_class").select("class_name, pct, rank").order("rank"),
    // Cross-section boards (migration 0021). Read defensively: this code ships
    // ahead of the migration, and a missing view must cost the caller a scope,
    // not a home page. `.error` is set rather than thrown, so an empty list is
    // the whole failure mode and the callers already omit an empty scope.
    db.from("v_lb_individual_all").select("full_name, class_name, pct, rank").order("rank"),
    db.from("v_lb_hifz_class_all").select("class_name, pct, rank").order("rank"),
  ]);

  const myClass = className;

  type IndRow = { full_name: unknown; class_name: unknown; pct: unknown; rank: unknown; class_rank: unknown };
  const cohort = (rows: IndRow[] | null): LbRow[] =>
    (rows ?? []).map((r) => ({
      name: String(r.full_name),
      pct: Number(r.pct),
      rank: Number(r.rank),
    }));
  const withinClass = (rows: IndRow[] | null): LbRow[] =>
    (rows ?? [])
      .filter((r) => myClass !== null && String(r.class_name) === myClass)
      .map((r) => ({
        name: String(r.full_name),
        pct: Number(r.pct),
        rank: Number(r.class_rank),
      }))
      .sort((a, b) => a.rank - b.rank);

  const classRows = (rows: { class_name: unknown; pct: unknown; rank: unknown }[] | null): LbRow[] =>
    (rows ?? []).map((r) => ({
      name: String(r.class_name),
      pct: Number(r.pct),
      rank: Number(r.rank),
    }));

  return {
    myClass,
    homework: {
      mine: withinClass(hwInd.data),
      cohort: cohort(hwInd.data),
      /** Both sections ranked together. Empty until 0021 is applied. */
      everyone: hwAll.error ? [] : cohort(hwAll.data as IndRow[] | null),
    },
    hifz: {
      mine: withinClass(hifzInd.data),
      classes: classRows(hifzClass.data),
      /** Every class in the programme, not just this section's. */
      allClasses: hifzClassAll.error ? [] : classRows(hifzClassAll.data),
    },
  };
}

/**
 * The dashboard's per-student view of one class.
 *
 * Composes what already exists rather than adding anything: hifz counts from
 * `v_hifz_progress`, the homework mean from `v_termly_avg`, pace from the
 * teaching calendar. No grade is recomputed here.
 *
 * `weeks`, `roster` and `now` are passed in, not fetched: the caller already
 * has the calendar and the roster, and taking `now` as an argument keeps the
 * output deterministic. The roster in particular used to be read here, which
 * put a whole round trip in front of everything else this function does —
 * every caller had already loaded exactly those rows to render the list.
 *
 * Only active students. That matches the "Active students" tile rendered
 * directly above the list, so the two can never disagree — which is now true
 * by construction, because both read the same array.
 *
 * `classId` no longer selects anything; it stays in the signature as the
 * declared scope of the returned list, so a call site cannot quietly hand in
 * one class's roster while meaning another's.
 */
export async function getClassProgress(
  classId: string,
  termId: number,
  weeks: { unlock_at: string }[],
  roster: { id: string; full_name: string }[],
  now = new Date(),
): Promise<ClassRow[]> {
  const db = await supabaseServer();

  const students = roster;
  const ids = students.map((s) => s.id);
  if (!ids.length) return [];

  const [hifz, records, avgs, surahs] = await Promise.all([
    // `pct` rides along rather than being derived from passed / target_count
    // here — the share of target is a graded figure, and those are computed in
    // SQL and only ever read back.
    db.from("v_hifz_progress")
      .select("student_id, passed, target_count, start_surah, pct").in("student_id", ids),
    // Paged: ~40 surahs a student puts a class past the 1000-row cap.
    passRecords(db, ids),
    db.from("v_termly_avg")
      .select("student_id, hw_avg").in("student_id", ids).eq("term_id", termId),
    getCachedSurahs(),
  ]);

  // Views expose every column as nullable — drop any row that lost its key.
  const hifzOf = new Map(
    (hifz.data ?? [])
      .filter((r) => r.student_id !== null)
      .map((r) => [r.student_id as string, r] as const),
  );
  const avgOf = new Map(
    (avgs.data ?? [])
      .filter((r) => r.student_id !== null)
      .map((r) => [r.student_id as string, r.hw_avg] as const),
  );

  const passedOf = new Map<string, Set<number>>();
  for (const r of records) {
    const set = passedOf.get(r.student_id) ?? new Set<number>();
    set.add(r.surah_number);
    passedOf.set(r.student_id, set);
  }

  const allSurahs = surahs as Surah[];
  const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));

  return students.map((s): ClassRow => {
    const h = hifzOf.get(s.id);
    const target = Number(h?.target_count ?? 0);
    const passed = Number(h?.passed ?? 0);
    const expected = expectedPassed(now, weeks, target);
    // The student's own run, built once: both the surah they are on and the
    // one they are due to be on are positions in this same list.
    const run = h ? memorisationList(Number(h.start_surah), target, allSurahs) : [];
    const on = currentSurah(run, passedOf.get(s.id) ?? new Set<number>());
    const due = expectedSurah(run, expected);

    return {
      studentId: s.id,
      name: s.full_name,
      surah: on ? { nameEn: on.name_en, nameAr: on.name_ar, index: on.order_index } : null,
      expectedIndex: due?.order_index ?? null,
      outOf: allSurahs.length,
      // No hifz profile → no target → nothing to judge them against.
      pace: h ? paceStatus(passed, expected) : null,
      hwAvg: num(avgOf.get(s.id)),
      hifzAvg: h ? num(h.pct) : null,
    };
  });
}
