-- Marks for an online exam, and when the student may see them.
--
-- The teacher marks while the student is still sitting: the practical part is
-- done in person during the exam. Nothing about marks reaches the student's
-- page until the exam is closed and the teacher releases the scores
-- (lib/exam-sitting/marking.ts studentScores()).
--
-- Both tables already belong to the sitting's own teacher alone (0171), and
-- that covers these columns: nothing is granted here to anyone else.

-- { [snapshot item id]: marks awarded }. A practical section that is a table
-- has no items, so its one mark is under the section's own id. Multiple choice
-- is not here: it is marked from the answers each time.
alter table exam_sitting_candidates add column if not exists marks jsonb not null default '{}'::jsonb;

-- null = not released.
alter table exam_sittings add column if not exists released_at timestamptz;

-- Sets or clears (null) one mark in one statement, so two saved close together
-- cannot write back an old copy of each other. Security INVOKER: row level
-- security decides, so for anyone but the sitting's own teacher it changes
-- nothing and returns null.
create or replace function public.exam_sitting_set_mark(p_candidate uuid, p_item text, p_marks numeric) returns uuid
language sql security invoker set search_path = public as $$
  update exam_sitting_candidates
     set marks = case
       when p_marks is null then marks - p_item
       else marks || jsonb_build_object(p_item, p_marks)
     end
   where id = p_candidate
  returning id;
$$;
revoke all on function public.exam_sitting_set_mark(uuid, text, numeric) from public, anon;
grant execute on function public.exam_sitting_set_mark(uuid, text, numeric) to authenticated;
