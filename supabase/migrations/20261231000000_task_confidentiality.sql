-- S1: no reassignment once work exists, and submissions follow their author, not the current assignee.
begin;
create function public.guard_task_reassignment() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (new.assigned_to is distinct from old.assigned_to or new.project_id is distinct from old.project_id)
     and (exists (select 1 from submissions where task_id = old.id) or exists (select 1 from feedback where task_id = old.id)) then
    raise exception 'a task with submissions cannot be reassigned' using errcode = '23514';
  end if;
  return new;
end $$;
revoke execute on function public.guard_task_reassignment() from public, anon, authenticated;
create trigger task_reassignment before update on public.tasks for each row execute function public.guard_task_reassignment();

drop policy r on public.submissions;
create policy r on public.submissions for select to authenticated
  using (public.is_active() and (public.is_admin() or submitted_by = auth.uid() or public.mentors(submitted_by)));
drop policy r on public.feedback;
create policy r on public.feedback for select to authenticated
  using (exists (select 1 from public.submissions s where s.id = submission_id));
commit;
