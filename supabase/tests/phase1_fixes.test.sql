begin;
create extension if not exists pgtap with schema extensions;
select plan(11);
insert into auth.users(id, email) select ('00000000-0000-0000-0000-00000000000' || i)::uuid, 'p1-' || i || '@example.test' from generate_series(1, 5) i;
-- 1 admin, 2 and 3 mentors, 4 and 5 interns
update "Profiles" set status = 'ACTIVE', role = case right(id::text, 1) when '1' then 'ADMIN' when '2' then 'MENTOR' when '3' then 'MENTOR' else 'INTERN' end where email like 'p1-%';
insert into cohorts(id, title, start_date) values ('10000000-0000-0000-0000-000000000001', 'T', '2026-01-05');
insert into mentorships(cohort_id, mentor_id, intern_id) values ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000004');
insert into projects(id, cohort_id, title) values ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'P');
insert into project_members(project_id, intern_id) values ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000004'), ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000005');
insert into tasks(id, project_id, assigned_to, title, status) values ('30000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000004', 'A', 'DONE');
insert into submissions(id, task_id, submitted_by, version_no, comment) values ('40000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000004', 1, 'x');
insert into feedback(task_id, submission_id, author_id, decision) values ('30000000-0000-0000-0000-000000000001', '40000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', 'APPROVED');

select throws_ok($$update tasks set assigned_to = '00000000-0000-0000-0000-000000000005' where id = '30000000-0000-0000-0000-000000000001'$$, '23514');
select throws_ok($$update tasks set status = 'CANCELLED', cancel_reason = 'x' where id = '30000000-0000-0000-0000-000000000001'$$, '23514');

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000005","role":"authenticated"}';
select is((select count(*)::int from submissions), 0, 'other intern sees no submission');
select is((select count(*)::int from feedback), 0, 'other intern sees no feedback');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000003","role":"authenticated"}';
select is((select count(*)::int from submissions), 0, 'unassigned mentor sees nothing');
select throws_ok($$select generate_weekly_report('00000000-0000-0000-0000-000000000004', date_trunc('week', current_date)::date)$$, '42501');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000002","role":"authenticated"}';
select is((select count(*)::int from submissions), 1, 'assigned mentor sees the submission');
select generate_weekly_report('00000000-0000-0000-0000-000000000004', date_trunc('week', current_date)::date);
select generate_weekly_report('00000000-0000-0000-0000-000000000004', date_trunc('week', current_date)::date - 7);
select is((select (snapshot->>'completed_in_week')::int from weekly_reports where week_start = date_trunc('week', current_date)::date), 1, 'current week counts the completion');
select is((select (snapshot->>'total_tasks')::int from weekly_reports where week_start = date_trunc('week', current_date)::date - 7), 0, 'previous week has no task');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000001","role":"authenticated"}';
select is((select count(*)::int from submissions), 1, 'admin sees the submission');
select is_empty($$select 1 from pg_policies where tablename = 'Profiles' and cmd = 'INSERT' and policyname <> 'Admin inserts profiles'$$, 'no self-insert policy');
select * from finish();
rollback;
