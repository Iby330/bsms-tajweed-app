-- The sisters' Term 2 week 1 homework is due on Tuesday 29 December, 18:00:
-- before their lesson on Wednesday the 30th, not after it (owner, 2026-12-28).
-- It was Tuesday 5 January. The absolute date makes it safe to run again.
update section_weeks sw
   set due_at = timestamp '2026-12-29 18:00' at time zone 'Europe/London'
  from weeks w
 where w.id = sw.week_id and w.term_id = 2 and w.number = 1 and sw.section = 'sisters';

select cl.name, c.key, h.number,
       class_item_due_at(cl.id, c.id, 1) as due,
       (select count(*) from profiles p where p.class_id = cl.id and p.role = 'student' and p.is_active) as students,
       (select count(*) from submissions s join profiles p on p.id = s.student_id
         where p.class_id = cl.id and s.homework_id = h.id and s.status <> 'draft') as handed_in
  from classes cl
 cross join courses c
  join homeworks h on h.course_id = c.id and h.ordinal = 1
 cross join lateral class_item_week(cl.id, c.id, 1) w
 where cl.section = 'sisters' and w.term_id = 2 and w.week_number = 1
 order by 1, 2;
