import { describe, it, expect } from "vitest";
import {
  buildTree, overlayProgress, findCourse, findCurrentModule, moduleTitle, scheduledUnlockAt, currentModules,
  scheduledDueAt, classItemWeek, classItemTerm, defaultUnlockAt, withClassDeadlines,
  listHomework, bucketHomework, weekContent, homeHomework, weekInTerm,
  type TermRow, type WeekRow, type LessonRow, type HomeworkRow,
  type ClassSchedule, type Module, type Term,
} from "./tree";

/* ── moduleTitle — exercised against the REAL seed strings, because this is
 *    the one function that can silently mangle live content ─────────────── */

describe("moduleTitle", () => {
  /* Two separators are live at once: the SQL seed writes "Tajweed 3 — …",
   * the Forms import writes "Tajweed 3: …". Both must clean identically. */
  it("strips the series+number prefix, em dash or colon", () => {
    expect(moduleTitle("Umm al-Kitab 1 — Names, virtues and importance of Surah Al-Fatiha"))
      .toBe("Names, virtues and importance of Surah Al-Fatiha");
    expect(moduleTitle("Umm al-Kitab 4 — Verse 2")).toBe("Verse 2");
    expect(moduleTitle("Tajweed 10 — The Heaviness of Laam")).toBe("The Heaviness of Laam");
    // the shapes actually stored in the database today
    expect(moduleTitle("Tajweed 10: The Heaviness of Laam")).toBe("The Heaviness of Laam");
    expect(moduleTitle("Tajweed 11: The Heaviness of Ra")).toBe("The Heaviness of Ra");
    expect(moduleTitle("Tajweed 18: Madd Munfasil")).toBe("Madd Munfasil");
    expect(moduleTitle("Tajweed 19: Maddul A’arid + Recitation Speeds"))
      .toBe("Maddul A’arid + Recitation Speeds");
  });

  it("strips the doubled-up homework label too", () => {
    expect(moduleTitle("Tajweed 1 — Tajweed Homework: Introduction")).toBe("Introduction");
    expect(moduleTitle("Tajweed 3 — Tajweed Homework 3: Idhaar Halqy ")).toBe("Idhaar Halqy");
    expect(moduleTitle("Tajweed 4 — Tajweed Homework 4 : Idghaam of Noon Sakin/Tanween   "))
      .toBe("Idghaam of Noon Sakin/Tanween");
    expect(moduleTitle("Tajweed 21 — Tajweed Homework 21 :  Waqf wa Ibtidah Waqf wa Ibtidah "))
      .toBe("Waqf wa Ibtidah Waqf wa Ibtidah");
    expect(moduleTitle("Tajweed 19 — Tajweed Homework 19: Maddul A’arid + Recitation Speeds"))
      .toBe("Maddul A’arid + Recitation Speeds");
    // colon form, as stored
    expect(moduleTitle("Tajweed 1: Tajweed Homework: Introduction")).toBe("Introduction");
    expect(moduleTitle("Tajweed 16: Tajweed Homework 16 : Muduud Overview "))
      .toBe("Muduud Overview");
    expect(moduleTitle("Tajweed 12: Tajweed Homework 12 : Qalqala")).toBe("Qalqala");
    expect(moduleTitle("Tajweed 15: Tajweed Homework 15 : Meeting of 2 Sukoons "))
      .toBe("Meeting of 2 Sukoons");
  });

  it("returns empty when the title is only a course name and a number", () => {
    // the real TFP rows carry no title at all
    expect(moduleTitle("The 10 Fundamental Principles: HW 1")).toBe("");
    expect(moduleTitle("The 10 Fundamental Principles: HW 7")).toBe("");
  });

  it("leaves a title that needs no cleaning alone", () => {
    expect(moduleTitle("Idhaar Halqy")).toBe("Idhaar Halqy");
    expect(moduleTitle("Rules of Meem Sakin")).toBe("Rules of Meem Sakin");
    // no false positive on words that merely contain the letters h and w
    expect(moduleTitle("The Showing of Ikhfaa")).toBe("The Showing of Ikhfaa");
  });

  it("never strips a real title down to nothing", () => {
    expect(moduleTitle("Tajweed 5 — Tajweed Homework 5: Iqlaab ")).toBe("Iqlaab");
    expect(moduleTitle("   ")).toBe("");
  });
});

/* A miniature year with the same asymmetry as the real one:
 *   T1 (3 weeks) — Tajweed ×3 + Umm al-Kitab ×2 (no homework, stops early)
 *   T2 (2 weeks) — Tajweed ×2
 *   T3 (2 weeks) — Tajweed ×1 + TFP ×2
 * Week 3 of T1 onwards is locked relative to NOW. */

const NOW = new Date(Date.UTC(2026, 9, 19)); // 19 Oct 2026, a Monday
const day = (n: number) => new Date(Date.UTC(2026, 9, 5) + n * 864e5).toISOString();

const terms: TermRow[] = [
  { id: 1, starts_on: day(0), ends_on: day(20), exam_max: 89 },
  { id: 2, starts_on: day(28), ends_on: day(41), exam_max: 93 },
  { id: 3, starts_on: day(56), ends_on: day(69), exam_max: 98 },
];

const weeks: WeekRow[] = [
  { id: "t1w1", term_id: 1, number: 1, unlock_at: day(0), due_at: null },   // unlocked
  { id: "t1w2", term_id: 1, number: 2, unlock_at: day(7), due_at: null },   // unlocked
  { id: "t1w3", term_id: 1, number: 3, unlock_at: day(14), due_at: null },  // unlocked (NOW = day 14)
  { id: "t2w1", term_id: 2, number: 1, unlock_at: day(28), due_at: null },  // locked
  { id: "t2w2", term_id: 2, number: 2, unlock_at: day(35), due_at: null },  // locked
  { id: "t3w1", term_id: 3, number: 1, unlock_at: day(56), due_at: null },  // locked
  { id: "t3w2", term_id: 3, number: 2, unlock_at: day(63), due_at: null },  // locked
];

const lesson = (
  id: string, week_id: string, series: string, title: string, position = 1,
  youtube_id: string | null = "abc",
): LessonRow => ({ id, week_id, series, title, youtube_id, position });

const lessons: LessonRow[] = [
  // deliberately out of order — buildTree must sort, not trust the input
  lesson("uak2", "t1w2", "umm_al_kitab", "Al-Isti'adha", 2),
  lesson("taj3", "t1w3", "tajweed", "Idhaar Halqy"),
  lesson("taj1", "t1w1", "tajweed", "Introduction"),
  lesson("uak1", "t1w1", "umm_al_kitab", "Al-Fatiha", 2),
  lesson("taj2", "t1w2", "tajweed", "Ghunna"),
  lesson("taj5", "t2w2", "tajweed", "Ikhfaa"),
  lesson("taj4", "t2w1", "tajweed", "Idghaam"),
  lesson("taj6", "t3w1", "tajweed", "Qalqalah"),
  lesson("tfp1", "t3w1", "tfp", "TFP one", 2),
  lesson("tfp2", "t3w2", "tfp", "TFP two", 2),
];

const hw = (
  id: string, week_id: string, number: number, series: string, title: string,
): HomeworkRow => ({
  id, week_id, number, series, title,
  total_marks: 10, due_at: null, is_graded: true,
});

const homeworks: HomeworkRow[] = [
  hw("h1", "t1w1", 1, "tajweed", "HW 1"),
  hw("h2", "t1w2", 2, "tajweed", "HW 2"),
  hw("h3", "t1w3", 3, "tajweed", "HW 3"),
  hw("h4", "t2w1", 4, "tajweed", "HW 4"),
  hw("h5", "t2w2", 5, "tajweed", "HW 5"),
  hw("h6", "t3w1", 6, "tajweed", "HW 6"),
  hw("h101", "t3w1", 101, "tfp", "TFP HW 1"),
  hw("h102", "t3w2", 102, "tfp", "TFP HW 2"),
];

const tree = () => buildTree({ terms, weeks, lessons, homeworks }, NOW);

