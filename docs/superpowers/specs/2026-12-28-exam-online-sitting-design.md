# Online exam sittings: design

Date: 2026-12-28. Branch `feat/exam-online`.

## Why

Two students in the owner's class cannot sit the end-of-term exam in the room. They
need to sit the same Exam Builder paper online. The owner's two fixed requirements:

1. A web link under our own domain, with no app login, that stays locked until a set
   time, then unlocks, and that the teacher can close.
2. A record of what happened in every answer box (typing, pasting, edits), so the
   teacher can judge AI use or cheating.

Everything else is our call. The calls are below.

## The shape

A **sitting** is a frozen copy of one paper, put online by a teacher. A sitting has
**candidates**: each is one student, added by name, with a private unguessable link
`/sit/<token>`. The link is the student's whole identity: no account, no password.

States of a sitting, decided by the server's clock only:

| State | Rule |
|---|---|
| `locked` | `opens_at` is null or in the future |
| `open` | `opens_at <= now()` and `closed_at` is null |
| `closed` | `closed_at` is not null (wins over everything) |

Teacher controls: set or change the opening time (date and time, Europe/London),
Open now (`opens_at = now()`, `closed_at = null`), Close now (`closed_at = now()`),
Reopen (`closed_at = null`).

States of a candidate: `waiting` (never pressed Start), `sitting` (`started_at` set),
`handed_in` (`submitted_at` set). A teacher can let a handed-in candidate back in
(clears `submitted_at`).

## What the student sees at `/sit/<token>`

- Unknown token: the 404 page.
- **Locked:** paper title, "You are sitting this exam as <name>", the opening time in
  words, a live countdown. No question content is sent to the browser. The page asks
  the server every 15 s (and when the countdown hits zero) and moves on by itself.
- **Open, not started:** the paper's notes, a plain statement of what is recorded
  (see Honesty), and a Start button. Still no question content. Start is a POST, so
  a mail scanner opening the link does not start the exam (LEARNINGS 2026-10-03).
- **Open, started:** the paper, section by section, numbered as on the printed paper
  (`numberItems`). MCQ: radio buttons, or checkboxes with "(Select all that apply)"
  when `select_many`. Written: a textarea sized by `answer_lines`, `dir="auto"`,
  spellcheck, autocomplete and autocorrect off. Marks shown as on paper. A sticky bar
  shows the save state ("Saved" / "Saving" / "Not saved, trying again") and a
  Hand in button with a confirm step that says how many questions are unanswered.
- Sections that cannot be done on a screen (the `practical` hifdh table and
  recitation sections, `isRecitationSection`) show their title and the line
  "Your teacher will do this part with you." Their items are not shown.
- **Handed in:** "Your answers are in." Nothing editable.
- **Closed:** "This exam has closed." If they had started: "Your answers were saved."

Answers save themselves: every change is sent within about 2 s, with retry, and a
copy is kept in `localStorage` so a reload or a dropped connection loses nothing.
After a reload the saved answers come back from the server.

### One active page

A link can be open in two tabs or on two devices, but only one page writes. Each page
load makes a random page id and its first call claims the exam with it
(`{ page, claim: true }`), so the newest page load wins. Every later call carries
`page`, and the server takes no answers, events or hand-in from any page that is not
`active_page`. It answers `superseded: true`, and that page stops, drops what it had
not sent, and shows "This exam is open somewhere else" with a button that reloads
(and so claims) it.

- Events are numbered only once the claim is through, from the higher of the server's
  `lastSeq` and this browser's own mark, so two pages never share a number.
- The copy in `localStorage` is used on load only if this browser's mark is at or past
  the `lastSeq` the page was drawn with. Otherwise another device has written since,
  and the server's answers are used. Only the newest tab of a browser keeps the copy.
- Work typed after a hand-in whose reply was lost stays on the device, and is sent if
  the teacher lets the student back in.

### Honesty

The Start screen no longer says what is recorded: the owner asked for the notice to be
removed on 2026-12-29 and tells students before the exam.

We record; we do not block. Paste is not disabled.

## What is recorded

Events, each `{ seq, t (client ms epoch), item (item id or null), type, data }`:

