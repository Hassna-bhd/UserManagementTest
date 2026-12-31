-- B4: DONE is final. Runs after the "guard" trigger (alphabetical order).
begin;
create function public.keep_done_tasks() returns trigger language plpgsql set search_path = public as $$
begin
  if old.status = 'DONE' and (new.status is distinct from 'DONE' or new.cancel_reason is distinct from old.cancel_reason) then
    raise exception 'a DONE task cannot be cancelled or reopened' using errcode = '23514';
  end if;
  return new;
end $$;
revoke execute on function public.keep_done_tasks() from public, anon, authenticated;
create trigger task_done_final before update on public.tasks for each row execute function public.keep_done_tasks();
commit;