describe("buildTree — course derivation", () => {
  it("returns one node per term, in order", () => {
    expect(tree().map((t) => t.id)).toEqual([1, 2, 3]);
  });

  it("derives courses from content present, never a fixed list", () => {
    const [t1, t2, t3] = tree();
    expect(t1.courses.map((c) => c.series)).toEqual(["tajweed", "umm_al_kitab"]);
    expect(t2.courses.map((c) => c.series)).toEqual(["tajweed"]);
    expect(t3.courses.map((c) => c.series)).toEqual(["tajweed", "tfp"]);
  });

  it("labels courses from the shared series map", () => {
    const [t1] = tree();
    expect(t1.courses.map((c) => c.label)).toEqual(["Tajweed", "Umm al-Kitāb"]);
  });

  it("never invents a course for a series with no rows in that term", () => {
    for (const t of tree()) {
      expect(t.courses.every((c) => c.modules.length > 0)).toBe(true);
    }
    expect(tree()[1].courses.find((c) => c.series === "tfp")).toBeUndefined();
  });
});

describe("buildTree — modules", () => {
  it("orders modules by week number regardless of input order", () => {
    const taj = findCourse(tree(), 1, "tajweed")!;
    expect(taj.modules.map((m) => m.weekNumber)).toEqual([1, 2, 3]);
  });

  it("orders lessons within a module by position", () => {
    const w1 = findCourse(tree(), 1, "tajweed")!.modules[0];
    expect(w1.lessons.map((l) => l.id)).toEqual(["taj1"]);
    const uak = findCourse(tree(), 1, "umm_al_kitab")!;
    expect(uak.modules.map((m) => m.lessons[0].id)).toEqual(["uak1", "uak2"]);
  });

  it("stops a course at its last week of content, not the term's last week", () => {
    // Umm al-Kitab runs weeks 1–2 of a 3-week term
    expect(findCourse(tree(), 1, "umm_al_kitab")!.modules.map((m) => m.weekNumber))
      .toEqual([1, 2]);
  });

  it("attaches only the homework matching the course's own series", () => {
    const uak = findCourse(tree(), 1, "umm_al_kitab")!;
    // week 1 HAS a tajweed homework — it must not leak into Umm al-Kitab
    expect(uak.modules.every((m) => m.homework === null)).toBe(true);
    expect(uak.hasHomework).toBe(false);

    const tfp = findCourse(tree(), 3, "tfp")!;
    expect(tfp.modules.map((m) => m.homework?.number)).toEqual([101, 102]);
  });

  it("titles a module from its lesson, falling back to the homework", () => {
    expect(findCourse(tree(), 1, "tajweed")!.modules[0].title).toBe("Introduction");
  });
});

describe("buildTree — locking", () => {
  it("unlocks a week at its unlock_at, inclusive", () => {
    const taj = findCourse(tree(), 1, "tajweed")!;
    expect(taj.modules.map((m) => m.unlocked)).toEqual([true, true, true]);
  });

  it("keeps future terms locked but present", () => {
    const [, t2, t3] = tree();
    expect(t2.courses[0].modules.every((m) => m.unlocked)).toBe(false);
    expect(t3.courses[0].modules.every((m) => m.unlocked)).toBe(false);
    expect(t2.courses[0].modules.length).toBe(2); // visible, not hidden
  });

  /* Students cannot SEE locked lessons or homeworks — the RLS policies
   * s_lessons_unlocked / s_homeworks_unlocked filter those rows out entirely.
   * `weeks` is readable though, so the calendar is the only honest source for
   * "there is more coming". */
  it("reports the term's locked weeks from the calendar, not from content", () => {
    const [t1, t2, t3] = tree();
    expect(t1.lockedWeeks).toEqual([]);
    expect(t2.lockedWeeks.map((w) => w.number)).toEqual([1, 2]);
    expect(t3.lockedWeeks.map((w) => w.number)).toEqual([1, 2]);
    expect(t2.lockedWeeks[0].unlockAt).toBe(day(28));
  });

  it("counts every week in the term, released or not", () => {
    expect(tree().map((t) => t.weekCount)).toEqual([3, 2, 2]);
  });

  it("leaves out a week row that opens once its term is over", () => {
    const term = terms.find((t) => t.id === 2)!;
    const spare: WeekRow = {
      id: "spare", term_id: 2, number: 9, unlock_at: `${term.ends_on}T13:00:00Z`, due_at: null,
    };
    const t2 = buildTree({ terms, weeks: [...weeks, spare], lessons: [], homeworks: [] }, NOW)[1];
    expect(t2.weekCount).toBe(2);
    expect(t2.lockedWeeks.map((w) => w.number)).toEqual([1, 2]);
  });

  it("gives Term 2 of 2026/27 six weeks, on a Thursday or a Wednesday calendar", () => {
    const opens = (first: string, n: number) =>
      new Date(Date.parse(first) + (n - 1) * 7 * 86_400_000).toISOString();
    const count = (first: string) => [1, 2, 3, 4, 5, 6, 7, 8]
      .filter((n) => weekInTerm(opens(first, n), "2027-02-04")).length;
    expect(count("2026-12-24T13:00:00Z")).toBe(6);
    expect(count("2026-12-30T18:00:00Z")).toBe(6);
  });

  it("knows a term's locked weeks even with no visible content at all", () => {
    const bare = buildTree({ terms, weeks, lessons: [], homeworks: [] }, NOW);
    expect(bare[1].lockedWeeks.map((w) => w.number)).toEqual([1, 2]);
    expect(bare[1].courses).toEqual([]);
  });

  it("marks the term containing today as current", () => {
    expect(tree().map((t) => t.isCurrent)).toEqual([true, false, false]);
  });

  it("falls back to the most recently started term between terms", () => {
    const between = new Date(Date.UTC(2026, 9, 5) + 24 * 864e5); // after T1 ends
    expect(buildTree({ terms, weeks, lessons, homeworks }, between)
      .map((t) => t.isCurrent)).toEqual([true, false, false]);
  });
});

