-- Editing an assignment's cohort, mentor, intern or start date keeps history:
-- the old row is ended and a new one is created, in one transaction. RLS applies (ADMIN only).
begin;
create or replace function public.replace_mentorship(old_id uuid, cohort uuid, mentor uuid, intern uuid, starts date, ends date, new_status text)
returns void language plpgsql security invoker set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  update mentorships set status = 'ENDED', ends_at = greatest(current_date, starts_at) where id = old_id and status = 'ACTIVE';
  insert into mentorships(cohort_id, mentor_id, intern_id, starts_at, ends_at, status)
  values (cohort, mentor, intern, starts, ends, new_status);
end $$;
revoke execute on function public.replace_mentorship(uuid, uuid, uuid, uuid, date, date, text) from public, anon;
grant execute on function public.replace_mentorship(uuid, uuid, uuid, uuid, date, date, text) to authenticated;
commit;
