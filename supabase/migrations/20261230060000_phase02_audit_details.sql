-- Add auditable change metadata without rewriting existing log rows.
begin;

alter table public.audit_logs
  add column if not exists details jsonb;

create or replace function public.after_event()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  r jsonb := to_jsonb(new);
  previous_row jsonb;
  changed_fields jsonb;
begin
  if tg_op = 'UPDATE' then
    previous_row := to_jsonb(old);
    select coalesce(jsonb_agg(field.key order by field.key), '[]'::jsonb)
    into changed_fields
    from jsonb_each(r) as field
    where field.value is distinct from previous_row -> field.key;
  else
    select coalesce(jsonb_agg(field.key order by field.key), '[]'::jsonb)
    into changed_fields
    from jsonb_each(r) as field;
  end if;

  if tg_table_name = 'tasks' then
    if tg_op = 'INSERT' then
      insert into public.notifications(recipient_id, type, resource_id)
      values (new.assigned_to, 'NEW_TASK', new.id);
    end if;
    if tg_op = 'INSERT' or r ->> 'status' is distinct from previous_row ->> 'status' then
      insert into public.task_status_history(task_id, from_status, to_status, changed_by)
      values (
        new.id,
        case when tg_op = 'UPDATE' then previous_row ->> 'status' end,
        r ->> 'status',
        auth.uid()
      );
    end if;
  elsif tg_table_name = 'submissions' then
    insert into public.notifications(recipient_id, type, resource_id)
    select m.mentor_id, 'NEW_SUBMISSION', new.task_id
    from public.mentorships m
    join public.tasks t on t.assigned_to = m.intern_id
    where t.id = new.task_id and m.status = 'ACTIVE';
  elsif tg_table_name = 'feedback' then
    insert into public.notifications(recipient_id, type, resource_id)
    select assigned_to, r ->> 'decision', id
    from public.tasks where id = new.task_id;
  end if;

  insert into public.audit_logs(actor_id, action, entity_type, entity_id, details)
  values (
    auth.uid(),
    tg_op,
    tg_table_name,
    coalesce(r ->> 'id', previous_row ->> 'id'),
    jsonb_build_object(
      'changed_fields', changed_fields,
      'status_before', previous_row ->> 'status',
      'status_after', r ->> 'status',
      'role_before', previous_row ->> 'role',
      'role_after', r ->> 'role'
    )
  );
  return new;
end;
$$;

do $$
declare
  table_name text;
begin
  foreach table_name in array array['check_ins', 'weekly_reports'] loop
    execute format('drop trigger if exists after_event on public.%I', table_name);
    execute format(
      'create trigger after_event after insert or update on public.%I for each row execute function public.after_event()',
      table_name
    );
  end loop;
end;
$$;

commit;