describe("overlayProgress", () => {
  const progress = (watched: string[], subs: [string, string][]) =>
    overlayProgress(tree(), {
      watchedLessonIds: new Set(watched),
      submissionByHomeworkId: new Map(subs as [string, never][]),
    });

  it("counts a module done only when its video AND homework are handled", () => {
    const taj = findCourse(progress(["taj1"], []), 1, "tajweed")!;
    expect(taj.modules[0].done).toBe(false); // watched, homework untouched
    expect(taj.doneCount).toBe(0);

    const both = findCourse(progress(["taj1"], [["h1", "submitted"]]), 1, "tajweed")!;
    expect(both.modules[0].done).toBe(true);
    expect(both.doneCount).toBe(1);
  });

  it("does not hold a student hostage to teacher marking", () => {
    // submitted / auto_marked / approved all mean the student has done their part
    for (const status of ["submitted", "auto_marked", "approved"]) {
      const c = findCourse(progress(["taj1"], [["h1", status]]), 1, "tajweed")!;
      expect(c.modules[0].done).toBe(true);
    }
    const draft = findCourse(progress(["taj1"], [["h1", "draft"]]), 1, "tajweed")!;
    expect(draft.modules[0].done).toBe(false);
  });

  /* Most videos are not uploaded yet (youtube_id is null until the channel
   * re-uploads). An unwatchable lesson must not pin a student at 0% forever —
   * "complete" means they did everything that was actually available. */
  it("does not require watching a video that does not exist yet", () => {
    const noVideo = buildTree(
      {
        terms, weeks,
        lessons: [lesson("nv", "t1w1", "tajweed", "No video yet", 1, null)],
        homeworks: [hw("h1", "t1w1", 1, "tajweed", "HW 1")],
      },
      NOW,
    );
    const withHw = overlayProgress(noVideo, {
      watchedLessonIds: new Set<string>(),
      submissionByHomeworkId: new Map([["h1", "approved"]] as [string, never][]),
    });
    const m = findCourse(withHw, 1, "tajweed")!.modules[0];
    expect(m.done).toBe(true);
    expect(m.watched).toBe(false); // never claim they watched something
  });

  it("still blocks on an unwatched video that IS available", () => {
    const m = findCourse(progress([], [["h1", "approved"]]), 1, "tajweed")!.modules[0];
    expect(m.done).toBe(false);
  });

  /* A module with no playable video and no homework offers the student
   * nothing to do. Marking it "complete" would paint a green bar over work
   * nobody did, so it counts as neither done nor outstanding. */
  it("does not call a module with nothing to do 'complete'", () => {
    const bare = buildTree(
      { terms, weeks, lessons: [lesson("nv", "t1w1", "tajweed", "Nothing", 1, null)], homeworks: [] },
      NOW,
    );
    const course = findCourse(
      overlayProgress(bare, { watchedLessonIds: new Set(), submissionByHomeworkId: new Map() }),
      1, "tajweed",
    )!;
    expect(course.modules[0].actionable).toBe(false);
    expect(course.modules[0].done).toBe(false);
    expect(course.doneCount).toBe(0);
    // and it must not inflate the denominator either
    expect(course.actionableCount).toBe(0);
    expect(course.moduleCount).toBe(1);
  });

  it("counts only modules the student can actually act on", () => {
    const mixed = buildTree(
      {
        terms, weeks,
        lessons: [
          lesson("a", "t1w1", "tajweed", "Has video", 1, "vid"),
          lesson("b", "t1w2", "tajweed", "No video", 1, null),
          lesson("c", "t1w3", "tajweed", "No video but homework", 1, null),
        ],
        homeworks: [hw("h3", "t1w3", 3, "tajweed", "HW 3")],
      },
      NOW,
    );
    const course = findCourse(
      overlayProgress(mixed, {
        watchedLessonIds: new Set(["a"]),
        submissionByHomeworkId: new Map([["h3", "approved"]] as [string, never][]),
      }),
      1, "tajweed",
    )!;
    expect(course.moduleCount).toBe(3);
    expect(course.actionableCount).toBe(2); // week 1 (video) + week 3 (homework)
    expect(course.doneCount).toBe(2);
    expect(course.modules.map((m) => m.actionable)).toEqual([true, false, true]);
  });

  it("completes a homework-free module on the video alone", () => {
    const uak = findCourse(progress(["uak1"], []), 1, "umm_al_kitab")!;
    expect(uak.modules[0].done).toBe(true);
    expect(uak.doneCount).toBe(1);
    expect(uak.moduleCount).toBe(2);
  });

  it("rolls counts up to the term", () => {
    const [t1] = progress(["taj1", "uak1", "uak2"], [["h1", "approved"]]);
    expect(t1.doneCount).toBe(3);   // taj w1 + uak w1 + uak w2
    expect(t1.moduleCount).toBe(5); // tajweed 3 + uak 2
  });

  it("points nextModule at the first unlocked module still outstanding", () => {
    const taj = findCourse(progress(["taj1"], [["h1", "approved"]]), 1, "tajweed")!;
    expect(taj.nextModule?.weekNumber).toBe(2);
  });

  it("has no next module when a course is finished", () => {
    const done = progress(["uak1", "uak2"], []);
    expect(findCourse(done, 1, "umm_al_kitab")!.nextModule).toBeNull();
  });

  it("never points nextModule at a locked module", () => {
    const t2taj = findCourse(progress([], []), 2, "tajweed")!;
    expect(t2taj.nextModule).toBeNull();
  });
});

describe("findCurrentModule", () => {
  it("resolves the live week to a course and module", () => {
    const found = findCurrentModule(tree(), NOW);
    expect(found).toMatchObject({ termId: 1, series: "tajweed" });
    expect(found!.module.weekNumber).toBe(3);
  });

  it("returns null before the year starts", () => {
    const jan = new Date(Date.UTC(2026, 0, 1));
    const early = buildTree({ terms, weeks, lessons, homeworks }, jan);
    expect(findCurrentModule(early, jan)).toBeNull();
  });
});

describe("listHomework / bucketHomework — the worklist", () => {
  const listed = (watched: string[], subs: [string, string][]) =>
    listHomework(
      overlayProgress(tree(), {
        watchedLessonIds: new Set(watched),
        submissionByHomeworkId: new Map(subs as [string, never][]),
      }),
    );

  it("carries the course context every row needs", () => {
    const first = listed([], [])[0];
    expect(first).toMatchObject({
      termId: 1,
      series: "tajweed",
      courseLabel: "Tajweed",
      weekNumber: 1,
    });
    expect(first.homework.number).toBe(1);
  });

  it("lists every homework in the year, in teaching order", () => {
    expect(listed([], []).map((e) => e.homework.number))
      .toEqual([1, 2, 3, 4, 5, 6, 101, 102]);
  });

  it("splits into needs-you, with-teacher and marked", () => {
    const b = bucketHomework(listed([], [
      ["h1", "approved"],
      ["h2", "submitted"],
      ["h3", "draft"],
    ]));
    expect(b.marked.map((e) => e.homework.number)).toEqual([1]);
    expect(b.withTeacher.map((e) => e.homework.number)).toEqual([2]);
    expect(b.needsYou.map((e) => e.homework.number)).toEqual([3]);
  });

  it("treats auto_marked as with-teacher — students never see it early", () => {
    const b = bucketHomework(listed([], [["h1", "auto_marked"]]));
    expect(b.withTeacher.map((e) => e.homework.number)).toEqual([1]);
    expect(b.marked).toEqual([]);
  });

  it("puts untouched released homework in needs-you", () => {
    const b = bucketHomework(listed([], []));
    // T1 weeks 1–3 are unlocked; everything later is not
    expect(b.needsYou.map((e) => e.homework.number)).toEqual([1, 2, 3]);
  });

  it("never asks a student for work that has not been released", () => {
    const b = bucketHomework(listed([], []));
    expect(b.needsYou.every((e) => e.unlocked)).toBe(true);
    expect(b.upcoming.map((e) => e.homework.number)).toEqual([4, 5, 6, 101, 102]);
  });

  it("shows newest marked work first", () => {
    const b = bucketHomework(listed([], [["h1", "approved"], ["h3", "approved"]]));
    expect(b.marked.map((e) => e.homework.number)).toEqual([3, 1]);
  });

  /* A redo is a draft carrying an attempt number. The worklist has to carry
   * it too, or every row that wants to say "Redo" instead of "Draft" needs a
   * second query of its own. */
  it("carries a redo from the progress map through to the worklist", () => {
    const entries = listHomework(
      overlayProgress(tree(), {
        watchedLessonIds: new Set(),
        submissionByHomeworkId: new Map([["h2", "draft"]] as [string, never][]),
        redoByHomeworkId: new Map([["h2", { attempt: 2, previousPct: 45 }]]),
      }),
    );
    const byNumber = new Map(entries.map((e) => [e.homework.number, e]));
    expect(byNumber.get(2)?.redo).toEqual({ attempt: 2, previousPct: 45 });
    expect(byNumber.get(2)?.submission).toBe("draft");
    // a homework the map says nothing about is on its first attempt
    expect(byNumber.get(1)?.redo).toBeNull();
  });
});

/* Home asks "what is on this week?" across every course at once — a question
 * the term/series tree is the wrong shape for. */

describe("weekContent — one week, every course", () => {
  const rows = { lessons, homeworks };

  it("returns the week's lessons from every series, ordered by position", () => {
    const w = weekContent(rows, "t1w1");
    // two courses run that week: Tajweed at position 1, Umm al-Kitab at 2
    expect(w.lessons.map((l) => l.id)).toEqual(["taj1", "uak1"]);
    expect(w.lessons.map((l) => l.series)).toEqual(["tajweed", "umm_al_kitab"]);
    expect(w.homeworks.map((h) => h.id)).toEqual(["h1"]);
  });

  /* Term 3 week 1 really does carry two homeworks — Tajweed 16 and TFP 1.
   * Returning one row would silently hide half a student's week. */
  it("carries every homework the week holds, not just one", () => {
    const w = weekContent(rows, "t3w1");
    expect(w.homeworks.map((h) => h.number)).toEqual([6, 101]);
    expect(w.homeworks.map((h) => h.series)).toEqual(["tajweed", "tfp"]);
    expect(w.lessons.map((l) => l.id)).toEqual(["taj6", "tfp1"]);
  });

  it("sorts rather than trusting the order it was handed", () => {
    const w = weekContent(
      { lessons: [...lessons].reverse(), homeworks: [...homeworks].reverse() },
      "t3w1",
    );
    expect(w.lessons.map((l) => l.id)).toEqual(["taj6", "tfp1"]);
    expect(w.homeworks.map((h) => h.number)).toEqual([6, 101]);
  });

  it("returns empty lists for a week with nothing on it", () => {
    expect(weekContent({ lessons: [], homeworks: [] }, "t1w1"))
      .toEqual({ lessons: [], homeworks: [] });
    // a week id nothing points at behaves the same way, not a crash
    expect(weekContent(rows, "t9w9")).toEqual({ lessons: [], homeworks: [] });
  });

  it("leaves the rows it was given untouched", () => {
    const before = lessons.map((l) => l.id);
    weekContent(rows, "t1w1");
    expect(lessons.map((l) => l.id)).toEqual(before);
  });
});

