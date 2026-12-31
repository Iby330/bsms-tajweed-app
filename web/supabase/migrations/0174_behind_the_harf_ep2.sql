-- Behind the Harf episode 2, al-jawf and al-ḥalq (owner, 2026-12-31). Its
-- video is the second one in the team's playlist PLXSUC9wrTaKw. On the day
-- this was written YouTube had it as Private, which no page can embed: it
-- plays here once the team sets it to Unlisted or Public, with no change
-- needed on this side.
--
-- Held for both classes before the lesson exists, as 0162 did for episode 1:
-- left alone, item 2 opens with week 2, and the owner wants each class's
-- teacher to place every episode. The hold covers homework 402 (0175) too,
-- which is this course's item 2.
insert into class_item_dates (class_id, course_id, ordinal, held)
select cc.class_id, cc.course_id, 2, true
  from class_courses cc join courses c on c.id = cc.course_id
 where c.key = 'behind_the_harf'
   and not exists (select 1 from lessons l where l.course_id = c.id and l.ordinal = 2)
on conflict (class_id, course_id, ordinal) do nothing;

insert into lessons (week_id, series, title, youtube_id, position, course_id, ordinal)
select w.id, 'behind_the_harf',
       'Behind the Harf 2: Al-Jawf and Al-Ḥalq', 'zq6iH6N6XvI',
       coalesce((select max(l.position) from lessons l where l.week_id = w.id), 0) + 1,
       c.id, 2
  from weeks w, courses c
 where w.term_id = 2 and w.number = 2 and c.key = 'behind_the_harf'
   and not exists (select 1 from lessons l where l.course_id = c.id and l.ordinal = 2);

select cl.name, l.ordinal, l.title, l.youtube_id, d.held
  from class_courses cc join classes cl on cl.id = cc.class_id join courses c on c.id = cc.course_id
  join lessons l on l.course_id = c.id
  left join class_item_dates d on d.class_id = cc.class_id and d.course_id = c.id and d.ordinal = l.ordinal
 where c.key = 'behind_the_harf'
 order by cl.name, l.ordinal;
