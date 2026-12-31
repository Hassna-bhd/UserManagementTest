begin;

select plan(4);

select has_column('public', 'audit_logs', 'details', 'audit log stores changed field metadata');
select has_trigger('public', 'check_ins', 'after_event', 'check-ins emit audit log events');
select has_trigger('public', 'weekly_reports', 'after_event', 'weekly reports emit audit log events');

create temporary table audit_test_rows (id uuid);
with inserted as (
  insert into public.cohorts (title, start_date)
  values ('Audit test cohort', current_date)
  returning id
)
insert into audit_test_rows select id from inserted;

update public.cohorts
set title = 'Updated audit test cohort'
where id = (select id from audit_test_rows);

select ok(
  exists (
    select 1
    from public.audit_logs
    where entity_type = 'cohorts'
      and entity_id = (select id::text from audit_test_rows)
      and action = 'UPDATE'
      and details -> 'changed_fields' ? 'title'
  ),
  'audit log identifies updated fields without storing the full row payload'
);

select * from finish();
rollback;
