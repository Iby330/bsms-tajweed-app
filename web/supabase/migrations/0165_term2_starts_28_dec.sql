-- Term 2 starts on Monday 28 December, a week earlier than 4 January (owner,
-- 2026-12-23), and its first work goes live on Thursday 24 December.
--
-- Every Term 2 week moves back seven days, so each keeps its own rhythm:
-- brothers open Thursday 13:00 and are due Monday 14:00, sisters open
-- Wednesday 18:00 and are due Tuesday 18:00. The one exception is the
-- sisters' week 1, which opens with everyone else on the 24th at their usual
-- 18:00 instead of Wednesday the 30th; its deadline is still Tuesday 5 January.
--
-- `ends_on` is untouched: the owner is confirming it. The register's copy of
-- the calendar is TERMS in src/lib/attendance/calendar.ts, changed with this.
-- Absolute dates, so running it again changes nothing.
update terms set starts_on = '2026-12-28' where id = 2;

update weeks
   set unlock_at = (timestamp '2026-12-24 13:00' + (number - 1) * interval '7 days') at time zone 'Europe/London',
       due_at    = (timestamp '2026-12-28 14:00' + (number - 1) * interval '7 days') at time zone 'Europe/London'
 where term_id = 2;

update section_weeks sw
   set unlock_at = (case when w.number = 1 then timestamp '2026-12-24 18:00'
                         else timestamp '2026-12-30 18:00' + (w.number - 1) * interval '7 days' end) at time zone 'Europe/London',
       due_at    = (timestamp '2027-01-05 18:00' + (w.number - 1) * interval '7 days') at time zone 'Europe/London'
  from weeks w
 where w.id = sw.week_id and w.term_id = 2 and sw.section = 'sisters';

select cl.name, c.label, i.n as week,
       class_item_unlock_at(cl.id, cc.course_id, i.n) as opens,
       class_item_due_at(cl.id, cc.course_id, i.n) as due,
       class_item_held(cl.id, cc.course_id, i.n) as held
  from class_courses cc join classes cl on cl.id = cc.class_id join courses c on c.id = cc.course_id
 cross join generate_series(1, 2) i(n)
 where cc.term_id = 2 order by 1, 2, 3;