describe("edge cases", () => {
  it("survives an empty curriculum", () => {
    const empty = buildTree({ terms, weeks: [], lessons: [], homeworks: [] }, NOW);
    expect(empty.map((t) => t.courses)).toEqual([[], [], []]);
    expect(empty[0].moduleCount).toBe(0);
    expect(findCurrentModule(empty)).toBeNull();
  });

  it("ignores rows pointing at weeks that do not exist", () => {
    const orphan = buildTree(
      { terms, weeks, lessons: [...lessons, lesson("ghost", "nope", "tajweed", "Orphan")], homeworks },
      NOW,
    );
    expect(findCourse(orphan, 1, "tajweed")!.modules.length).toBe(3);
  });

  it("falls back to the raw series key for an unknown series", () => {
    const odd = buildTree(
      { terms, weeks, lessons: [lesson("x", "t1w1", "mystery", "?")], homeworks: [] },
      NOW,
    );
    expect(odd[0].courses[0].label).toBe("mystery");
  });

  /**
   * Qāʿidah 310, 311 and 312 were all filed under Term 1 week 10. A week held
   * ONE homework slot, so each load overwrote the last: 311 vanished from Home
   * and the course page the day 312 was released, a day before it was due.
   */
  it("keeps every homework when several share a week", () => {
    const qaidah: HomeworkRow[] = [
      { ...hw("q10", "t1w3", 310, "qaidah", "Az-Zalzalah"), ordinal: 10 },
      { ...hw("q11", "t1w3", 311, "qaidah", "At-Tin"), ordinal: 11 },
      { ...hw("q12", "t1w3", 312, "qaidah", "Al-Humazah"), ordinal: 12 },
    ];
    const t = buildTree({ terms, weeks, lessons, homeworks: [...homeworks, ...qaidah] }, NOW);
    const course = findCourse(t, 1, "qaidah")!;
    expect(course.modules.map((m) => m.homework?.number)).toEqual([310, 311, 312]);
    expect(listHomework(t).map((e) => e.homework.number)).toEqual(
      expect.arrayContaining([310, 311, 312]),
    );
    // the course page keys its rows on these, so they must not collide
    const keys = course.modules.map((m) => m.key);
    expect(new Set(keys).size).toBe(keys.length);
    // and a week's own lesson still has its own homework beside it
    expect(findCourse(t, 1, "tajweed")!.modules[2].homework?.id).toBe("h3");
  });
});

/* ── The per-class syllabus ────────────────────────────────────────────────
 *
 * The rule these lock down is the one the whole change rests on: a course's
 * items open according to the term THE CLASS takes it in, not the term the
 * rows are filed under. The arithmetic here must match `class_item_unlock_at`
 * in migration 0026 — this decides what the screen draws, that decides what
 * RLS hands over, and a disagreement shows as a module that renders empty.
 */
describe("buildTree with a class syllabus", () => {
  const terms: TermRow[] = [
    { id: 1, starts_on: "2026-10-05", ends_on: "2026-11-26", exam_max: 89 },
    { id: 3, starts_on: "2027-03-15", ends_on: "2027-05-20", exam_max: 98 },
  ];
  // Two terms, two weeks each. Term 1 opens 5 Oct, Term 3 opens 15 Mar.
  const weeks: WeekRow[] = [
    { id: "w1", term_id: 1, number: 1, unlock_at: "2026-10-05T00:00:00Z", due_at: null },
    { id: "w2", term_id: 1, number: 2, unlock_at: "2026-10-12T00:00:00Z", due_at: null },
    { id: "w31", term_id: 3, number: 1, unlock_at: "2027-03-15T00:00:00Z", due_at: null },
    { id: "w32", term_id: 3, number: 2, unlock_at: "2027-03-22T00:00:00Z", due_at: null },
  ];
  // Ghunna sits in Term 1's weeks; Mudūd sits in Term 3's.
  const homeworks: HomeworkRow[] = [
    { id: "g1", week_id: "w1", course_id: "GH", ordinal: 1, number: 1, series: "tajweed", title: "G1", total_marks: 10, due_at: null, is_graded: true },
    { id: "g2", week_id: "w2", course_id: "GH", ordinal: 2, number: 2, series: "tajweed", title: "G2", total_marks: 10, due_at: null, is_graded: true },
    { id: "m1", week_id: "w31", course_id: "MU", ordinal: 1, number: 16, series: "tajweed", title: "M1", total_marks: 10, due_at: null, is_graded: true },
    { id: "m2", week_id: "w32", course_id: "MU", ordinal: 2, number: 17, series: "tajweed", title: "M2", total_marks: 10, due_at: null, is_graded: true },
  ];
  const rows = { terms, weeks, lessons: [], homeworks };

  /** Group 1: takes Mudūd in TERM 1, and does not take it in Term 3 at all. */
  const groupOne: ClassSchedule = {
    courses: [
      { courseId: "GH", key: "ghunna", label: "Ghunna", termId: 1, position: 1 },
      { courseId: "MU", key: "mudood", label: "Mudūd", termId: 1, position: 2 },
    ],
    firstUnlockByTerm: { 1: "2026-10-05T00:00:00Z", 3: "2027-03-15T00:00:00Z" },
  };

  it("moves a course into the term the class takes it in", () => {
    const tree = buildTree(rows, new Date("2026-10-06"), groupOne);
    const t1 = tree.find((t) => t.id === 1)!;
    expect(t1.courses.map((c) => c.label)).toEqual(["Ghunna", "Mudūd"]);
    // …and it is gone from the term its rows are filed under.
    expect(tree.find((t) => t.id === 3)!.courses).toEqual([]);
  });

  it("re-dates the moved course, so it opens with the term the class takes it in", () => {
    const tree = buildTree(rows, new Date("2026-10-06"), groupOne);
    const mudood = tree.find((t) => t.id === 1)!.courses.find((c) => c.label === "Mudūd")!;
    // Item 1 opens on Term 1's first Monday, not Term 3's.
    expect(mudood.modules[0].unlockAt).toBe("2026-10-05T00:00:00.000Z");
    expect(mudood.modules[0].unlocked).toBe(true);
    // Item 2 a week later, and still shut on the 6th.
    expect(mudood.modules[1].unlockAt).toBe("2026-10-12T00:00:00.000Z");
    expect(mudood.modules[1].unlocked).toBe(false);
  });

  it("drops a course the class does not take", () => {
    const onlyGhunna: ClassSchedule = {
      courses: [{ courseId: "GH", key: "ghunna", label: "Ghunna", termId: 1, position: 1 }],
      firstUnlockByTerm: { 1: "2026-10-05T00:00:00Z", 3: "2027-03-15T00:00:00Z" },
    };
    const tree = buildTree(rows, new Date("2027-06-01"), onlyGhunna);
    const labels = tree.flatMap((t) => t.courses.map((c) => c.label));
    expect(labels).toEqual(["Ghunna"]);
    // Even long after Mudūd's own weeks opened, it never appears.
    expect(labels).not.toContain("Mudūd");
  });

  it("still names a course it holds no content for", () => {
    const withEmpty: ClassSchedule = {
      courses: [
        { courseId: "GH", key: "ghunna", label: "Ghunna", termId: 1, position: 1 },
        { courseId: "QA", key: "qaidah", label: "Qāʿidah Nūrāniyyah", termId: 1, position: 2 },
      ],
      firstUnlockByTerm: { 1: "2026-10-05T00:00:00Z" },
    };
    const t1 = buildTree(rows, new Date("2026-10-06"), withEmpty).find((t) => t.id === 1)!;
    const qaidah = t1.courses.find((c) => c.label === "Qāʿidah Nūrāniyyah");
    expect(qaidah).toBeDefined();
    expect(qaidah!.moduleCount).toBe(0);
  });

  /**
   * The sisters and the demo cohorts have no syllabus, and must keep exactly
   * the behaviour they have today — this is the guarantee that writing one
   * class's curriculum down cannot disturb a class that has none.
   */
  it("falls back to the week calendar when there is no syllabus", () => {
    for (const none of [undefined, null, { courses: [], firstUnlockByTerm: {} }]) {
      const tree = buildTree(rows, new Date("2026-10-06"), none as ClassSchedule | null | undefined);
      expect(tree.find((t) => t.id === 1)!.courses[0].modules[0].unlockAt)
        .toBe("2026-10-05T00:00:00Z");
      // Mudūd stays in Term 3, where its rows live.
      expect(tree.find((t) => t.id === 3)!.courses.length).toBe(1);
    }
  });
});

