"use client";

/**
 * The control room for one online exam: open and close it, set its opening
 * time, add students and hand out their links, and watch how each is doing.
 *
 * What is on screen is the last answer from `pulseSitting`. It is asked every
 * 10 seconds while the tab is visible, when the teacher comes back to the
 * tab, and straight after every change made here.
 */
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useCallback, useEffect, useId, useRef, useState, useSyncExternalStore, useTransition, type FormEvent, type ReactNode,
} from "react";
import { Check, Copy, Flag, RefreshCw, Trash2, Undo2, UserPlus } from "lucide-react";
import { ConfirmDialog } from "@/components/exam-builder/confirm-dialog";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { Result } from "@/lib/exam-builder/types";
import {
  addCandidate, closeNow, deleteSitting, letBackIn, openNow, pulseSitting, refreshSnapshot, releaseScores,
  removeCandidate, reopen, setOpensAt, withdrawScores,
} from "@/lib/exam-sitting/actions";
import { formatMarks } from "@/lib/exam-builder/numbering";
import { clock, fromLondonFields, londonFields, longDay, roughly, stateSentence } from "@/lib/exam-sitting/format";
import type { LiveCandidate, LiveSitting } from "@/lib/exam-sitting/live";
import { LIMITS } from "@/lib/exam-sitting/types";
import { cn } from "@/lib/utils";
import { CandidatePill, Pill, SittingPill } from "./online-pills";

const EVERY_MS = 10_000;
/** Sitting, but not heard from for this long. */
const QUIET_MS = 60_000;
const NO_NETWORK = "Could not reach the server. Check your connection and try again.";

/** Runs a change and resolves to what went wrong, if anything. */
type Run = (action: () => Promise<Result>) => Promise<string | undefined>;

const noSubscription = () => () => {};
/** "https://…": empty on the server, which cannot know the address the teacher is using. */
const useOrigin = () => useSyncExternalStore(noSubscription, () => window.location.origin, () => "");

