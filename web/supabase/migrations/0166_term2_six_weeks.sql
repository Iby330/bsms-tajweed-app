-- Term 2 is six weeks, so the seven Ṣifāt items have to fit in six (owner,
-- 2026-12-27). For Masjid Al-Haram, Masjid Al-Umawi, Rayyan and Hareer the
-- heaviness of rā joins the heaviness of lām in week 2, and every later item
-- moves a week earlier: qalqala 3, hams 4, hamzatul waṣl 5, two sukoons 6.
-- Weeks 1 and 2's own items (1 and 2) stay where item k = week k puts them.
--
-- The other classes are not touched: each has its own placements. The week
-- rows 7 and 8 stay, because item 7's rows are filed under week 7; the app
-- no longer offers a week that opens once its term is over.
-- Absolute weeks, so running it again changes nothing.
insert into class_course_items (class_id, course_id, ordinal, week_number, term_id)
select cc.class_id, cc.course_id, k, k - 1, null
  from class_courses cc
  join classes cl on cl.id = cc.class_id
  join courses c on c.id = cc.course_id
 cross join generate_series(3, 7) k
 where cc.term_id = 2 and c.key = 'sifaat_old'
   and cl.name in ('Masjid Al-Haram', 'Masjid Al-Umawi', 'Rayyan', 'Hareer')
on conflict (class_id, course_id, ordinal)
  do update set week_number = excluded.week_number, term_id = excluded.term_id;

select cl.name, i.ordinal, w.week_number,
       class_item_unlock_at(cl.id, c.id, i.ordinal) as opens,
       class_item_due_at(cl.id, c.id, i.ordinal) as due
  from classes cl
  join class_courses cc on cc.class_id = cl.id and cc.term_id = 2
  join courses c on c.id = cc.course_id and c.key = 'sifaat_old'
 cross join generate_series(1, 7) i(ordinal)
 cross join lateral class_item_week(cl.id, c.id, i.ordinal) w
 order by 1, 2;
