-- Online exam sittings.
--
-- A sitting is a frozen copy of one Exam Builder paper, put online by a
-- teacher for students who cannot sit it in the room. Each candidate is one
-- student with a private link (/sit/<token>) and no account. The page records
-- what happens in every answer box (exam_sitting_events) so the teacher can
-- weigh AI use or copying.
--
-- Students never touch these tables: the public route resolves the token on
-- the server and writes with the service role. So there is no anon access at
-- all, and the only policies are the teacher's own.
--
-- A sitting is its creator's alone. It holds students' answers, which is a
-- different thing from a shared draft paper.

create table if not exists exam_sittings (
  id          uuid primary key default gen_random_uuid(),
  -- The paper can be deleted afterwards; the answers must not go with it.
  paper_id    uuid references exam_papers(id) on delete set null,
  created_by  uuid not null references profiles(id),
  title       text not null,
  -- { paper, sections, items } WITH the answers. Never sent to a student:
  -- lib/exam-sitting/snapshot.ts studentPaper() is the only way out.
  snapshot    jsonb not null,
  -- null = not scheduled yet, which is locked.
  opens_at    timestamptz,
  -- Set = closed, whatever opens_at says.
  closed_at   timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists exam_sittings_owner on exam_sittings (created_by, created_at desc);

create table if not exists exam_sitting_candidates (
  id            uuid primary key default gen_random_uuid(),
  sitting_id    uuid not null references exam_sittings(id) on delete cascade,
  name          text not null check (char_length(name) between 1 and 80),
  -- 32 random bytes, base64url. The link is the student's whole identity.
  token         text not null unique check (char_length(token) = 43),
  started_at    timestamptz,
  submitted_at  timestamptz,
  last_seen_at  timestamptz,
  -- { [itemId]: { "text": "…" } | { "choices": [0, 2] } }
  answers       jsonb not null default '{}'::jsonb,
  user_agent    text,
  created_at    timestamptz not null default now()
);
create index if not exists exam_sitting_candidates_sitting on exam_sitting_candidates (sitting_id, created_at);

create table if not exists exam_sitting_events (
  id            bigint generated always as identity primary key,
  candidate_id  uuid not null references exam_sitting_candidates(id) on delete cascade,
  -- Counts up per candidate in the browser. Unique, so a retried batch is harmless.
  seq           integer not null check (seq >= 1),
  -- null = about the page, not one answer (left the tab, started, handed in).
  item_id       uuid,
  type          text not null,
  data          jsonb not null default '{}'::jsonb,
  -- The student's clock. received_at is ours.
  client_at     timestamptz not null,
  received_at   timestamptz not null default now(),
  unique (candidate_id, seq)
);

-- ── row level security ─────────────────────────────────────────────────────
alter table exam_sittings           enable row level security;
alter table exam_sitting_candidates enable row level security;
alter table exam_sitting_events     enable row level security;
revoke all on exam_sittings, exam_sitting_candidates, exam_sitting_events from anon;

create or replace function public.owns_exam_sitting(p_sitting uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_teacher() and exists (
    select 1 from exam_sittings s
     where s.id = p_sitting and s.created_by = public.acting_id()
  );
$$;
revoke all on function public.owns_exam_sitting(uuid) from public;
grant execute on function public.owns_exam_sitting(uuid) to authenticated;

create or replace function public.owns_exam_candidate(p_candidate uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from exam_sitting_candidates c
     where c.id = p_candidate and public.owns_exam_sitting(c.sitting_id)
  );
$$;
revoke all on function public.owns_exam_candidate(uuid) from public;
grant execute on function public.owns_exam_candidate(uuid) to authenticated;

drop policy if exists t_exam_sittings_read on exam_sittings;
create policy t_exam_sittings_read on exam_sittings for select
  using (is_teacher() and created_by = public.acting_id());
drop policy if exists t_exam_sittings_insert on exam_sittings;
create policy t_exam_sittings_insert on exam_sittings for insert
  with check (is_teacher() and created_by = public.acting_id());
drop policy if exists t_exam_sittings_update on exam_sittings;
create policy t_exam_sittings_update on exam_sittings for update
  using (is_teacher() and created_by = public.acting_id())
  with check (is_teacher() and created_by = public.acting_id());
drop policy if exists t_exam_sittings_delete on exam_sittings;
create policy t_exam_sittings_delete on exam_sittings for delete
  using (is_teacher() and created_by = public.acting_id());

drop policy if exists t_exam_sitting_candidates on exam_sitting_candidates;
create policy t_exam_sitting_candidates on exam_sitting_candidates for all
  using (public.owns_exam_sitting(sitting_id))
  with check (public.owns_exam_sitting(sitting_id));

-- The record is read, never edited: no insert, update or delete for anyone
-- but the service role.
drop policy if exists t_exam_sitting_events_read on exam_sitting_events;
create policy t_exam_sitting_events_read on exam_sitting_events for select
  using (public.owns_exam_candidate(candidate_id));