export function OnlineSitting({ initial, questions: initialQuestions }: { initial: LiveSitting; questions: number }) {
  const router = useRouter();
  const [live, setLive] = useState(initial);
  const [questions, setQuestions] = useState(initialQuestions);
  /** Why the last check for news failed, until one works. */
  const [lost, setLost] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [asking, setAsking] = useState<"close" | "delete" | "release" | null>(null);
  const [removing, setRemoving] = useState<LiveCandidate | null>(null);
  const [pending, start] = useTransition();
  const id = initial.id;

  const pulse = useCallback(async () => {
    try {
      const res = await pulseSitting(id);
      if (!res.ok) return setLost(res.error);
      setLive(res.live);
      setLost(null);
    } catch {
      setLost(NO_NETWORK);
    }
  }, [id]);

  useEffect(() => {
    let busy = false;
    const tick = async () => {
      if (busy || document.visibilityState !== "visible") return;
      busy = true;
      await pulse();
      busy = false;
    };
    const timer = setInterval(tick, EVERY_MS);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [pulse]);

  const run: Run = async (action) => {
    setError(null);
    setNotice(null);
    try {
      const res = await action();
      if (!res.ok) return res.error;
    } catch {
      return NO_NETWORK;
    }
    await pulse();
  };
  /** The same for a plain button, whose error shows at the top of the page. */
  const press = (action: () => Promise<Result>, done?: string) =>
    start(async () => {
      const wrong = await run(action);
      if (wrong) setError(wrong);
      else if (done) setNotice(done);
    });

  const { state, candidates } = live;
  const started = candidates.filter((c) => c.state !== "waiting").length;
  const unmarked = candidates.filter((c) => c.score && c.score.unmarked > 0).length;
  const canSetTime = state === "locked" || (state === "open" && started === 0);

  return (
    <div className="grid gap-6">
      <div aria-live="polite" className="grid gap-2 empty:hidden">
        {error && <p role="alert" className="rounded-lg bg-danger/15 px-3 py-2 text-sm text-danger">{error}</p>}
        {lost && <p className="rounded-lg bg-warn/15 px-3 py-2 text-sm text-warn">This page may be out of date. {lost}</p>}
        {notice && <p className="rounded-lg bg-ok/15 px-3 py-2 text-sm text-ok">{notice}</p>}
      </div>

      <Panel title="Opening and closing">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <SittingPill state={state} opensAt={null} />
          <p className="font-medium">{stateSentence(live, live.now)}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {state === "locked" && <Button size="lg" disabled={pending} onClick={() => press(() => openNow(id))}>Open now</Button>}
          {state === "open" && <Button size="lg" variant="outline" disabled={pending} onClick={() => setAsking("close")}>Close now</Button>}
          {state === "closed" && <Button size="lg" variant="outline" disabled={pending} onClick={() => press(() => reopen(id))}>Reopen</Button>}
        </div>
        {canSetTime && (
          <OpeningTime key={live.opens_at ?? "none"} opensAt={live.opens_at} open={state === "open"}
            onSave={(iso) => run(() => setOpensAt(id, iso))} />
        )}
      </Panel>

      <Panel title="Students">
        <AddStudent onAdd={(name) => run(() => addCandidate(id, name))} />
        {candidates.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nobody yet. Add each student by name, then send them their own link.</p>
        ) : (
          <ul className="grid gap-px border border-line bg-line">
            {candidates.map((c) => (
              <Student key={c.id} c={c} live={live} questions={questions} busy={pending}
                onLetBackIn={() => press(
                  () => letBackIn(c.id),
                  state === "closed"
                    ? `${c.name} is no longer handed in. The exam is closed, so reopen it for them to carry on.`
                    : `${c.name} can carry on from the same link.`,
                )}
                onRemove={() => setRemoving(c)} />
            ))}
          </ul>
        )}
      </Panel>

      <Panel title="Scores">
        {live.released_at ? (
          <>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <Pill tone="ok">Scores released</Pill>
              <p className="font-medium">Released on {longDay(live.released_at)} at {clock(live.released_at)}.</p>
            </div>
            <p className="text-sm text-muted-foreground">
              Students see their marks for each section when they open or reload their link. Reopening the exam takes the scores back.
            </p>
            <Button variant="outline" size="lg" className="justify-self-start" disabled={pending}
              onClick={() => press(() => withdrawScores(id), "The scores are hidden from students again.")}>
              Take the scores back
            </Button>
          </>
        ) : (
          <>
            <p className="text-sm text-muted-foreground">
              Students cannot see any marks yet.{" "}
              {state === "closed" ? "Release the scores when you are ready." : "Once the exam is closed you can release the scores."}
            </p>
            <Button size="lg" className="justify-self-start" disabled={pending || state !== "closed"} onClick={() => setAsking("release")}>
              Release scores
            </Button>
          </>
        )}
      </Panel>

      <Panel title="The paper">
        {live.paper_id && (
          <div className="grid justify-items-start gap-1.5">
            <Link href={`/teacher/exam-builder/${live.paper_id}`} className="text-sm font-medium text-brand underline-offset-4 hover:underline">
              Open the paper in Exam Builder
            </Link>
          </div>
        )}
        {live.paper_id && started === 0 && (
          <div className="grid justify-items-start gap-1.5">
            <Button variant="outline" size="lg" disabled={pending}
              onClick={() => press(async () => {
                const res = await refreshSnapshot(id);
                if (res.ok) setQuestions(res.questions);
                return res;
              }, "The paper has been copied again.")}>
              <RefreshCw aria-hidden /> Update from the paper
            </Button>
            <p className="text-xs text-muted-foreground">Copies the paper again, so later edits to it are included.</p>
          </div>
        )}
        {started > 0 && (
          <p className="text-sm text-muted-foreground">A student has started, so their copy of the paper no longer changes.</p>
        )}
        <Button variant="destructive" size="lg" className="justify-self-start" disabled={pending} onClick={() => setAsking("delete")}>
          <Trash2 aria-hidden /> Delete this sitting
        </Button>
      </Panel>

      <Panel title="How this works">
        <ul className="grid list-disc gap-1.5 pl-5 text-sm text-muted-foreground">
          <li>Each student opens their own link. They do not need an account.</li>
          <li>The exam stays locked until the opening time, then opens by itself.</li>
          <li>You close it. It does not close by itself.</li>
          <li>Everything they type, paste and delete is recorded, and so is each time they leave the page.</li>
        </ul>
      </Panel>

      <ConfirmDialog open={asking === "close"} onOpenChange={(o) => { if (!o) setAsking(null); }}
        title="Close this exam now?" confirmLabel="Close now" onConfirm={() => run(() => closeNow(id))}>
        <p>Students will not be able to change their answers. You can reopen it later.</p>
      </ConfirmDialog>
      <ConfirmDialog open={asking === "release"} onOpenChange={(o) => { if (!o) setAsking(null); }}
        title="Release the scores?" confirmLabel="Release scores" onConfirm={() => run(() => releaseScores(id))}>
        <p>{releaseWarning(unmarked)}Each student will see their marks for each section on their own link.</p>
      </ConfirmDialog>
      <ConfirmDialog open={removing !== null} onOpenChange={(o) => { if (!o) setRemoving(null); }}
        title={`Remove ${removing?.name ?? "this student"}?`} confirmLabel="Remove" tone="destructive"
        onConfirm={() => (removing ? run(() => removeCandidate(removing.id)) : undefined)}>
        <p>
          Their link will stop working. If you add them again they will need a new one.
          {live.inPerson && " Any marks you have entered for them are deleted too."}
        </p>
      </ConfirmDialog>
      <ConfirmDialog open={asking === "delete"} onOpenChange={(o) => { if (!o) setAsking(null); }}
        title="Delete this sitting?" confirmLabel="Delete sitting" tone="destructive"
        onConfirm={async () => {
          try {
            const res = await deleteSitting(id);
            if (!res.ok) return res.error;
          } catch {
            return NO_NETWORK;
          }
          router.push("/teacher/exam-builder/online");
        }}>
        <p>{whatGoes(candidates.length, started)} The paper in Exam Builder is not touched.</p>
      </ConfirmDialog>
    </div>
  );
}