/* ── The reader who is exempt from the calendar ────────────────────────────
 *
 * `profiles.unlock_all` — migration 0023 — is the demo/preview flag. In the
 * database it is ORed into the content policies as `sees_all_content()`, so
 * such a reader is handed EVERY lesson and homework row regardless of both
 * the release calendar and their class's syllabus. These tests pin the app to
 * the same two exemptions, because the screens draw their own locks from this
 * tree and would otherwise grey out rows RLS has already handed over.
 */
describe("buildTree for a reader exempt from the calendar", () => {
  const terms: TermRow[] = [
    { id: 1, starts_on: "2026-10-05", ends_on: "2026-11-26", exam_max: 89 },
    { id: 3, starts_on: "2027-03-15", ends_on: "2027-05-20", exam_max: 98 },
  ];
  const weeks: WeekRow[] = [
    { id: "w1", term_id: 1, number: 1, unlock_at: "2026-10-05T00:00:00Z", due_at: null },
    { id: "w2", term_id: 1, number: 2, unlock_at: "2026-10-12T00:00:00Z", due_at: null },
    { id: "w31", term_id: 3, number: 1, unlock_at: "2027-03-15T00:00:00Z", due_at: null },
  ];
  const hw = (id: string, week: string, course: string, ordinal: number, series: string) => ({
    id, week_id: week, course_id: course, ordinal, number: ordinal,
    series, title: `${id}`, total_marks: 10, due_at: null, is_graded: true,
  });
  // Ghunna in Term 1, Mudūd in Term 3, and a TFP course nobody's syllabus lists.
  const homeworks: HomeworkRow[] = [
    hw("g1", "w1", "GH", 1, "tajweed"),
    hw("g2", "w2", "GH", 2, "tajweed"),
    hw("m1", "w31", "MU", 1, "tajweed"),
    hw("p1", "w31", "TF", 1, "tfp"),
  ];
  const rows = { terms, weeks, lessons: [], homeworks };

  /** A syllabus that takes Ghunna and nothing else. */
  const onlyGhunna: ClassSchedule = {
    courses: [{ courseId: "GH", key: "ghunna", label: "Ghunna", termId: 1, position: 1 }],
    firstUnlockByTerm: { 1: "2026-10-05T00:00:00Z", 3: "2027-03-15T00:00:00Z" },
  };

  // The 6th: Term 1 week 1 has opened, week 2 has not, and Term 3 is months off.
  const NOW6 = new Date("2026-10-06");

  it("shows every course, not just the ones the class takes", () => {
    const series = buildTree(rows, NOW6, onlyGhunna, true)
      .flatMap((t) => t.courses.map((c) => c.series));
    expect(series).toContain("tajweed");
    expect(series).toContain("tfp");
    // Term 3's tajweed is a second block, so three in all.
    expect(series).toHaveLength(3);
  });

  it("leaves a course in the term its rows are filed under", () => {
    const tree = buildTree(rows, NOW6, onlyGhunna, true);
    expect(tree.find((t) => t.id === 3)!.courses.map((c) => c.series).sort())
      .toEqual(["tajweed", "tfp"]);
  });

  it("opens every module, including ones whose week has not come", () => {
    const tree = buildTree(rows, NOW6, onlyGhunna, true);
    const modules = tree.flatMap((t) => t.courses.flatMap((c) => c.modules));
    expect(modules).not.toHaveLength(0);
    expect(modules.every((m) => m.unlocked)).toBe(true);
    // The dates themselves are untouched — only the verdict changes.
    expect(modules.find((m) => m.weekId === "w31")!.unlockAt).toBe("2027-03-15T00:00:00Z");
  });

  it("stops promising a week that is, for this reader, already here", () => {
    const tree = buildTree(rows, NOW6, onlyGhunna, true);
    expect(tree.flatMap((t) => t.lockedWeeks)).toEqual([]);
    // …and the promise is still made to everybody else.
    expect(buildTree(rows, NOW6, null, false).flatMap((t) => t.lockedWeeks).length)
      .toBeGreaterThan(0);
  });

  it("changes nothing for a reader who is not exempt", () => {
    expect(buildTree(rows, NOW6, onlyGhunna, false))
      .toEqual(buildTree(rows, NOW6, onlyGhunna));
  });

  /**
   * "This week" is a date, not a permission. An exempt reader can open the
   * whole year, and Home would otherwise announce Term 3 week 1 as where the
   * programme currently is — in October.
   */
  it("keeps `findCurrentModule` on the calendar rather than on the locks", () => {
    const tree = buildTree(rows, NOW6, null, true);
    expect(findCurrentModule(tree, NOW6)!.module.weekId).toBe("w1");
  });
});

describe("scheduledUnlockAt", () => {
  const s: ClassSchedule = { courses: [], firstUnlockByTerm: { 2: "2027-01-11T00:00:00Z" } };

  it("adds seven days per item, counting from one", () => {
    expect(scheduledUnlockAt(s, 2, 1)).toBe("2027-01-11T00:00:00.000Z");
    expect(scheduledUnlockAt(s, 2, 3)).toBe("2027-01-25T00:00:00.000Z");
  });

  /** A course longer than its term runs past the end rather than piling items
   *  into the last week — the mismatch is the faculty's to settle, and it is
   *  better visible than hidden. Matches 0026, which does not clamp either. */
  it("does not clamp to the end of the term", () => {
    expect(scheduledUnlockAt(s, 2, 9)).toBe("2027-03-08T00:00:00.000Z");
  });

  it("is null for a term it has no date for", () => {
    expect(scheduledUnlockAt(s, 3, 1)).toBeNull();
  });

  describe("with the term's weeks", () => {
    // Week 1 opened by hand on a Friday night and is due Monday 17:00; the
    // rest open Thursday 13:00 and are due that Sunday 18:00 (0042, 0043).
    const weeksByTerm = {
      1: [
        { number: 1, unlock_at: "2026-10-02T19:00:00Z", due_at: "2026-10-05T16:00:00Z" },
        { number: 2, unlock_at: "2026-10-08T12:00:00Z", due_at: "2026-10-11T17:00:00Z" },
        { number: 3, unlock_at: "2026-10-15T12:00:00Z", due_at: "2026-10-18T17:00:00Z" },
      ],
    };
    const plain: ClassSchedule = {
      courses: [], firstUnlockByTerm: { 1: "2026-10-02T19:00:00Z" }, weeksByTerm,
    };
    /** Group 1's shape: Ghunna items 1 and 2 in week 1, item 3 in week 2. */
    const packed: ClassSchedule = { ...plain, itemWeeks: { GH: { 1: 1, 2: 1, 3: 2 } } };

    it("opens and closes item k with the term's k-th week by default", () => {
      expect(scheduledUnlockAt(plain, 1, 2, "GH")).toBe("2026-10-08T12:00:00.000Z");
      expect(scheduledDueAt(plain, 1, 2, "GH")).toBe("2026-10-11T17:00:00.000Z");
      expect(scheduledUnlockAt(plain, 1, 3)).toBe("2026-10-15T12:00:00.000Z");
      expect(scheduledDueAt(plain, 1, 3)).toBe("2026-10-18T17:00:00.000Z");
    });

    it("keeps a hand-set week 1 rather than counting back from week 2", () => {
      expect(scheduledUnlockAt(plain, 1, 1)).toBe("2026-10-02T19:00:00.000Z");
      expect(scheduledDueAt(plain, 1, 1)).toBe("2026-10-05T16:00:00.000Z");
    });

    it("puts an item in the week its class lists it under", () => {
      expect(scheduledUnlockAt(packed, 1, 1, "GH")).toBe("2026-10-02T19:00:00.000Z");
      expect(scheduledUnlockAt(packed, 1, 2, "GH")).toBe("2026-10-02T19:00:00.000Z");
      expect(scheduledUnlockAt(packed, 1, 3, "GH")).toBe("2026-10-08T12:00:00.000Z");
      expect(scheduledDueAt(packed, 1, 2, "GH")).toBe("2026-10-05T16:00:00.000Z");
      expect(scheduledDueAt(packed, 1, 3, "GH")).toBe("2026-10-11T17:00:00.000Z");
    });

    it("leaves an unlisted item, and another course, on item k = week k", () => {
      expect(scheduledUnlockAt(packed, 1, 3, "MU")).toBe("2026-10-15T12:00:00.000Z");
      expect(scheduledUnlockAt(packed, 1, 3)).toBe("2026-10-15T12:00:00.000Z");
      expect(classItemWeek(packed, 3, "GH")).toBe(2);
      expect(classItemWeek(packed, 3, "MU")).toBe(3);
      expect(classItemWeek(packed, 0, "GH")).toBe(1); // greatest(ordinal, 1)
    });

    it("runs on a week at a time past the term's last week", () => {
      expect(scheduledUnlockAt(plain, 1, 5)).toBe("2026-10-29T12:00:00.000Z");
      expect(scheduledDueAt(plain, 1, 5)).toBe("2026-11-01T17:00:00.000Z");
      // a listed week past the end overshoots the same way
      const late: ClassSchedule = { ...plain, itemWeeks: { GH: { 1: 4 } } };
      expect(scheduledUnlockAt(late, 1, 1, "GH")).toBe("2026-10-22T12:00:00.000Z");
      expect(scheduledDueAt(late, 1, 1, "GH")).toBe("2026-10-25T17:00:00.000Z");
    });

    it("is null for a term with no weeks, as the SQL's max() over nothing is", () => {
      expect(scheduledUnlockAt(plain, 2, 1)).toBeNull();
      expect(scheduledDueAt(plain, 2, 1)).toBeNull();
    });
  });
});