| type | when | data |
|---|---|---|
| `edit` | any `input` on a textarea | `{ pos, del, ins, inputType }`: the diff between the old and new value (common prefix and suffix removed), so the text can be replayed exactly |
| `paste` | `paste` on a textarea | `{ text }` (clipboard plain text, cut to 5,000 chars), `{ len }` full length |
| `copy`, `cut` | on a textarea | `{ text }` selected text, cut to 1,000 chars |
| `drop` | text dropped in | `{ text }` |
| `choice` | MCQ change | `{ choices: number[] }` |
| `focus`, `blur` | a textarea gains or loses focus | `{}` |
| `hidden`, `visible` | `visibilitychange` | `{}` |
| `winblur`, `winfocus` | the window loses or gains focus | `{}` |
| `start`, `handin`, `resume` | start pressed, hand-in, page reloaded mid-exam | `{}` |

`seq` counts up per candidate and survives reloads (the server returns the highest
seq it holds). `(candidate_id, seq)` is unique, so a retried batch is harmless.

## The integrity summary (pure functions, heavily tested)

From a candidate's events and saved answers, per item:

- `typedChars`, `pastedChars`, `pasteCount`, `deletedChars`, `editCount`
- `activeMs`: time between first and last edit, minus gaps over 60 s
- `largestInsert`: the biggest single non-paste insertion (dictation, autofill, drop)
- `replayText`: the text rebuilt from the edits
- `matchesRecord`: `replayText === saved answer`

A period away that ends in a page reload is counted only up to the last event before the
reload, because the record cannot say what happened in the gap.

Per candidate: number of times away (`hidden` or `winblur`), total and longest time
away, and a list of **flags**, each with a plain sentence:

- a paste of 20 characters or more
- a single non-paste insertion of 40 characters or more
- away from the page for 10 s or more at a time
- an answer that does not match its typing record
- an answer with text but no edit events at all

Flags are evidence for a person to weigh, never a verdict. The copy says so.

## More tracking (added 2026-12-28)

Six additions the owner asked for. No migration: `type` is free text and `data` is jsonb.

| type | when | data |
|---|---|---|
| `qcopy` | copy or cut anywhere but an answer box | `{ text }`, cut to 1,000 chars. `item` is the question, or null when the selection is outside one or covers several |
| `view` | the exam opens or is reloaded, and 500 ms after a resize settles, if width, height or `ext` changed | `{ w, h, sw, sh, ext }`: window inner size, screen available size, `screen.isExtended === true` |
| `shot` | screenshot keys, once in 2 s | `{ how }` |
| `print` | `beforeprint` or Ctrl/Cmd+P, once in 2 s | `{}` |

They follow the rules every event does: taken only from the active page of an open,
started exam. All thresholds are in `THRESHOLDS` (`integrity.ts`).

1. **Copying the question.** Flag `qcopy`, one a question, with a count. The review shows
   the copied text under the question, or in the page list when it was not from one
   question. Copying is not blocked.
2. **A hidden word in each written question.** `trapWord(candidateId, itemId)`
   (`trap.ts`) picks one of 60 out-of-place words, and the page carries
   `Use the word "…" once in your answer.` where nobody sees it but a selection takes it
   along. When a written question is copied, the page also puts the sentence on the
   clipboard itself. Flag `trap`: the saved answer has the word on its own in any case, or
   text pasted or dragged into that answer had it. Never on multiple choice, never on a
   printed paper, and the review's "Hidden word" line does not print. The Start screen
   says copying is recorded but does not mention the word, which only works unannounced.
   Changing the word list changes the words of sittings already taken.
3. **Split screen.** Judged only when the screen is 1,024 px wide or more, so phones and
   their keyboards never flag. Flag `narrow`: the window was under 70% of the screen's
   width (the first time only). Flag `screens`: a second screen was connected.
4. **Typing patterns.** Weak evidence, and worded so. Text that appeared 40 characters or
   more at a time (dictation) and undo are not counted as typed.
   - `steady`: 200 or more typed characters, deletions at most 2% of them, no paste.
   - `burst`: a pause of 45 s or more, then 120 or more typed characters with no gap over
     3 s and nothing deleted. One an answer, the longest. The pause starts at the last edit
     to this answer, or its first focus, or later work on another question.
