-- Preserve business history while allowing a profile to be permanently deleted.
-- Historical references become NULL; membership rows are removed by the Edge Function.
-- Review and apply this migration to the intended Supabase project only.

begin;

do $$
declare
  item record;
  fk record;
  new_constraint_name text;
begin
  for item in
    select * from (values
      ('check_ins', 'intern_id'),
      ('check_ins', 'mentor_id'),
      ('mentorships', 'intern_id'),
      ('mentorships', 'mentor_id'),
      ('weekly_reports', 'intern_id'),
      ('tasks', 'created_by')
    ) as targets(table_name, column_name)
  loop
    -- The columns must accept NULL so historical rows survive user deletion.
    execute format(
      'alter table public.%I alter column %I drop not null',
      item.table_name,
      item.column_name
    );

    -- Replace any FK on this exact column that points to Profiles with SET NULL.
    for fk in
      select c.conname
      from pg_constraint c
      join pg_class t on t.oid = c.conrelid
      join pg_namespace n on n.oid = t.relnamespace
      where c.contype = 'f'
        and n.nspname = 'public'
        and t.relname = item.table_name
        and c.confrelid = 'public."Profiles"'::regclass
        and array_length(c.conkey, 1) = 1
        and (select a.attname
             from pg_attribute a
             where a.attrelid = t.oid and a.attnum = c.conkey[1]) = item.column_name
    loop
      execute format('alter table public.%I drop constraint %I', item.table_name, fk.conname);
    end loop;

    new_constraint_name := item.table_name || '_' || item.column_name || '_profiles_set_null_fkey';
    execute format(
      'alter table public.%I add constraint %I foreign key (%I) references public."Profiles" (id) on delete set null',
      item.table_name,
      new_constraint_name,
      item.column_name
    );
  end loop;
end $$;

-- Perform the relational cleanup atomically. If any step fails, PostgreSQL rolls
-- back the whole cleanup and the profile remains intact.
create or replace function public.hard_delete_profile(
  p_target_id uuid,
  p_actor_id uuid
) returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  profile_exists boolean;
begin
  select exists(select 1 from public."Profiles" where id = p_target_id)
    into profile_exists;

  if not profile_exists then
    return false;
  end if;

  delete from public.cohort_members where intern_id = p_target_id;
  delete from public.project_members where intern_id = p_target_id;

  insert into public.audit_logs (actor_id, action, entity_type, entity_id)
  values (p_actor_id, 'DELETE_USER', 'Profiles', p_target_id);

  delete from public."Profiles" where id = p_target_id;
  return true;
end;
$$;

revoke all on function public.hard_delete_profile(uuid, uuid) from public, anon, authenticated;
grant execute on function public.hard_delete_profile(uuid, uuid) to service_role;

commit;