describe("withClassDeadlines", () => {
  const schedule: ClassSchedule = {
    courses: [{ courseId: "MU", key: "mudood", label: "Mudūd", termId: 1, position: 2 }],
    firstUnlockByTerm: {},
    weeksByTerm: {
      1: [
        { number: 1, unlock_at: "2026-10-02T19:00:00Z", due_at: "2026-10-05T16:00:00Z" },
        { number: 2, unlock_at: "2026-10-08T12:00:00Z", due_at: "2026-10-11T17:00:00Z" },
      ],
      3: [{ number: 1, unlock_at: "2027-03-11T13:00:00Z", due_at: "2027-03-14T18:00:00Z" }],
    },
    itemWeeks: { MU: { 2: 1 } },
  };
  const hw = (id: string, course: string | null, ordinal: number | null): HomeworkRow => ({
    id, week_id: "w31", course_id: course, ordinal, number: 1, series: "tajweed",
    title: id, total_marks: 10, due_at: "2027-03-14T18:00:00Z", is_graded: true,
  });

  it("dates a homework by the week the class meets it in, not the row's", () => {
    const [m1, m2] = withClassDeadlines([hw("m1", "MU", 1), hw("m2", "MU", 2)], schedule);
    expect(m1.due_at).toBe("2026-10-05T16:00:00.000Z");
    // listed under week 1 alongside item 1
    expect(m2.due_at).toBe("2026-10-05T16:00:00.000Z");
  });

  it("treats a homework with no ordinal as the course's first item", () => {
    expect(withClassDeadlines([hw("m", "MU", null)], schedule)[0].due_at)
      .toBe("2026-10-05T16:00:00.000Z");
  });

  it("keeps the row's own deadline for a course the class does not take", () => {
    const rows = [hw("t", "TF", 1), hw("x", null, 1)];
    expect(withClassDeadlines(rows, schedule)).toEqual(rows);
  });

  it("changes nothing without a syllabus", () => {
    const rows = [hw("m1", "MU", 1)];
    expect(withClassDeadlines(rows, null)).toBe(rows);
    expect(withClassDeadlines(rows, { courses: [], firstUnlockByTerm: {} })).toBe(rows);
  });

  it("keeps the row's deadline when the class's term has no weeks", () => {
    const bare: ClassSchedule = { ...schedule, weeksByTerm: {} };
    expect(withClassDeadlines([hw("m1", "MU", 1)], bare)[0].due_at).toBe("2027-03-14T18:00:00Z");
  });
});

describe("buildTree under a class's own item weeks", () => {
  const terms: TermRow[] = [{ id: 1, starts_on: "2026-10-01", ends_on: "2026-12-10", exam_max: 89 }];
  const weeks: WeekRow[] = [
    { id: "w1", term_id: 1, number: 1, unlock_at: "2026-10-02T19:00:00Z", due_at: "2026-10-05T16:00:00Z" },
    { id: "w2", term_id: 1, number: 2, unlock_at: "2026-10-08T12:00:00Z", due_at: "2026-10-11T17:00:00Z" },
    { id: "w3", term_id: 1, number: 3, unlock_at: "2026-10-15T12:00:00Z", due_at: "2026-10-18T17:00:00Z" },
  ];
  // Ghunna's rows sit one to a week, item k in week k.
  const lessons: LessonRow[] = [1, 2, 3].map((k) => ({
    id: `g${k}`, week_id: `w${k}`, course_id: "GH", ordinal: k, series: "tajweed",
    title: `G${k}`, youtube_id: "x", position: 1,
  }));
  const groupOne: ClassSchedule = {
    courses: [{ courseId: "GH", key: "ghunna", label: "Ghunna", termId: 1, position: 1 }],
    firstUnlockByTerm: { 1: "2026-10-02T19:00:00Z" },
    weeksByTerm: { 1: weeks.map(({ number, unlock_at, due_at }) => ({ number, unlock_at, due_at })) },
    itemWeeks: { GH: { 1: 1, 2: 1, 3: 2 } },
  };
  const NOW = new Date("2026-10-03T12:00:00Z");
  const tree = buildTree({ terms, weeks, lessons, homeworks: [] }, NOW, groupOne);
  const ghunna = tree[0].courses[0];

  it("opens two items in week 1 and the third in week 2", () => {
    expect(ghunna.modules.map((m) => [m.lessons[0].id, m.weekNumber, m.unlocked])).toEqual([
      ["g1", 1, true],
      ["g2", 1, true],
      ["g3", 2, false],
    ]);
  });

  it("gives Home both of week 1's items as this week", () => {
    expect(currentModules(tree, NOW).map((m) => m.lessons[0].id)).toEqual(["g1", "g2"]);
  });
});

describe("currentModules", () => {
  const terms: TermRow[] = [
    { id: 1, starts_on: "2026-10-05", ends_on: "2026-11-26", exam_max: 89 },
    { id: 3, starts_on: "2027-03-15", ends_on: "2027-05-20", exam_max: 98 },
  ];
  const weeks: WeekRow[] = [
    { id: "w1", term_id: 1, number: 1, unlock_at: "2026-10-05T00:00:00Z", due_at: null },
    { id: "w2", term_id: 1, number: 2, unlock_at: "2026-10-12T00:00:00Z", due_at: null },
    { id: "w31", term_id: 3, number: 1, unlock_at: "2027-03-15T00:00:00Z", due_at: null },
  ];
  const lessons: LessonRow[] = [
    { id: "lg1", week_id: "w1", course_id: "GH", ordinal: 1, series: "tajweed", title: "G1", youtube_id: "x", position: 1 },
    { id: "lg2", week_id: "w2", course_id: "GH", ordinal: 2, series: "tajweed", title: "G2", youtube_id: "x", position: 1 },
    { id: "lm1", week_id: "w31", course_id: "MU", ordinal: 1, series: "tajweed", title: "M1", youtube_id: "x", position: 1 },
  ];
  const rows = { terms, weeks, lessons, homeworks: [] };

  /** Group 1: Mudūd in Term 1, though its rows are filed under Term 3. */
  const groupOne: ClassSchedule = {
    courses: [
      { courseId: "GH", key: "ghunna", label: "Ghunna", termId: 1, position: 1 },
      { courseId: "MU", key: "mudood", label: "Mudūd", termId: 1, position: 2 },
    ],
    firstUnlockByTerm: { 1: "2026-10-05T00:00:00Z", 3: "2027-03-15T00:00:00Z" },
  };

  /**
   * The regression this exists for: Home used to pick "this week" by matching
   * `week_id`, which finds nothing for a course whose rows live in another
   * term — group 1's Mudūd would have vanished from their Home entirely.
   */
  it("finds a re-dated course's module alongside the term's own", () => {
    const tree = buildTree(rows, new Date("2026-10-06"), groupOne);
    const ids = currentModules(tree, new Date("2026-10-06")).flatMap((m) => m.lessons.map((l) => l.id));
    expect(ids.sort()).toEqual(["lg1", "lm1"]);
  });

  it("moves on to the next week's module once it opens", () => {
    const tree = buildTree(rows, new Date("2026-10-13"), groupOne);
    const ids = currentModules(tree, new Date("2026-10-13")).flatMap((m) => m.lessons.map((l) => l.id));
    expect(ids).toEqual(["lg2"]);
  });

  it("is empty before anything has opened", () => {
    const tree = buildTree(rows, new Date("2026-09-01"), groupOne);
    expect(currentModules(tree, new Date("2026-09-01"))).toEqual([]);
  });
});

