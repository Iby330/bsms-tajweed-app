-- "Ṣifāt series" (key sifaat_new) is removed (owner, 2026-12-31). It was only
-- ever a name: 0026 planned it for Masjid An-Nabawi's Term 2, 0053 copied that
-- plan to Zukhruf, and no lesson or homework was ever written for it, yet
-- students still saw it listed. Behind the Harf is now the only Term 2 course
-- those two classes have. "Ṣifāt" (key sifaat_old) is a real course and is not
-- touched.
--
-- One block, so it all happens or none of it does. If a lesson or homework has
-- been attached to the course since this was written, it stops before deleting
-- anything. Safe to run again: with the course gone there is nothing to match.
do $remove$
declare
  gone uuid := (select id from courses where key = 'sifaat_new');
begin
  if gone is null then return; end if;

  if exists (select 1 from lessons where course_id = gone)
     or exists (select 1 from homeworks where course_id = gone) then
    raise exception 'sifaat_new has a lesson or homework, so it is not an empty course; stop and ask';
  end if;

  delete from class_course_items   where course_id = gone;
  delete from class_item_dates     where course_id = gone;
  delete from class_homework_holds where course_id = gone;
  delete from class_added_items    where course_id = gone;
  delete from class_resources      where course_id = gone;
  delete from class_courses        where course_id = gone;
  delete from courses              where id = gone;
end $remove$;

-- Expect Behind the Harf alone for each class.
select cl.name, c.key, c.label, cc.term_id, cc.position
  from class_courses cc join classes cl on cl.id = cc.class_id join courses c on c.id = cc.course_id
 where cl.name in ('Masjid An-Nabawi', 'Zukhruf') and cc.term_id = 2
 order by cl.name, cc.position;
