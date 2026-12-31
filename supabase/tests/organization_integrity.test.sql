begin;

select plan(7);

create temporary table organization_test_ids as
select gen_random_uuid() as mentor_one_id,
       gen_random_uuid() as mentor_two_id,
       gen_random_uuid() as intern_one_id,
       gen_random_uuid() as intern_two_id,
       gen_random_uuid() as user_id,
       gen_random_uuid() as cohort_id,
       gen_random_uuid() as project_id,
       gen_random_uuid() as track_id;

insert into auth.users (
  id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at
)
select id, 'authenticated', 'authenticated', id::text || '@integrity-test.invalid', '',
       now(), '{}'::jsonb, '{}'::jsonb, now(), now()
from (
  select mentor_one_id as id from organization_test_ids
  union all select mentor_two_id from organization_test_ids
  union all select intern_one_id from organization_test_ids
  union all select intern_two_id from organization_test_ids
  union all select user_id from organization_test_ids
) as test_users;

update public."Profiles"
set role = case
      when id in (test.mentor_one_id, test.mentor_two_id) then 'MENTOR'
      when id in (test.intern_one_id, test.intern_two_id) then 'INTERN'
      else 'USER'
    end,
    status = 'ACTIVE'
from organization_test_ids as test
where id in (
  test.mentor_one_id, test.mentor_two_id, test.intern_one_id,
  test.intern_two_id, test.user_id
);

insert into public.cohorts (id, title, start_date)
select cohort_id, 'Integrity test cohort', current_date from organization_test_ids;
insert into public.tracks (id, name) select track_id, 'Integrity test track' from organization_test_ids;
insert into public.projects (id, cohort_id, title)
select project_id, cohort_id, 'Integrity test project' from organization_test_ids;

insert into public.mentorships (cohort_id, mentor_id, intern_id, starts_at)
select cohort_id, mentor_one_id, intern_one_id, current_date - 10 from organization_test_ids;

select throws_ok(
  $$insert into public.cohort_members (cohort_id, intern_id)
    select cohort_id, user_id from organization_test_ids$$,
  '23514',
  null,
  'cohort membership rejects non-intern profiles'
);

select throws_ok(
  $$insert into public.project_members (project_id, intern_id)
    select project_id, user_id from organization_test_ids$$,
  '23514',
  null,
  'project membership rejects non-intern profiles'
);

select throws_ok(
  $$update public.mentorships
    set mentor_id = (select mentor_two_id from organization_test_ids)
    where intern_id = (select intern_one_id from organization_test_ids)$$,
  '23514',
  null,
  'mentorship identity cannot be rewritten'
);

update public.mentorships
set status = 'ENDED', ends_at = null
where intern_id = (select intern_one_id from organization_test_ids);
select is(
  (select ends_at from public.mentorships where intern_id = (select intern_one_id from organization_test_ids)),
  current_date,
  'ending an assignment records the current end date'
);

select throws_ok(
  $$update public.mentorships set ends_at = current_date - 1
    where intern_id = (select intern_one_id from organization_test_ids)$$,
  '23514',
  null,
  'ended assignment history cannot be changed'
);

insert into public.mentorships (cohort_id, mentor_id, intern_id)
select cohort_id, mentor_two_id, intern_one_id from organization_test_ids;
select is(
  (select count(*)::integer from public.mentorships
   where intern_id = (select intern_one_id from organization_test_ids)),
  2,
  'a replacement assignment preserves the previous row'
);

select throws_ok(
  $$insert into public.mentorships (cohort_id, mentor_id, intern_id)
    select cohort_id, mentor_one_id, intern_one_id from organization_test_ids$$,
  '23505',
  null,
  'a second active assignment in the same cohort is rejected'
);

select * from finish();
rollback;
