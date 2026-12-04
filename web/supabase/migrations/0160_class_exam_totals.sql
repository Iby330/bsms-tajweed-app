-- A class's exam total for a term.
--
-- terms.exam_max is one number for every class, but each class sits its own
-- paper (2026/27 Term 1: Quba 97, an-Nabawi 107, Basics 73). Set from the
-- teacher's own class on My students, it re-grades only that class.
--
-- What a student's exam is out of, first that answers:
--   1. exam_scores.out_of        that student's own total (0159)
--   2. class_exam_totals.out_of  their class's total for the term (this)
--   3. terms.exam_max            the programme's usual total
--
-- The views are 0159's with step 2 added. Same columns, so `create or
-- replace` keeps their grants.

create table if not exists class_exam_totals (
  class_id   uuid not null references classes(id) on delete cascade,
  term_id    int  not null references terms(id),
  out_of     numeric not null check (out_of > 0 and out_of <= 1000),
  updated_by uuid references profiles(id),
  updated_at timestamptz not null default now(),
  primary key (class_id, term_id)
);

alter table class_exam_totals enable row level security;

drop policy if exists t_class_exam_totals on class_exam_totals;
create policy t_class_exam_totals on class_exam_totals
  for all using (is_teacher()) with check (is_teacher());

-- Not private: a student reads their own class's total to see "88/97".
drop policy if exists s_class_exam_totals_read on class_exam_totals;
create policy s_class_exam_totals_read on class_exam_totals
  for select using (acting_id() is not null);

grant select, insert, update, delete on class_exam_totals to authenticated;

create or replace view v_term_pct as
  select t.student_id, t.term_id,
         0.8 * (e.score / coalesce(e.out_of, ct.out_of, tm.exam_max::numeric) * 100) + 0.2 * t.hw_avg as term_pct
  from (
    select student_id, term_id, avg(pct) as hw_avg
    from v_hw_pct_all where pct > 0 group by student_id, term_id
  ) t
  join exam_scores e on e.student_id = t.student_id and e.term_id = t.term_id
  join terms tm on tm.id = t.term_id
  left join profiles p on p.id = t.student_id
  left join class_exam_totals ct on ct.class_id = p.class_id and ct.term_id = t.term_id
  where t.student_id = acting_id() or is_teacher();

create or replace view v_eoy as
  select student_id, avg(term_pct) as eoy_pct from (
    select t.student_id, t.term_id,
           0.8 * (e.score / coalesce(e.out_of, ct.out_of, tm.exam_max::numeric) * 100) + 0.2 * t.hw_avg as term_pct
    from (
      select student_id, term_id, avg(pct) as hw_avg
      from v_hw_pct_all where pct > 0 group by student_id, term_id
    ) t
    join exam_scores e on e.student_id = t.student_id and e.term_id = t.term_id
    join terms tm on tm.id = t.term_id
    left join profiles p on p.id = t.student_id
    left join class_exam_totals ct on ct.class_id = p.class_id and ct.term_id = t.term_id
  ) x
  where x.student_id = acting_id() or is_teacher()
  group by student_id
  having count(*) = 3;

-- Each student's class total per term, for the progress reads: one query
-- beside the others instead of reading the class first. Runs as its owner
-- (like the views above), so it filters to the reader itself.
create or replace view v_student_class_exam_max as
  select p.id as student_id, ct.term_id, ct.out_of
  from profiles p
  join class_exam_totals ct on ct.class_id = p.class_id
  where p.id = acting_id() or is_teacher();

grant select on v_student_class_exam_max to authenticated;