/** Said before the scores go out. Empty when everything is marked. Exported for tests. */
export function releaseWarning(unmarked: number): string {
  if (unmarked === 0) return "";
  return `${unmarked} ${unmarked === 1 ? "student still has" : "students still have"} unmarked questions. `
    + "Those sections will say Not marked yet, with no overall total. ";
}

/** What deleting takes with it. Exported for tests. */
export function whatGoes(students: number, started: number): string {
  if (students === 0) return "No students have been added to it.";
  const links = students === 1 ? "The student's link will stop working." : `All ${students} students' links will stop working.`;
  if (started === 0) return `Nobody has started. ${links}`;
  return `The answers and records of ${started} ${started === 1 ? "student" : "students"} will be deleted for good. ${links}`;
}

function Panel({ title, children }: { title: string; children: ReactNode }) {
  const heading = useId();
  return (
    <section aria-labelledby={heading} className="grid gap-4 border border-line bg-card p-5">
      <h2 id={heading} className="text-lg font-semibold">{title}</h2>
      {children}
    </section>
  );
}

function OpeningTime({ opensAt, open, onSave }: {
  opensAt: string | null;
  /** Already open, with nobody started: a later time locks it again. */
  open: boolean;
  onSave: (iso: string | null) => Promise<string | undefined>;
}) {
  // An exam that is open has its time behind it, so there is nothing to start from.
  const was = londonFields(open ? null : opensAt);
  const [date, setDate] = useState(was.date);
  const [time, setTime] = useState(was.time);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const field = useId();
  const save = (iso: string | null) => start(async () => setError((await onSave(iso)) ?? null));
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const iso = fromLondonFields(date, time);
    if (iso) save(iso);
    else setError("Choose a date and a time.");
  };
  return (
    <form onSubmit={submit} className="grid gap-2 border-t border-line pt-4">
      <div className="flex flex-wrap items-end gap-3">
        <div className="grid gap-1">
          <label htmlFor={`${field}-date`} className="text-sm font-medium">Opening date</label>
          <Input id={`${field}-date`} type="date" className="h-9 w-44" value={date} onChange={(e) => setDate(e.target.value)} />
        </div>
        <div className="grid gap-1">
          <label htmlFor={`${field}-time`} className="text-sm font-medium">Time</label>
          <Input id={`${field}-time`} type="time" className="h-9 w-32" value={time} onChange={(e) => setTime(e.target.value)} />
        </div>
        <Button type="submit" variant="outline" size="lg" disabled={pending}>{pending ? "Saving…" : "Save"}</Button>
        {opensAt && !open && (
          <Button type="button" variant="ghost" size="lg" disabled={pending} onClick={() => save(null)}>Clear the time</Button>
        )}
      </div>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      <p className="text-xs text-muted-foreground">
        UK time, wherever you are.{open && " Nobody has started, so setting a later time locks the exam again."}
      </p>
    </form>
  );
}

function AddStudent({ onAdd }: { onAdd: (name: string) => Promise<string | undefined> }) {
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const field = useId();
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (pending) return;
    start(async () => {
      const wrong = await onAdd(name);
      setError(wrong ?? null);
      if (!wrong) setName("");
    });
  };
  return (
    <form onSubmit={submit} className="grid gap-1">
      <label htmlFor={field} className="text-sm font-medium">Student&apos;s name</label>
      <div className="flex gap-2">
        <Input id={field} className="h-9 max-w-sm" value={name} maxLength={LIMITS.nameChars} autoComplete="off"
          onChange={(e) => setName(e.target.value)} />
        <Button type="submit" size="lg" disabled={pending}><UserPlus aria-hidden /> {pending ? "Adding…" : "Add"}</Button>
      </div>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
    </form>
  );
}

