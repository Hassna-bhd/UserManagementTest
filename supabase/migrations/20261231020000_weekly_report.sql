-- B3: the report reflects task states at the end of the selected week (UTC).
-- Due dates have no history, so their current value is used.
begin;
create or replace function public.generate_weekly_report(target uuid, ws date) returns void
language plpgsql security definer set search_path = public as $$
declare snap jsonb; a timestamptz := ws::timestamp at time zone 'UTC'; b timestamptz := (ws + 7)::timestamp at time zone 'UTC';
begin
  if not (is_active() and (is_admin() or mentors(target))) then raise exception 'forbidden' using errcode = '42501'; end if;
  if extract(isodow from ws) <> 1 or a > now() then raise exception 'invalid week' using errcode = '22023'; end if;
  with state as (
    select t.id, t.title, t.due_date,
      (select h.to_status from task_status_history h where h.task_id = t.id and h.changed_at < b order by h.changed_at desc, h.id desc limit 1) as s
    from tasks t where t.assigned_to = target
  ), active as (select * from state where s is not null and s <> 'CANCELLED')
  select jsonb_build_object(
    'total_tasks', count(*),
    'done_tasks', count(*) filter (where s = 'DONE'),
    'in_progress_tasks', count(*) filter (where s = 'IN_PROGRESS'),
    'in_review_tasks', count(*) filter (where s = 'IN_REVIEW'),
    'changes_requested_tasks', count(*) filter (where s = 'CHANGES_REQUESTED'),
    'overdue_tasks', count(*) filter (where s <> 'DONE' and due_date < least(ws + 7, current_date)),
    'progress_pct', round(count(*) filter (where s = 'DONE') * 100.0 / nullif(count(*), 0)),
    'completed_in_week', (select count(distinct h.task_id) from task_status_history h join tasks t on t.id = h.task_id
       where t.assigned_to = target and h.to_status = 'DONE' and h.changed_at >= a and h.changed_at < b),
    'next_objectives', to_jsonb(array(select title from active where s <> 'DONE' order by due_date nulls last, title limit 10))
  ) into snap from active;
  insert into weekly_reports(intern_id, week_start, week_end, snapshot, generated_by)
  values (target, ws, ws + 6, snap, auth.uid())
  on conflict (intern_id, week_start) do update set snapshot = excluded.snapshot, generated_by = excluded.generated_by, generated_at = now();
end $$;
revoke execute on function public.generate_weekly_report(uuid, date) from public, anon;
grant execute on function public.generate_weekly_report(uuid, date) to authenticated;
drop policy if exists insert_scope on public.weekly_reports;
drop policy if exists update_scope on public.weekly_reports;
drop policy if exists weekly_reports_admin_insert
on public.weekly_reports;

drop policy if exists weekly_reports_admin_update
on public.weekly_reports;
create policy weekly_reports_admin_insert
on public.weekly_reports
for insert
to authenticated
with check (public.is_admin());

create policy weekly_reports_admin_update
on public.weekly_reports
for update
to authenticated
using (public.is_admin())
with check (public.is_admin());
commit;