describe("homeHomework", () => {
  // Masjid Al-Aqsa's first fortnight, as it is live: Qāʿidah is taught in the
  // room, so its week has a homework and no lesson; Umm al-Kitāb has both.
  // Week 2 opens on the Thursday, hours before week 1's homework is due.
  const terms: TermRow[] = [{ id: 1, starts_on: "2026-10-02", ends_on: "2026-11-26", exam_max: 89 }];
  const weeks: WeekRow[] = [
    { id: "w1", term_id: 1, number: 1, unlock_at: "2026-10-02T23:00:00Z", due_at: null },
    { id: "w2", term_id: 1, number: 2, unlock_at: "2026-10-08T12:00:00Z", due_at: null },
  ];
  const lessons: LessonRow[] = [
    { id: "uak1", week_id: "w1", series: "umm_al_kitab", title: "UAK 1", youtube_id: "x", position: 1 },
    { id: "uak2", week_id: "w2", series: "umm_al_kitab", title: "UAK 2", youtube_id: "x", position: 1 },
  ];
  const due = "2026-10-08T19:15:00Z";
  const homeworks: HomeworkRow[] = [
    { ...hw("h201", "w1", 201, "umm_al_kitab", "UAK HW 1"), due_at: due },
    { ...hw("h301", "w1", 301, "qaidah", "Qaidah HW 1"), due_at: due },
  ];
  const rows = { terms, weeks, lessons, homeworks };
  const shown = (now: string) => {
    const at = new Date(now);
    return homeHomework(buildTree(rows, at), at).map((e) => e.homework.number).sort();
  };

  it("gives a homework-only week its own card, and leaves a lesson's homework on the lesson", () => {
    expect(shown("2026-10-05T12:00:00Z")).toEqual([301]);
  });

  // Week 1 opened by hand on the Friday night, under six days before week 2:
  // it is still "this week" beside week 2 (currentModules' window is counted
  // back from the latest opening), so HW 201 rides on its lesson's card and
  // HW 301 keeps its own card, past its deadline too, until week 3 opens.
  // Before the window only week 2 was current, and both came here as last
  // week's until their deadline. The same fortnight a week apart, below,
  // still does that.
  it("keeps a week opened under six days before the next as this week, beside it", () => {
    expect(shown("2026-10-08T17:00:00Z")).toEqual([301]);
    expect(shown("2026-10-08T20:00:00Z")).toEqual([301]);
  });

  it("drops last week's homework once it is handed in", () => {
    const at = new Date("2026-10-08T17:00:00Z");
    const tree = buildTree(rows, at);
    for (const c of tree[0].courses) for (const m of c.modules) if (m.homework?.number === 201) m.submission = "submitted";
    expect(homeHomework(tree, at).map((e) => e.homework.number)).toEqual([301]);
  });

  /** The same fortnight with week 1 opening a full week before week 2. */
  describe("with the weeks a week apart", () => {
    const apart = { ...rows, weeks: [{ ...weeks[0], unlock_at: "2026-10-01T12:00:00Z" }, weeks[1]] };
    const shownApart = (now: string) => {
      const at = new Date(now);
      return homeHomework(buildTree(apart, at), at).map((e) => e.homework.number).sort();
    };

    it("keeps last week's homework on Home until its deadline once the next week opens", () => {
      expect(shownApart("2026-10-08T17:00:00Z")).toEqual([201, 301]);
    });

    it("lets it go once the deadline passes, to the overdue box", () => {
      expect(shownApart("2026-10-08T20:00:00Z")).toEqual([]);
    });

    it("drops last week's homework once it is handed in", () => {
      const at = new Date("2026-10-08T17:00:00Z");
      const tree = buildTree(apart, at);
      for (const c of tree[0].courses) for (const m of c.modules) if (m.homework?.number === 201) m.submission = "submitted";
      expect(homeHomework(tree, at).map((e) => e.homework.number)).toEqual([301]);
    });
  });
});

/**
 * A class can have a course due a fixed number of days after each item opens
 * rather than with its week (`class_courses.due_days_after_unlock`, 0080):
 * Masjid Al-Aqsa's Umm al-Kitab is due the Thursday after it opens, at the
 * same 13:00 it opened, however the clocks change in between.
 */
describe("scheduledDueAt for a course due days after it opens", () => {
  const weeksByTerm = {
    1: [
      { number: 2, unlock_at: "2026-10-08T12:00:00Z", due_at: "2026-10-11T17:00:00Z" }, // Thu 13:00 BST
      { number: 3, unlock_at: "2026-10-15T12:00:00Z", due_at: "2026-10-18T17:00:00Z" },
      { number: 4, unlock_at: "2026-10-22T12:00:00Z", due_at: "2026-10-25T18:00:00Z" }, // last Thursday on BST
      { number: 5, unlock_at: "2026-10-29T13:00:00Z", due_at: "2026-11-01T18:00:00Z" }, // 13:00 GMT
    ],
  };
  const course = (courseId: string, dueDaysAfterUnlock: number | null) =>
    ({ courseId, key: courseId, label: courseId, termId: 1, position: 1, dueDaysAfterUnlock });
  const s: ClassSchedule = {
    courses: [course("UK", 7), course("GH", null)],
    firstUnlockByTerm: { 1: "2026-10-08T12:00:00Z" },
    weeksByTerm,
  };

  it("is due that many days after the item opens, at the same time of day", () => {
    expect(scheduledDueAt(s, 1, 2, "UK")).toBe("2026-10-15T12:00:00.000Z");
  });

  it("keeps the local time across the clock change", () => {
    // opens Thu 22 Oct 13:00 BST, due Thu 29 Oct 13:00 GMT, not 12:00
    expect(scheduledDueAt(s, 1, 4, "UK")).toBe("2026-10-29T13:00:00.000Z");
  });

  it("leaves every other course due with its week", () => {
    expect(scheduledDueAt(s, 1, 2, "GH")).toBe("2026-10-11T17:00:00.000Z");
  });
});

/**
 * An item met in a term other than its course's (0153): a Term 2 course's
 * video the teacher put in Term 1 week 8. `itemTerms` says which term, and
 * `itemWeeks` is then a week of that term.
 */