5. **Time and order.** Each question has `firstAt`, `lastAt`, `visits` and `focusMs` (time
   in the box with the page in view, null for multiple choice). The review says when each
   was started and how often the student came back, and lists the order they were answered
   in. Flag `fast`: 80 or more typed characters at over 9 a second of active time.
6. **Screenshot and print keys.** Flags `shot` and `print`, also in the page list.

While a student is still writing, the control room's count leaves out `steady`, `burst`
and `fast` as well as `mismatch` and `no_record`. The review lists flags strongest first:
trap, paste, qcopy, shot and print, narrow and screens, away, big_insert, mismatch and
no_record, fast, burst, steady.

What this cannot see:

- A second device: a phone beside the laptop, or a photo of the screen.
- Browser extensions and assistants that read the page without copying.
- Most screenshots. Phone screenshots and most screenshot tools tell the page nothing,
  and Windows and macOS usually keep their own screenshot keys from it. No `shot` flag
  does not mean no screenshot.
- A second screen in Safari or Firefox, which do not say. In Chrome and Edge it is read
  only when the exam opens and when the window changes size.
- Browser zoom does not count: the window is measured by its outer size, which zooming
  the page does not change.
- The hidden sentence can come into view in a browser's reader view, and find-in-page can
  match it.

IP addresses are not recorded, by the owner's choice.

## What the teacher sees

- Print & finish menu on a paper gains "Put online…": creates a sitting from the
  paper as it stands and opens it.
- `/teacher/exam-builder/online`: my sittings, newest first. Linked from the Exam
  Builder front page.
- `/teacher/exam-builder/online/[sittingId]`: the state with its controls; the
  opening time editor; the candidates (add by name, copy link, remove while they
  have not started, let back in); each candidate's state, last seen, and flag count,
  refreshed every 10 s. While a student is still writing, the count leaves out the two
  flags that compare an answer with its record, as the two are saved separately. "Update from the paper" re-copies the paper, offered only
  while no candidate has started. Delete sitting, with a confirm.
- `/teacher/exam-builder/online/[sittingId]/[candidateId]`: the review. Summary and
  flags at the top. Then each question: the prompt, the student's answer, the mark
  scheme answer (MCQs marked right or wrong, with an MCQ total), the numbers above,
  every paste shown in full, and a replay: a slider over the edit events that
  rebuilds the answer as it was at each moment, with the time of each step.
  Prints cleanly.

## Marks and release (added 2026-12-29)

The practical part is done with the teacher in person while the student is sitting the
exam, so the teacher marks on the live paper and the student sees no sign of it.

- **Entering marks.** On the review page, at any time, the exam included. Every question
  that is not multiple choice has a box: 0 to the question's marks, in halves, empty for
  not marked. The in-person sections are listed there with their boxes, and can be marked
  before the student starts. A practical that is a table has no items, so it has one mark,
  kept under the section's id. Each box saves itself through `exam_sitting_set_mark`
  (0173), which merges one mark in one statement and runs under the teacher's own row
  level security.
- **Multiple choice** is marked from the answers each time, all or nothing. One with no
  correct option on the paper counts as not marked. Multiple choice inside an in-person
  section was never put to the student on the screen, so it is marked by hand.
- **Totals** (`scoreOf` in `marking.ts`) are per section and overall. The control room shows
  each student's total, or how many are left to mark. Questions worth no marks are left out.
- **Release.** `released_at` is set by the teacher, only while the exam is closed. Reopening
  clears it, and the teacher can take the scores back.
- **What the student sees.** Nothing until the exam is closed AND released. Then the closed
  screen shows each section's marks and the total. A section with anything unmarked says
  "Not marked yet", and then there is no total. No question's mark and no answer is shown.
  A student who never started sees no scores.
- **Where that is enforced.** On the server. `candidateByToken()` names its columns and
  leaves out `marks` and `released_at`, so the sync endpoint never holds them.
  `/sit/[token]/page.tsx` alone calls `markingOf()`, which reads no marks before release, and
  `studentScores()`, which is null unless both conditions hold. Saving a mark revalidates
  nothing, and the sync reply does not change on release: the student sees the scores when
  they open or reload the link.