function Student({ c, live, questions, busy, onLetBackIn, onRemove }: {
  c: LiveCandidate;
  live: LiveSitting;
  questions: number;
  busy: boolean;
  onLetBackIn: () => void;
  onRemove: () => void;
}) {
  const review = `/teacher/exam-builder/online/${live.id}/${c.id}`;
  const quietFor = c.last_seen_at ? Math.max(0, live.now - Date.parse(c.last_seen_at)) : null;
  const noContact = live.state === "open" && c.state === "sitting" && quietFor !== null && quietFor >= QUIET_MS;
  return (
    <li className="grid gap-3 bg-card p-4">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <h3 className="min-w-0 font-semibold break-words" dir="auto">{c.name}</h3>
        <CandidatePill state={c.state} />
        {noContact && <Pill tone="warn">No contact for {roughly(quietFor)}</Pill>}
      </div>
      {c.state !== "waiting" && (
        <dl className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted-foreground">
          <Fact label="Started">{c.started_at && clock(c.started_at)}</Fact>
          {c.submitted_at && <Fact label="Handed in">{clock(c.submitted_at)}</Fact>}
          {!noContact && quietFor !== null && <Fact label="Last seen">{roughly(quietFor)} ago</Fact>}
          <Fact label="Answered">{c.answered} of {questions}</Fact>
          <Fact label="Flags">
            {c.flagCount > 0
              ? <span className="inline-flex items-center gap-1 text-warn"><Flag className="size-3.5" aria-hidden />{c.flagCount}</span>
              : "None"}
          </Fact>
          {c.score && (
            <Fact label="Marks">
              {c.score.unmarked > 0 ? `${c.score.unmarked} to mark` : `${formatMarks(c.score.awarded)} / ${formatMarks(c.score.available)}`}
            </Fact>
          )}
        </dl>
      )}
      <StudentLink name={c.name} token={c.token} />
      <div className="flex flex-wrap gap-2 empty:hidden">
        {(c.state !== "waiting" || live.inPerson) && (
          <Link href={review} className={buttonVariants({ variant: "outline", size: "lg" })}>
            {c.state === "waiting" ? "Enter marks" : "Answers and marks"}<span className="sr-only"> for {c.name}</span>
          </Link>
        )}
        {c.state === "handed_in" && (
          <Button variant="ghost" size="lg" disabled={busy} onClick={onLetBackIn}>
            <Undo2 aria-hidden /> Let back in<span className="sr-only">: {c.name}</span>
          </Button>
        )}
        {c.state === "waiting" && (
          <Button variant="ghost" size="lg" className="text-muted-foreground hover:text-danger" disabled={busy} onClick={onRemove}>
            <Trash2 aria-hidden /> Remove<span className="sr-only"> {c.name}</span>
          </Button>
        )}
      </div>
    </li>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex gap-1.5">
      <dt>{label}</dt>
      <dd className="font-semibold text-foreground tabular-nums">{children}</dd>
    </div>
  );
}

function StudentLink({ name, token }: { name: string; token: string }) {
  const url = `${useOrigin()}/sit/${token}`;
  const box = useRef<HTMLInputElement>(null);
  const [copied, setCopied] = useState<"yes" | "no" | null>(null);
  useEffect(() => {
    if (copied !== "yes") return;
    const timer = setTimeout(() => setCopied(null), 2500);
    return () => clearTimeout(timer);
  }, [copied]);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied("yes");
    } catch {
      // Not allowed here: leave it selected, ready to copy by hand.
      box.current?.select();
      setCopied("no");
    }
  };
  return (
    <div className="grid gap-1">
      <div className="flex gap-2">
        <Input ref={box} readOnly value={url} aria-label={`Link for ${name}`} className="h-9 max-w-lg font-mono text-xs md:text-xs"
          onFocus={(e) => e.currentTarget.select()} />
        <Button variant="outline" size="lg" onClick={copy} className={cn(copied === "yes" && "text-ok")}>
          {copied === "yes" ? <Check aria-hidden /> : <Copy aria-hidden />} {copied === "yes" ? "Copied" : "Copy link"}
          <span className="sr-only"> for {name}</span>
        </Button>
      </div>
      <p className="text-xs text-muted-foreground" aria-live="polite">
        {copied === "no"
          ? "The link could not be copied for you. It is selected, so copy it by hand."
          : `This link is for ${name} only. Anyone who has it can sit as them.`}
      </p>
    </div>
  );
}
