-- Masjid Quba takes Term 2 in Masjid Al-Aqsa's order (owner, 2026-12-28):
-- hamzatul waṣl moves from week 6 to 4 and two sukoons from week 7 to 5.
-- Qalqala and hams were covered in Term 1, where the class already has them
-- (week 8). Heavy letters, lām and rā stay in weeks 1 to 3, and the dates are
-- the class's usual ones. Absolute weeks, so running it again changes nothing.
insert into class_course_items (class_id, course_id, ordinal, week_number, term_id)
select cl.id, c.id, v.ordinal, v.week, null
  from classes cl
  join courses c on c.key = 'sifaat_old'
 cross join (values (6, 4), (7, 5)) v(ordinal, week)
 where cl.name = 'Masjid Quba'
on conflict (class_id, course_id, ordinal)
  do update set week_number = excluded.week_number, term_id = excluded.term_id;

select i.o, w.term_id t, w.week_number wk,
       class_item_unlock_at(cl.id, c.id, i.o) as opens, class_item_due_at(cl.id, c.id, i.o) as due
  from classes cl join courses c on c.key = 'sifaat_old'
 cross join generate_series(1, 7) i(o)
 cross join lateral class_item_week(cl.id, c.id, i.o) w
 where cl.name = 'Masjid Quba' order by 2, 3, 1;
