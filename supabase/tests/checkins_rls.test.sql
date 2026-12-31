begin;

select plan(6);

create temporary table checkin_test_ids as
select gen_random_uuid() as admin_id,
       gen_random_uuid() as mentor_one_id,
       gen_random_uuid() as mentor_two_id,
       gen_random_uuid() as intern_one_id,
       gen_random_uuid() as intern_two_id,
       gen_random_uuid() as suspended_mentor_id,
       gen_random_uuid() as cohort_id;
grant select on checkin_test_ids to authenticated;

insert into auth.users (
  id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at
)
select id, 'authenticated', 'authenticated', id::text || '@rls-test.invalid', '',
       now(), '{}'::jsonb, '{}'::jsonb, now(), now()
from (
  select admin_id as id from checkin_test_ids
  union all select mentor_one_id from checkin_test_ids
  union all select mentor_two_id from checkin_test_ids
  union all select intern_one_id from checkin_test_ids
  union all select intern_two_id from checkin_test_ids
  union all select suspended_mentor_id from checkin_test_ids
) as test_users;

update public."Profiles"
set role = case
      when id = test.admin_id then 'ADMIN'
      when id in (test.mentor_one_id, test.mentor_two_id, test.suspended_mentor_id) then 'MENTOR'
      else 'INTERN'
    end,
    status = case when id = test.suspended_mentor_id then 'SUSPENDED' else 'ACTIVE' end
from checkin_test_ids as test
where id in (
  test.admin_id, test.mentor_one_id, test.mentor_two_id, test.intern_one_id,
  test.intern_two_id, test.suspended_mentor_id
);

insert into public.cohorts (id, title, start_date, status)
select cohort_id, 'RLS test cohort', current_date, 'ACTIVE' from checkin_test_ids;
insert into public.mentorships (cohort_id, mentor_id, intern_id)
select cohort_id, mentor_one_id, intern_one_id from checkin_test_ids
union all
select cohort_id, mentor_two_id, intern_two_id from checkin_test_ids;
insert into public.check_ins (mentor_id, intern_id, summary)
select mentor_one_id, intern_one_id, 'Assigned mentor check-in' from checkin_test_ids
union all
select mentor_two_id, intern_two_id, 'Other mentor check-in' from checkin_test_ids
union all
select mentor_one_id, intern_two_id, 'Admin-created unrelated check-in' from checkin_test_ids;

set local role authenticated;
select set_config('request.jwt.claim.role', 'authenticated', true);
select set_config('request.jwt.claim.sub', (select mentor_one_id::text from checkin_test_ids), true);
select is((select count(*)::integer from public.check_ins), 1, 'mentor sees check-ins only for current assignments');

select set_config('request.jwt.claim.sub', (select mentor_two_id::text from checkin_test_ids), true);
select is((select count(*)::integer from public.check_ins), 1, 'another mentor cannot see the first mentor check-ins');

select set_config('request.jwt.claim.sub', (select intern_one_id::text from checkin_test_ids), true);
select is((select count(*)::integer from public.check_ins), 1, 'intern sees only their own check-ins');

select set_config('request.jwt.claim.sub', (select admin_id::text from checkin_test_ids), true);
select is((select count(*)::integer from public.check_ins), 3, 'active admin can see all test check-ins');

select set_config('request.jwt.claim.sub', (select suspended_mentor_id::text from checkin_test_ids), true);
select is((select count(*)::integer from public.check_ins), 0, 'suspended mentor cannot see business check-ins');

select set_config('request.jwt.claim.sub', (select mentor_one_id::text from checkin_test_ids), true);
select throws_ok(
  $$insert into public.check_ins (mentor_id, intern_id, summary)
    select mentor_one_id, intern_two_id, 'Unauthorized insert'
    from checkin_test_ids$$,
  '42501',
  null,
  'mentor cannot create check-ins for unassigned interns'
);

reset role;
select * from finish();
rollback;
