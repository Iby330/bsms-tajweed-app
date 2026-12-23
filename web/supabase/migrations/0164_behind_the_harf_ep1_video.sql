-- Behind the Harf episode 1 is on YouTube (the team's playlist
-- PLXSUC9wrTaKw, 2026-12-23): its video goes on the lesson 0162 filed without
-- one. Still held for both classes, so it waits for the teachers to place it.
update lessons l
   set youtube_id = 'FmrLIa4m-Nk'
  from courses c
 where c.id = l.course_id and c.key = 'behind_the_harf' and l.ordinal = 1
   and l.youtube_id is null;

select l.title, l.youtube_id from lessons l join courses c on c.id = l.course_id
 where c.key = 'behind_the_harf';
