-- Each student's exam can have its own total.
--
-- terms.exam_max is one number for every class in a term (89 for Term 1), but
-- the papers differ by class (97, 107, 73 in 2026/27 Term 1). A teacher now
-- types the total next to the mark. `out_of` null = the term's exam_max, so
-- every score entered before this keeps its meaning.
--
-- The two views are the live definitions (acting_id(), no security_invoker)
-- with tm.exam_max swapped for coalesce(e.out_of, tm.exam_max). Column names
-- and types are unchanged, so `create or replace` is allowed and keeps grants.

alter table exam_scores add column if not exists out_of numeric;

alter table exam_scores drop constraint if exists exam_scores_out_of_positive;
alter table exam_scores add constraint exam_scores_out_of_positive
  check (out_of is null or out_of > 0);

create or replace view v_term_pct as
  select t.student_id, t.term_id,
         0.8 * (e.score / coalesce(e.out_of, tm.exam_max::numeric) * 100) + 0.2 * t.hw_avg as term_pct
  from (
    select student_id, term_id, avg(pct) as hw_avg
    from v_hw_pct_all where pct > 0 group by student_id, term_id
  ) t
  join exam_scores e on e.student_id = t.student_id and e.term_id = t.term_id
  join terms tm on tm.id = t.term_id
  where t.student_id = acting_id() or is_teacher();

create or replace view v_eoy as
  select student_id, avg(term_pct) as eoy_pct from (
    select t.student_id, t.term_id,
           0.8 * (e.score / coalesce(e.out_of, tm.exam_max::numeric) * 100) + 0.2 * t.hw_avg as term_pct
    from (
      select student_id, term_id, avg(pct) as hw_avg
      from v_hw_pct_all where pct > 0 group by student_id, term_id
    ) t
    join exam_scores e on e.student_id = t.student_id and e.term_id = t.term_id
    join terms tm on tm.id = t.term_id
  ) x
  where x.student_id = acting_id() or is_teacher()
  group by student_id
  having count(*) = 3;
