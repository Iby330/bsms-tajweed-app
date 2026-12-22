-- "Makhārij series" becomes Behind the Harf and moves from Term 3 to Term 2
-- (owner, 2026-12-22). Same course row, so the two classes that take it,
-- Masjid An-Nabawi and Zukhruf, keep it; no other class has it.
--
-- Episode 1 goes in with no video yet: the unlisted YouTube link is added on
-- the Curriculum page once it is uploaded. Left alone, item k opens in week k,
-- and the owner wants no week set, so it is held for both classes. That is the
-- schedule editor's "removed from its week": it waits in "Add or move" until
-- the teacher places it. A later episode needs the same hold when it is added.
update courses set key = 'behind_the_harf', label = 'Behind the Harf' where key = 'makharij';

update class_courses cc
   set term_id = 2,
       position = (select coalesce(max(o.position), 0) + 1 from class_courses o
                    where o.class_id = cc.class_id and o.term_id = 2)
  from courses c
 where c.id = cc.course_id and c.key = 'behind_the_harf' and cc.term_id = 3;

-- Held before the lesson exists, so there is no moment it is open.
insert into class_item_dates (class_id, course_id, ordinal, held)
select cc.class_id, cc.course_id, 1, true
  from class_courses cc join courses c on c.id = cc.course_id
 where c.key = 'behind_the_harf'
   and not exists (select 1 from lessons l where l.course_id = c.id and l.ordinal = 1)
on conflict (class_id, course_id, ordinal) do nothing;

insert into lessons (week_id, series, title, youtube_id, position, course_id, ordinal)
select w.id, 'behind_the_harf',
       'Behind the Harf 1: Definitions, importance and intro to Makhārij', null,
       coalesce((select max(l.position) from lessons l where l.week_id = w.id), 0) + 1,
       c.id, 1
  from weeks w, courses c
 where w.term_id = 2 and w.number = 1 and c.key = 'behind_the_harf'
   and not exists (select 1 from lessons l where l.course_id = c.id and l.ordinal = 1);

select cl.name, c.label, cc.term_id, cc.position, d.held, l.title
  from class_courses cc join classes cl on cl.id = cc.class_id join courses c on c.id = cc.course_id
  left join class_item_dates d on d.class_id = cc.class_id and d.course_id = c.id and d.ordinal = 1
  left join lessons l on l.course_id = c.id
 where c.key = 'behind_the_harf';
