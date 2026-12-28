-- Salsabeel (Sajeda) takes Term 2 in Masjid Al-Aqsa's order (owner,
-- 2026-12-28): heavy letters 1 (already placed), lām 2, rā 3, hamzatul waṣl 4,
-- two sukoons 5. Al-Aqsa did qalqala and hams in Term 1; Salsabeel has not
-- been given them. No dates of their own: they follow the sisters' calendar,
-- so each is due before that week's Wednesday lesson.
-- added_by is null: set by the programme, not by a teacher on the screen.
insert into class_added_items (class_id, course_id, ordinal, term_id, week_number)
select cl.id, c.id, v.ordinal, 2, v.week
  from classes cl
  join courses c on c.key = 'sifaat_old'
 cross join (values (2, 2), (3, 3), (6, 4), (7, 5)) v(ordinal, week)
 where cl.name = 'Salsabeel'
on conflict (class_id, course_id, ordinal)
  do update set term_id = excluded.term_id, week_number = excluded.week_number;

select cl.name, a.ordinal, w.week_number wk, h.title,
       class_item_unlock_at(cl.id, c.id, a.ordinal) as opens,
       class_item_due_at(cl.id, c.id, a.ordinal) as due,
       class_item_held(cl.id, c.id, a.ordinal) as held
  from class_added_items a
  join classes cl on cl.id = a.class_id
  join courses c on c.id = a.course_id
  join homeworks h on h.course_id = c.id and h.ordinal = a.ordinal
 cross join lateral class_item_week(cl.id, c.id, a.ordinal) w
 where cl.name = 'Salsabeel' and a.term_id = 2 order by 3;