describe("an item in another term", () => {
  const weeksByTerm = {
    1: [
      { number: 7, unlock_at: "2026-11-19T13:00:00Z", due_at: "2026-11-22T18:00:00Z" },
      { number: 8, unlock_at: "2026-11-26T13:00:00Z", due_at: "2026-11-29T18:00:00Z" },
    ],
    2: [
      { number: 1, unlock_at: "2027-01-07T13:00:00Z", due_at: "2027-01-10T18:00:00Z" },
      { number: 2, unlock_at: "2027-01-14T13:00:00Z", due_at: "2027-01-17T18:00:00Z" },
      { number: 3, unlock_at: "2027-01-21T13:00:00Z", due_at: "2027-01-24T18:00:00Z" },
    ],
  };
  const moved: ClassSchedule = {
    courses: [{ courseId: "SF", key: "sifaat", label: "Ṣifāt", termId: 2, position: 1 }],
    firstUnlockByTerm: { 1: "2026-10-01T12:00:00Z", 2: "2027-01-07T13:00:00Z" },
    weeksByTerm,
    itemWeeks: { SF: { 3: 8 } },
    itemTerms: { SF: { 3: 1 } },
  };

  it("is the item's own term, else the course's", () => {
    expect(classItemTerm(moved, 2, 3, "SF")).toBe(1);
    expect(classItemTerm(moved, 2, 2, "SF")).toBe(2);
    expect(classItemTerm(moved, 2, 3, "XX")).toBe(2);
    expect(classItemTerm(moved, 2, 3)).toBe(2);
    expect(classItemTerm({ ...moved, itemTerms: { SF: { 1: 3 } } }, 2, 0, "SF")).toBe(3); // greatest(ordinal, 1)
  });

  it("opens and is due with that term's week, called with the course's term", () => {
    expect(scheduledUnlockAt(moved, 2, 3, "SF")).toBe("2026-11-26T13:00:00.000Z");
    expect(scheduledDueAt(moved, 2, 3, "SF")).toBe("2026-11-29T18:00:00.000Z");
    // the rest of the course stays on its own term
    expect(scheduledUnlockAt(moved, 2, 2, "SF")).toBe("2027-01-14T13:00:00.000Z");
  });

  it("follows the class default from that week", () => {
    const ruled: ClassSchedule = { ...moved, rule: { open: { weekday: 5, time: "18:00" }, due: { weekday: 4, time: "20:15", weeksAfter: 0 } } };
    // week 8 of Term 1 is due Sun 29 Nov; the Friday 18:00 after Sun 22 Nov is Fri 27 Nov
    expect(scheduledUnlockAt(ruled, 2, 3, "SF")).toBe("2026-11-27T18:00:00.000Z");
    expect(defaultUnlockAt(ruled, 2, 3, "SF")).toBe("2026-11-27T18:00:00.000Z");
    // the first Thursday 20:15 after it
    expect(scheduledDueAt(ruled, 2, 3, "SF")).toBe("2026-12-03T20:15:00.000Z");
  });

  it("runs on a week at a time past that term's last week", () => {
    const late: ClassSchedule = { ...moved, itemWeeks: { SF: { 3: 10 } } };
    expect(scheduledUnlockAt(late, 2, 3, "SF")).toBe("2026-12-10T13:00:00.000Z");
    expect(scheduledDueAt(late, 2, 3, "SF")).toBe("2026-12-13T18:00:00.000Z");
  });

  it("counts from that term's first week without the weeks", () => {
    const legacy: ClassSchedule = { ...moved, weeksByTerm: undefined };
    expect(scheduledUnlockAt(legacy, 2, 3, "SF")).toBe("2026-11-19T12:00:00.000Z");
  });

  it("dates its homework by that week", () => {
    const row: HomeworkRow = {
      id: "h", week_id: "w23", course_id: "SF", ordinal: 3, number: 13, series: "tajweed",
      title: "x", total_marks: 10, due_at: "2027-01-24T18:00:00Z", is_graded: true,
    };
    expect(withClassDeadlines([row], moved)[0].due_at).toBe("2026-11-29T18:00:00.000Z");
  });

  describe("buildTree", () => {
    const terms: TermRow[] = [
      { id: 1, starts_on: "2026-10-01", ends_on: "2026-12-10", exam_max: 89 },
      { id: 2, starts_on: "2027-01-04", ends_on: "2027-03-25", exam_max: 93 },
      { id: 3, starts_on: "2027-04-12", ends_on: "2027-06-24", exam_max: 98 },
    ];
    const weeks: WeekRow[] = weeksByTerm[2].map((w) => ({ id: `w2${w.number}`, term_id: 2, ...w }));
    const lessons: LessonRow[] = [1, 2, 3].map((k) => ({
      id: `s${k}`, week_id: `w2${k}`, course_id: "SF", ordinal: k, series: "tajweed",
      title: `S${k}`, youtube_id: "x", position: 1,
    }));
    const rows = { terms, weeks, lessons, homeworks: [] };
    const NOW = new Date("2026-11-27T12:00:00Z");

    it("keeps the module in its course, under the course's term, and says which term it is met in", () => {
      const tree = buildTree(rows, NOW, moved);
      expect(tree.find((t) => t.id === 1)!.courses).toEqual([]);
      const sf = tree.find((t) => t.id === 2)!.courses[0];
      expect(sf.modules.map((m) => [m.lessons[0].id, m.termId, m.weekNumber, m.unlocked])).toEqual([
        ["s3", 1, 8, true],
        ["s1", undefined, 1, false],
        ["s2", undefined, 2, false],
      ]);
      expect(sf.modules[0].unlockAt).toBe("2026-11-26T13:00:00.000Z");
      expect("termId" in sf.modules[1]).toBe(false);
    });

    it("sorts by the term it is met in before the week", () => {
      // item 1 put in Term 3 week 2: after the course's own Term 2 weeks
      const later: ClassSchedule = {
        ...moved, itemWeeks: { SF: { 1: 2 } }, itemTerms: { SF: { 1: 3 } },
        weeksByTerm: { ...weeksByTerm, 3: [{ number: 2, unlock_at: "2027-04-22T12:00:00Z", due_at: "2027-04-25T17:00:00Z" }] },
      };
      const sf = buildTree(rows, NOW, later).find((t) => t.id === 2)!.courses[0];
      expect(sf.modules.map((m) => [m.lessons[0].id, m.termId ?? 2, m.weekNumber])).toEqual([
        ["s2", 2, 2],
        ["s3", 2, 3],
        ["s1", 3, 2],
      ]);
    });
  });
});

describe("currentModules, a week's openings together", () => {
  const mod = (key: string, unlockAt: string, held = false): Module => ({
    key, weekId: key, weekNumber: 1, unlockAt, unlocked: !held, held, title: key,
    lessons: [], homework: null, watched: false, submission: null, redo: null, actionable: true, done: false,
  });
  const tree = (...modules: Module[]): Term[] => [{
    id: 1, startsOn: "2026-10-01", endsOn: "2027-07-01", examMax: 89, isCurrent: true,
    courses: [{
      termId: 1, series: "c", label: "c", blurb: "", modules, moduleCount: modules.length, unlockedCount: 0,
      actionableCount: 0, doneCount: 0, hasHomework: false, opensAt: null, nextModule: null,
    }],
    moduleCount: modules.length, actionableCount: 0, doneCount: 0, weekCount: 0, lockedWeeks: [],
  }];
  const keys = (t: Term[], now: string) => currentModules(t, new Date(now)).map((m) => m.key);

  it("is only the latest week when weeks open seven days apart", () => {
    const t = tree(
      mod("w1a", "2026-11-12T13:00:00Z"),
      mod("w2a", "2026-11-19T13:00:00Z"), mod("w2b", "2026-11-19T13:00:00Z"),
      mod("w3a", "2026-11-26T13:00:00Z"),
    );
    expect(keys(t, "2026-11-22T12:00:00Z")).toEqual(["w2a", "w2b"]);
  });

  it("is only the latest week across the spring change, seven days less an hour apart", () => {
    // Thu 25 Mar 13:00 GMT, then Thu 1 Apr 13:00 BST
    const t = tree(mod("before", "2027-03-25T13:00:00Z"), mod("after", "2027-04-01T12:00:00Z"));
    expect(keys(t, "2027-04-02T12:00:00Z")).toEqual(["after"]);
  });

  it("keeps an item opened by hand a couple of days either side of the week's batch with it", () => {
    const t = tree(
      mod("last", "2026-11-12T13:00:00Z"),
      mod("early", "2026-11-17T19:00:00Z"), // Tuesday evening, by hand
      mod("batch", "2026-11-19T13:00:00Z"),
      mod("late", "2026-11-21T13:00:00Z"), // Saturday, by hand
    );
    expect(keys(t, "2026-11-22T12:00:00Z")).toEqual(["early", "batch", "late"]);
    // before the late one opens, the early one and the batch
    expect(keys(t, "2026-11-20T12:00:00Z")).toEqual(["early", "batch"]);
  });

  it("leaves held modules out, and does not count one as the latest opening", () => {
    const t = tree(mod("batch", "2026-11-13T13:00:00Z"), mod("held", "2026-11-21T13:00:00Z", true));
    expect(keys(t, "2026-11-22T12:00:00Z")).toEqual(["batch"]);
  });

  it("falls back to the earliest unlocked instant only, before anything opens", () => {
    const t = tree(mod("a", "2027-01-07T13:00:00Z"), mod("b", "2027-01-09T13:00:00Z"));
    expect(keys(t, "2026-09-01T12:00:00Z")).toEqual(["a"]);
  });
});