## Data (migrations `0171_exam_sittings.sql`, `0172_exam_sitting_active_page.sql`, `0173_exam_sitting_marks.sql`)

```
exam_sittings
  id uuid pk default gen_random_uuid()
  paper_id uuid references exam_papers(id) on delete set null
  created_by uuid not null references profiles(id)
  title text not null
  snapshot jsonb not null      -- { paper, sections, items } WITH answers. Server only.
  opens_at timestamptz
  closed_at timestamptz
  released_at timestamptz     -- 0173: null = scores not released
  created_at, updated_at timestamptz not null default now()

exam_sitting_candidates
  id uuid pk default gen_random_uuid()
  sitting_id uuid not null references exam_sittings(id) on delete cascade
  name text not null
  token text not null unique   -- 32 random bytes, base64url
  started_at, submitted_at, last_seen_at timestamptz
  answers jsonb not null default '{}'   -- { [itemId]: { text } | { choices: number[] } }
  marks jsonb not null default '{}'     -- 0173: { [itemId]: number }
  active_page text             -- 0172: the page load that may write
  user_agent text
  created_at timestamptz not null default now()

exam_sitting_events
  id bigint generated always as identity pk
  candidate_id uuid not null references exam_sitting_candidates(id) on delete cascade
  seq integer not null
  item_id uuid
  type text not null
  data jsonb not null default '{}'
  client_at timestamptz not null
  received_at timestamptz not null default now()
  unique (candidate_id, seq)
```

RLS on all three; `revoke all … from anon`. A sitting is its creator's alone:
`is_teacher() and created_by = acting_id()` for select, update, delete; insert with
check the same. Candidates: all for the sitting's owner, through a security definer
`owns_exam_sitting(sitting_id)`. Events: select only, for the owner. Students never
touch the tables: the public route uses the service role after resolving the token.
Answers are merged by `exam_sitting_save(p_candidate, p_answers)` (0172, service role
only) in one statement, so calls that overlap cannot write back an old copy.

## Code layout

```
web/src/lib/exam-sitting/
  types.ts        Sitting, Candidate, SitEvent, Answers, Snapshot, StudentPaper, states
  state.ts        sittingState(sitting, now), candidateState(candidate)
  snapshot.ts     buildSnapshot(loadedPaper) ; studentPaper(snapshot): strips answers
  events.ts       diffEdit(prev, next), applyEdit, cleanEvents (server validation), limits
  integrity.ts    summariseItem, summariseCandidate, flags, replayFrames
  token.ts        newToken(), isToken()
  queries.ts      teacher-side loads (supabaseServer, RLS)
  actions.ts      teacher server actions (Result<T> convention)
  public.ts       server-only: candidateByToken, startCandidate, syncCandidate (supabaseAdmin)
web/src/app/sit/[token]/page.tsx            server: picks the screen by state
web/src/app/sit/[token]/sync/route.ts       POST JSON: { page?, claim?, start?, answers?, events?, handIn? } -> { state, candidate, lastSeq, now, superseded? }
web/src/components/exam-sitting/…           sit-* (student) and online-* (teacher) components
web/src/app/teacher/exam-builder/online/…   the three teacher pages
```

`studentPaper()` is the single gate between the snapshot and the browser: it drops
`answer`, every option's `correct`, bank ids, and the items of practical and
recitation sections. It has its own tests. No other code passes snapshot data to
the student page.

`proxy.ts` treats any path under `/sit/` as public. The sync endpoint is a route
handler, not a server action, so it works with `fetch(…, { keepalive: true })` when
the tab is closing and does not break across a deploy.

Server limits on sync: body 256 KB, 400 events per call, answer text 20,000 chars,
unknown item ids dropped, writes refused unless sitting is `open` and the candidate
is `sitting` (events of type `hidden`/`visible`/`winblur`/`winfocus` are still
accepted while open). Pictures are signed with the service role for 6 hours.

## Out of scope

Blocking paste, forcing full screen, webcam, time limits per candidate,
sittings shared between teachers, a scheduled closing time.
