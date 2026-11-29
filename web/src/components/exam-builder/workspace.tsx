"use client";

/**
 * The builder: the paper is the main thing, with its outline on the right
 * and print and finish at the top right. Each question section ends with
 * "Add a question", which opens the step-through drawer (add-drawer.tsx) on
 * the left for that section. The drawer stays open while several are added
 * and remembers, for each section, where it was left. On a phone or tablet
 * the paper fills the screen, the drawer fills it in turn, and the outline
 * opens as a sheet from a button at the bottom.
 *
 * This component owns the paper's state. Every change shows at once, then
 * goes to the server; if the server refuses, the change is undone and the
 * reason shown under the top bar. The actions deliberately revalidate
 * nothing (see lib/exam-builder/actions.ts), so a save never re-renders the
 * route: the state here is seeded once from the server and is the truth on
 * screen from then on, so pictures don't reload and nothing jumps while a
 * teacher is working.
 *
 * A draft (a shared paper, 0155) can be open in two teachers' builders at once:
 * use-paper-pulse names the others in a strip under the top bar, and when
 * someone else changes the paper it is fetched again and swapped in, as soon
 * as this teacher is not mid-change (a save in flight, or an editor open).
 * The same question changed by both: the last save wins.
 *
 * "Write a new question" (in the drawer) opens a dialog; the question goes
 * into the bank and onto the paper (or onto the paper only, when kept out of
 * the bank), and is in the drawer's lists at once under its topic.
 */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { ArrowLeft, Check, Eye, EyeOff, ListTree, Loader2, Lock, LockOpen, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import * as A from "@/lib/exam-builder/actions";
import { updateBankQuestion } from "@/lib/exam-builder/bank-actions";
import { reloadPaper } from "@/lib/exam-builder/live-actions";
import { addBankQuestion, addCustomItem } from "@/lib/exam-builder/new-question-actions";
import { freshView, guessSectionKind, type DrawerView } from "@/lib/exam-builder/drawer";
import { usedLabel } from "@/lib/exam-builder/labels";
import { formatMarks, paperTotal, questionCount as countQuestions } from "@/lib/exam-builder/numbering";
import type { LoadedPaper } from "@/lib/exam-builder/queries";
import type { SnippetWord } from "@/lib/exam-builder/quran-lines";
import type { BankQuestion, Paper, QuestionKind, Result, SectionKind, Topic } from "@/lib/exam-builder/types";
import { AddDrawer } from "./add-drawer";
import { ConfirmDialog } from "./confirm-dialog";
import { ExportMenu } from "./export-menu";
import { useFitPictures } from "./fit-pictures";
import { BankEditor, ItemEditor, mergeBankEdit, type BankEditPatch, type ItemPatch } from "./item-editor";
import { NewQuestionForm, type NewQuestionInput } from "./new-question-form";
import { PaperCanvas } from "./paper-canvas";
import { PaperHeaderForm } from "./paper-header-form";
import { PaperNameField } from "./paper-name-field";
import { StatusChip } from "./paper-list";
import { OutlineStrip, PaperOutline } from "./paper-outline";
import * as L from "./paper-state";
import { usePaperPulse } from "./use-paper-pulse";
import { primeQuranWords } from "./use-quran-words";
import "./exam-builder.css";

type State = L.PaperState;

export function Workspace({
  initial,
  topics,
  questions: initialQuestions,
  profileId,
  quranWords,
}: {
  initial: LoadedPaper;
  topics: Topic[];
  questions: BankQuestion[];
  /** The signed-in teacher: new pictures upload under new/<profileId>/. */
  profileId: string;
  /** The words of the typeset ayahs already on the paper, by snippetKey. */
  quranWords?: Record<string, SnippetWord[]>;
}) {
  // Before the first render, so those ayahs render with the page.
  useState(() => primeQuranWords(quranWords));
  const [state, setStateRaw] = useState<State>(() => ({
    paper: initial.paper, sections: initial.sections, items: initial.items,
  }));
  const ref = useRef(state);
  // Counts this teacher's own changes, so a reload that started before one
  // is thrown away instead of overwriting it.
  const editSeq = useRef(0);
  const setState = useCallback((fn: (s: State) => State) => {
    editSeq.current += 1;
    setStateRaw((s) => {
      const n = fn(s);
      ref.current = n;
      return n;
    });
  }, []);
  const [questions, setQuestions] = useState(initialQuestions);
  // Editing the bank's own question from the drawer. Copies already on the paper do not change.
  const [bankEditing, setBankEditing] = useState<BankQuestion | null>(null);
  const saveBankEdit = async (id: string, patch: BankEditPatch, imageUrls: Record<string, string>) => {
    const res = await updateBankQuestion(id, patch);
    if (res.ok) setQuestions((qs) => qs.map((q) => (q.id === id ? mergeBankEdit(q, patch, imageUrls) : q)));
    return res;
  };
  useFitPictures();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  // Nothing revalidates on save, so a page the router kept from before (the
  // list, reached with the browser's Back button) would show old counts.
  // Leaving after a change refreshes whatever page we land on: one cheap fetch.
  const router = useRouter();
  const changed = useRef(false);
  useEffect(() => {
    if (saved) changed.current = true;
  }, [saved]);
  useEffect(() => () => {
    if (changed.current) router.refresh();
  }, [router]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [headerOpen, setHeaderOpen] = useState(false);
  const [outlineOpen, setOutlineOpen] = useState(false);
  const [showAnswers, setShowAnswers] = useState(false);
  const [flashId, setFlashId] = useState<string | null>(null);
  const [writing, setWriting] = useState<{ sectionId: string; kind: QuestionKind; topic: string } | null>(null);
  const [addingSection, setAddingSection] = useState<SectionKind | null>(null);
  // The "Add a question" drawer: which section it adds to, and, per section,
  // where it was left (kept for the visit, so reopening returns there).
  const [drawer, setDrawer] = useState<{ sectionId: string; resumed: boolean; added: number } | null>(null);
  const [views, setViews] = useState<Record<string, DrawerView>>({});
  const opener = useRef<HTMLElement | null>(null);
  const [publishing, setPublishing] = useState<"publish" | "private" | null>(null);

  // ── another teacher on the paper ──
  const busy = pending || editingId !== null || headerOpen || writing !== null;
  const busyRef = useRef(busy);
  const wantReload = useRef(false);
  const reloading = useRef(false);
  const markSeenRef = useRef<(at: string) => void>(() => {});
  const reload = useCallback(async () => {
    if (reloading.current) return;
    // Mid-change, or mid-drag (use-drag-sort marks the row): not now. The
    // drop's save, or the next pulse, brings it round again.
    if (busyRef.current || document.querySelector("[data-dragging]")) {
      wantReload.current = true;
      return;
    }
    reloading.current = true;
    wantReload.current = false;
    const seq = editSeq.current;
    try {
      const res = await reloadPaper(state.paper.id);
      if (!res.ok || !res.paper) return; // gone: the pulse says so
      if (seq !== editSeq.current || busyRef.current || document.querySelector("[data-dragging]")) {
        wantReload.current = true; // changed here meanwhile: next time
        return;
      }
      const before = ref.current;
      const next = L.adoptRemote(before, res.paper);
      ref.current = next;
      setStateRaw(next);
      markSeenRef.current(res.paper.paper.updated_at);
      if (before.paper.status !== next.paper.status) {
        stampUsed(next.paper.status === "final", next.paper, next.items);
      }
    } catch {
      wantReload.current = true;
    } finally {
      reloading.current = false;
    }
  }, [state.paper.id]);
  const pulse = usePaperPulse({ paperId: state.paper.id, meId: profileId, updatedAt: initial.paper.updated_at, onStale: reload });
  useEffect(() => {
    markSeenRef.current = pulse.markSeen;
  }, [pulse.markSeen]);
  useEffect(() => {
    busyRef.current = busy;
    if (!busy && wantReload.current) void reload();
  }, [busy, reload]);

  const { paper, sections, items } = state;
  const locked = paper.status === "final" || pulse.gone;
  const mine = paper.owner_id === profileId;

  /** Show the change now, send it, undo it if the server says no. */
  const commit = useCallback(
    <T extends object>(apply: (s: State) => State, call: () => Promise<Result<T>>, onOk?: (r: { ok: true } & T) => void) => {
      const before = ref.current;
      setState(apply);
      setError(null);
      startTransition(async () => {
        let res: Result<T>;
        try {
          res = await call();
        } catch {
          res = { ok: false, error: "Couldn't reach the server. Check the connection and try again." };
        }
        if (!res.ok) {
          setState(() => before);
          setError(res.error);
        } else {
          setSaved(true);
          onOk?.(res);
        }
      });
    },
    [setState],
  );

  /** For dialogs: same as commit, but hands the result back so the dialog can show a refusal. */
  const commitAwait = useCallback(
    (apply: (s: State) => State, call: () => Promise<Result>): Promise<Result> =>
      new Promise((resolve) => {
        const before = ref.current;
        setState(apply);
        setError(null);
        startTransition(async () => {
          let res: Result;
          try {
            res = await call();
          } catch {
            res = { ok: false, error: "Couldn't reach the server. Check the connection and try again." };
          }
          if (!res.ok) setState(() => before);
          else setSaved(true);
          resolve(res);
        });
      }),
    [setState],
  );

  const flash = (id: string) => {
    setFlashId(id);
    requestAnimationFrame(() =>
      document.getElementById(`item-${id}`)?.scrollIntoView({ block: "nearest", behavior: "smooth" }),
    );
  };

  /** Open the drawer for a section, where it was left last time if it has been open before. */
  const openAdd = (sectionId: string) => {
    if (locked) return;
    const section = sections.find((x) => x.id === sectionId);
    if (!section || section.kind !== "questions") return;
    if (!drawer) opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const remembered = views[sectionId];
    if (!remembered) {
      const kind = guessSectionKind(section, L.itemsIn(items, sectionId));
      setViews((v) => ({ ...v, [sectionId]: freshView(kind) }));
    }
    setDrawer({
      sectionId,
      resumed: !!remembered && (remembered.place.series !== null || remembered.text.trim() !== ""),
      added: 0,
    });
    setOutlineOpen(false);
    requestAnimationFrame(() =>
      document.querySelector(`[data-add-section="${sectionId}"]`)?.scrollIntoView({ block: "nearest", behavior: "smooth" }),
    );
  };

  const closeAdd = useCallback(() => {
    setDrawer(null);
    const el = opener.current;
    opener.current = null;
    if (el?.isConnected) el.focus({ preventScroll: true });
  }, []);

  /** A change to the open section's view; moving anywhere drops "Opened where you left off". */
  const changeView = (patch: Partial<DrawerView>) => {
    if (!drawer) return;
    const id = drawer.sectionId;
    setViews((v) => ({ ...v, [id]: { ...v[id], ...patch } }));
    if (drawer.resumed) setDrawer((d) => (d ? { ...d, resumed: false } : d));
  };

  const counted = (sectionId: string) =>
    setDrawer((d) => (d && d.sectionId === sectionId ? { ...d, added: d.added + 1 } : d));

  const jump = (sectionId: string | null, fromSheet = false) => {
    const go = () =>
      document.getElementById(sectionId ? `section-${sectionId}` : "paper-front")?.scrollIntoView({ block: "start", behavior: "smooth" });
    if (fromSheet) {
      // Wait for the sheet to close and give the page its scrolling back.
      setOutlineOpen(false);
      setTimeout(go, 320);
    } else go();
  };

  const ops: L.PaperOps = {
    editHeader: () => setHeaderOpen(true),
    renameSection: (id, title) =>
      commit((s) => L.updateSectionLocal(s, id, { title }), () => A.updateSection(id, { title })),
    updatePractical: (id, practical) =>
      commit((s) => L.updateSectionLocal(s, id, { practical }), () => A.updateSection(id, { practical })),
    moveSection: (id, dir) => commit((s) => L.moveSectionLocal(s, id, dir), () => A.moveSection(id, dir)),
    removeSection: (id) => {
      if (drawer?.sectionId === id) closeAdd();
      commit((s) => L.removeSectionLocal(s, id), () => A.removeSection(id));
    },
    addSection: (kind) => {
      setAddingSection(kind);
      commit((s) => s, async () => {
        try {
          return await A.addSection(paper.id, kind);
        } finally {
          setAddingSection(null);
        }
      }, (r) => {
        setState((s) => L.addSectionLocal(s, r.section));
        requestAnimationFrame(() => {
          const el = document.querySelector<HTMLTextAreaElement>(`[data-section-title="${r.section.id}"]`);
          el?.scrollIntoView({ block: "center", behavior: "smooth" });
          el?.select();
        });
      });
    },
    openAdd,
    editItem: (id) => setEditingId(id),
    moveItem: (id, dir) => commit((s) => L.moveItemLocal(s, id, dir), () => A.moveItem(id, dir)),
    placeItem: (id, to) => commit((s) => L.placeItemLocal(s, id, to), () => A.placeItem(id, to)),
    moveItemToSection: (id, sectionId) =>
      commit((s) => L.moveItemToSectionLocal(s, id, sectionId), () => A.moveItemToSection(id, sectionId), () => flash(id)),
    removeItem: (id) => commit((s) => L.removeItemLocal(s, id), () => A.removeItem(id)),
  };

  const addFromBank = (q: BankQuestion, sectionId: string) => {
    const tempId = `temp-${q.id}`;
    const temp: L.Item = {
      id: tempId, paper_id: paper.id, section_id: sectionId, position: 0, bank_question_id: q.id,
      kind: q.kind, prompt: q.prompt, prompt_images: q.prompt_images, prompt_quran: q.prompt_quran,
      options: q.options, select_many: q.select_many, answer: q.answer,
      marks: q.marks && q.marks > 0 ? q.marks : 1, answer_lines: q.kind === "mcq" ? 0 : 2, imageUrls: q.imageUrls,
    };
    commit((s) => L.appendItemLocal(s, temp), () => A.addItemFromBank(paper.id, sectionId, q.id), (r) => {
      setState((s) => L.replaceItemLocal(s, tempId, { ...r.item, imageUrls: q.imageUrls }));
      counted(sectionId);
      flash(r.item.id);
    });
  };

  /** An empty question on the paper, opened straight in the editor. */
  const addBlank = (sectionId: string, kind: QuestionKind) =>
    commit((s) => s, () => A.addBlankItem(paper.id, sectionId, kind), (r) => {
      setState((s) => L.appendItemLocal(s, { ...r.item, imageUrls: {} }));
      counted(sectionId);
      flash(r.item.id);
      setEditingId(r.item.id);
    });

  /** "Write a new question": into the bank and onto the paper, or onto the paper only. */
  const submitNew = async (q: NewQuestionInput, keepOut: boolean, imageUrls: Record<string, string>): Promise<string | void> => {
    const sectionId = writing?.sectionId;
    if (!sectionId) return "Choose a section first.";
    setError(null);
    if (keepOut) {
      const res = await addCustomItem(paper.id, sectionId, q);
      if (!res.ok) return res.error;
      setState((s) => L.appendItemLocal(s, { ...res.item, imageUrls: { ...imageUrls, ...res.imageUrls } }));
      setSaved(true);
      counted(sectionId);
      flash(res.item.id);
      return;
    }
    const res = await addBankQuestion(q, { paperId: paper.id, sectionId });
    if (!res.ok) return res.error;
    const question = res.question;
    setQuestions((qs) => [...qs, question]);
    setSaved(true);
    if (res.item) {
      const item = res.item;
      setState((s) => L.appendItemLocal(s, { ...item, imageUrls: question.imageUrls }));
      counted(sectionId);
      flash(item.id);
    } else if (res.addError) {
      setError(`It's in the bank, but it wasn't put on the paper: ${res.addError}`);
    }
  };

  const saveItem = (id: string, patch: ItemPatch, imageUrls: Record<string, string>) =>
    commitAwait((s) => {
      const was = s.items.find((i) => i.id === id);
      return L.updateItemLocal(s, id, was ? { ...patch, imageUrls: { ...was.imageUrls, ...imageUrls } } : patch);
    }, () => A.updateItem(id, patch));

  const saveHeader = (patch: Partial<Paper>) =>
    commitAwait((s) => L.updatePaperLocal(s, patch), () => A.updatePaper(paper.id, patch));

  /** The paper's name, from the field in the top bar. Allowed on a final paper too. */
  const saveName = (name: string) =>
    commitAwait((s) => L.updatePaperLocal(s, { name }), () => A.updatePaper(paper.id, { name }));

  /** Keep the bank's "used in" chips honest without a reload. */
  function stampUsed(final: boolean, p: Paper, onIt: L.Item[]) {
    const label = usedLabel(p.code, p.season);
    const onPaper = new Set(onIt.flatMap((i) => (i.bank_question_id ? [i.bank_question_id] : [])));
    setQuestions((qs) =>
      qs.map((q) => {
        if (!onPaper.has(q.id)) return q;
        const has = q.used_in.includes(label);
        if (final && !has) return { ...q, used_in: [...q.used_in, label] };
        if (!final && has) return { ...q, used_in: q.used_in.filter((u) => u !== label) };
        return q;
      }),
    );
  }

  const setFinal = async (final: boolean): Promise<string | void> => {
    if (final) closeAdd();
    const res = await commitAwait(
      (s) => L.updatePaperLocal(s, { status: final ? "final" : "draft" }),
      () => A.setPaperFinal(paper.id, final),
    );
    if (!res.ok) return res.error;
    stampUsed(final, paper, items);
  };

  const setShared = async (shared: boolean): Promise<string | void> => {
    const res = await commitAwait(
      (s) => L.updatePaperLocal(s, { shared }),
      () => A.setPaperShared(paper.id, shared),
    );
    if (!res.ok) return res.error;
  };

  const ordered = L.orderedSections(sections);
  const total = paperTotal(ordered, items);
  // Every question on the paper, bank or not; a question still being saved is not counted yet, nor a
  // recitation practical's ayat (they are marks, as the hifdh table is).
  const questionCount = countQuestions(ordered, items.filter((i) => !i.id.startsWith("temp-")));
  const addedIds = useMemo(
    () => new Set(items.flatMap((i) => (i.bank_question_id ? [i.bank_question_id] : []))),
    [items],
  );
  const marklessIds = useMemo(() => new Set(questions.filter((q) => q.marks == null).map((q) => q.id)), [questions]);
  const editing = editingId ? items.find((i) => i.id === editingId) ?? null : null;
  const target = drawer ? ordered.find((x) => x.id === drawer.sectionId) ?? null : null;
  const targetView = target ? views[target.id] : undefined;
  const outline = {
    sections: ordered, items, marklessIds, targetId: target?.id ?? null, locked,
    onAdd: openAdd,
  };

  const status = pending ? (
    <span className="inline-flex items-center gap-1.5"><Loader2 className="size-3.5 animate-spin" aria-hidden /> Saving…</span>
  ) : error ? null : saved ? (
    <span className="inline-flex items-center gap-1.5"><Check className="size-3.5 text-ok" aria-hidden /> Saved</span>
  ) : null;

  return (
    <div className="exam-ws pb-24 lg:pb-10" data-drawer={target ? "open" : undefined}>
      {/* top bar */}
      <div className="sticky top-[var(--chrome-top,0px)] z-30 -mx-[var(--gutter)] border-b border-line bg-background/95 px-[var(--gutter)] backdrop-blur supports-backdrop-filter:bg-background/80 lg:top-0">
        <div className="flex min-h-14 items-center gap-3 py-2">
          <Link href="/teacher/exam-builder" className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none" aria-label="Back to your papers" title="Back to your papers">
            <ArrowLeft className="size-4" aria-hidden />
          </Link>
          <div className="min-w-0 flex-1">
            <div className="flex min-w-0 items-center gap-2">
              {/* The teacher's own name for the paper, renamed in place; the printed title is below. */}
              <h1 className="min-w-0">
                <PaperNameField name={paper.name} onSave={saveName} inputClassName="text-base sm:text-lg" />
              </h1>
              <StatusChip final={paper.status === "final"} shared={paper.shared} className="shrink-0" />
            </div>
            <p className="flex flex-wrap items-center gap-x-3 text-xs text-muted-foreground" aria-live="polite">
              <span className="min-w-0 truncate" title="The title printed on the paper">{paper.title}</span>
              <span className="font-mono tracking-[0.08em] uppercase">{paper.code} · {paper.season}</span>
              <span><b className="font-semibold text-foreground tabular-nums">{questionCount}</b> {questionCount === 1 ? "question" : "questions"}</span>
              <span><b className="font-semibold text-foreground tabular-nums">{formatMarks(total)}</b> marks</span>
              {status}
            </p>
          </div>
          <Button
            variant="ghost"
            size="sm"
            className="max-md:hidden"
            onClick={() => setShowAnswers((v) => !v)}
            aria-pressed={showAnswers}
          >
            {showAnswers ? <EyeOff aria-hidden /> : <Eye aria-hidden />} {showAnswers ? "Hide answers" : "Show answers"}
          </Button>
          {!paper.shared && !pulse.gone && (
            <Button variant="outline" size="lg" onClick={() => setPublishing("publish")} title="Let every teacher see and work on this paper">
              <Users aria-hidden /> <span className="max-sm:hidden">Share as draft</span>
            </Button>
          )}
          <ExportMenu
            paper={paper}
            bankCount={addedIds.size}
            onSetFinal={setFinal}
            onMakePrivate={paper.shared && mine ? () => setPublishing("private") : undefined}
          />
        </div>
        {error && <p className="pb-2 text-xs text-danger" role="alert">{error}</p>}
      </div>

      {pulse.gone ? (
        <div className="mt-4 rounded-lg bg-danger/15 px-4 py-3 text-sm font-medium text-danger" role="alert">
          This paper has been deleted, or made private by the teacher who made it. Nothing more can be saved here.{" "}
          <Link href="/teacher/exam-builder" className="underline underline-offset-4">Back to the papers</Link>
        </div>
      ) : pulse.others.length > 0 && (
        <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg bg-brand/15 px-4 py-3 text-sm" role="status">
          <span className="inline-flex items-center gap-2 font-medium text-brand">
            <Users className="size-4" aria-hidden /> {names(pulse.others.map((o) => o.name))}{" "}
            {pulse.others.length === 1 ? "is" : "are"} also on this paper.
          </span>
          <span className="text-muted-foreground">
            Their changes show here within a few seconds. If you both change the same question, the last save counts.
          </span>
        </div>
      )}

      {paper.status === "final" && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg bg-ok/15 px-4 py-3 text-sm">
          <span className="inline-flex items-center gap-2 font-medium text-ok">
            <Lock className="size-4" aria-hidden /> This paper is final. Its bank questions are stamped {usedLabel(paper.code, paper.season)}.
          </span>
          <span className="text-muted-foreground">Reopen it from Print &amp; finish to make changes.</span>
        </div>
      )}

      <div className="exam-cols mt-4">
        <div className="@container/paper min-w-0">
          <div className="mb-3 flex items-center justify-end md:hidden">
            <Button variant="ghost" size="sm" onClick={() => setShowAnswers((v) => !v)} aria-pressed={showAnswers}>
              {showAnswers ? <EyeOff aria-hidden /> : <Eye aria-hidden />} {showAnswers ? "Hide answers" : "Show answers"}
            </Button>
          </div>
          <PaperCanvas
            paper={paper}
            sections={sections}
            items={items}
            ops={ops}
            locked={locked}
            showAnswers={showAnswers}
            flashId={flashId}
            addingSection={addingSection}
            targetId={target?.id ?? null}
          />
          {paper.status === "final" && !pulse.gone && (
            <div className="mt-6 flex justify-center">
              <Button variant="outline" onClick={() => setFinal(false).then((e) => { if (e) setError(e); })}>
                <LockOpen aria-hidden /> Reopen for editing
              </Button>
            </div>
          )}
        </div>

        {/* desktop: the outline on the right, thin while the drawer needs the room */}
        <aside className="exam-outline max-lg:hidden" aria-label="Outline">
          <div className="exam-outline-full">
            <PaperOutline {...outline} onJump={(id) => jump(id)} />
          </div>
          <div className="exam-outline-strip">
            <OutlineStrip sections={ordered} items={items} targetId={target?.id ?? null} onJump={(id) => jump(id)} />
          </div>
        </aside>
      </div>

      {/* phone / tablet: the outline as a sheet from a button within thumb reach */}
      <div className="fixed right-4 bottom-[calc(var(--chrome-bottom,0px)+16px)] z-30 lg:hidden">
        <Button size="lg" className="h-12 rounded-full px-5 shadow-lg" onClick={() => setOutlineOpen(true)}>
          <ListTree aria-hidden /> Outline · {formatMarks(total)} marks
        </Button>
      </div>
      <Dialog open={outlineOpen} onOpenChange={setOutlineOpen}>
        <DialogContent frameClassName="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Outline</DialogTitle>
            <DialogDescription>Tap a section to go to it, or + to add a question to it.</DialogDescription>
          </DialogHeader>
          <PaperOutline {...outline} heading={false} onJump={(id) => jump(id, true)} />
        </DialogContent>
      </Dialog>

      {target && targetView && (
        <AddDrawer
          section={target}
          view={targetView}
          onView={changeView}
          guess={guessSectionKind(target, L.itemsIn(items, target.id))}
          resumed={drawer!.resumed}
          added={drawer!.added}
          topics={topics}
          questions={questions}
          onPaper={addedIds}
          paperMarks={total}
          locked={locked}
          onAdd={(q) => addFromBank(q, target.id)}
          onEdit={setBankEditing}
          onWriteNew={(kind, topic) => setWriting({ sectionId: target.id, kind, topic })}
          onAddBlank={(kind) => addBlank(target.id, kind)}
          onClose={closeAdd}
        />
      )}

      <NewQuestionForm
        open={writing !== null}
        onOpenChange={(o) => { if (!o) setWriting(null); }}
        topics={topics}
        profileId={profileId}
        mode="paper"
        defaultKind={writing?.kind}
        defaultTopic={writing?.topic}
        onSubmit={submitNew}
      />
      <BankEditor
        question={bankEditing} topics={topics} profileId={profileId}
        onOpenChange={(o) => { if (!o) setBankEditing(null); }}
        onSave={saveBankEdit}
      />
      <ItemEditor item={editing} profileId={profileId} onOpenChange={(o) => { if (!o) setEditingId(null); }} onSave={saveItem} />
      <PaperHeaderForm open={headerOpen} onOpenChange={setHeaderOpen} paper={paper} onSave={saveHeader} />

      <ConfirmDialog
        open={publishing === "publish"}
        onOpenChange={(o) => { if (!o) setPublishing(null); }}
        title="Share this paper with the other teachers as a draft?"
        confirmLabel="Share as draft"
        onConfirm={() => setShared(true)}
      >
        <p>
          Every teacher will see <strong className="text-foreground">{paper.title}</strong> on their Exam Builder page and
          can change it, mark it final, reopen it or delete it. Two of you can have it open at once.
        </p>
        <p>{mine ? "You" : "The teacher who made it"} can make it private again later from Print &amp; finish.</p>
      </ConfirmDialog>
      <ConfirmDialog
        open={publishing === "private"}
        onOpenChange={(o) => { if (!o) setPublishing(null); }}
        title="Make this paper private?"
        confirmLabel="Make private"
        onConfirm={() => setShared(false)}
      >
        <p>
          The other teachers will stop seeing it, and anyone who has it open will be told it has gone. Only{" "}
          {mine ? "you" : "the teacher who made it"} can open it then.
        </p>
      </ConfirmDialog>
    </div>
  );
}

/** "Aisha", "Aisha and Bilal", "Aisha, Bilal and Omar". */
function names(list: string[]): string {
  if (list.length <= 1) return list[0] ?? "";
  return `${list.slice(0, -1).join(", ")} and ${list[list.length - 1]}`;
}
