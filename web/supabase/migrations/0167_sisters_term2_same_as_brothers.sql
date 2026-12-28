-- The sisters keep the brothers' dates in Term 2 (owner, 2026-12-28), so all
-- six weeks fall inside the term: on their Wednesday calendar week 6 opened on
-- 3 February, after the last lesson. From week 2 a week opens Thursday 13:00
-- and is due Monday 14:00 for both sections.
--
-- Week 1 is left alone: it is already open, and the brothers' deadline for it
-- (Monday 28 December 14:00) had passed when this was applied. The sisters
-- keep theirs, Tuesday 5 January 18:00. Term 3 is untouched.
-- Copied from the shared weeks, so running it again changes nothing.
update section_weeks sw
   set unlock_at = w.unlock_at, due_at = w.due_at
  from weeks w
 where w.id = sw.week_id and w.term_id = 2 and w.number >= 2 and sw.section = 'sisters';

select w.number, sw.unlock_at, sw.due_at
  from section_weeks sw join weeks w on w.id = sw.week_id
 where w.term_id = 2 and sw.section = 'sisters' order by 1;
