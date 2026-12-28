-- One active page per student in an online exam.
--
-- A student's link can be open in two tabs or on two devices. Without a rule,
-- an old page could save over newer answers, and two pages could give the
-- same number to different events, so that the record lost some and stopped
-- matching an honest answer. So each page load names itself, the newest one
-- to ask becomes the active page, and the server takes nothing from any other
-- (lib/exam-sitting/public-rules.ts decideSync).

-- null = no page has claimed the exam yet.
alter table exam_sitting_candidates add column if not exists active_page text;

-- Merges the answers sent over the ones held, in one statement. Reading them
-- first and writing the whole set back would let a slow call undo a newer one.
create or replace function public.exam_sitting_save(p_candidate uuid, p_answers jsonb) returns void
language sql security definer set search_path = public as $$
  update exam_sitting_candidates set answers = answers || p_answers where id = p_candidate;
$$;
-- Only the public route calls it, as the service role, once it has checked the token.
revoke all on function public.exam_sitting_save(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.exam_sitting_save(uuid, jsonb) to service_role;
