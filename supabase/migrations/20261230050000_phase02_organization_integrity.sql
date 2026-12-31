-- Validate organization membership roles and preserve assignment history.
-- These guards affect future writes only and do not rewrite existing rows.
begin;

create or replace function public.guard_cohort_member_role()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (
    select 1 from public."Profiles"
    where id = new.intern_id and role = 'INTERN'
  ) then
    raise exception 'cohort member must be an INTERN' using errcode = '23514';
  end if;
  return new;
end;
$$;

drop trigger if exists cohort_member_role_guard on public.cohort_members;
create trigger cohort_member_role_guard
before insert or update of intern_id on public.cohort_members
for each row execute function public.guard_cohort_member_role();

create or replace function public.guard_project_member_role()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (
    select 1 from public."Profiles"
    where id = new.intern_id and role = 'INTERN'
  ) then
    raise exception 'project member must be an INTERN' using errcode = '23514';
  end if;
  return new;
end;
$$;

drop trigger if exists project_member_role_guard on public.project_members;
create trigger project_member_role_guard
before insert or update of intern_id on public.project_members
for each row execute function public.guard_project_member_role();

create or replace function public.preserve_mentorship_history()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if tg_op = 'UPDATE' then
    if new.cohort_id is distinct from old.cohort_id
       or new.mentor_id is distinct from old.mentor_id
       or new.intern_id is distinct from old.intern_id
       or new.starts_at is distinct from old.starts_at then
      raise exception 'mentorship identity is immutable; end it and create a new assignment'
        using errcode = '23514';
    end if;
    if old.status = 'ENDED'
       and (new.status is distinct from old.status or new.ends_at is distinct from old.ends_at) then
      raise exception 'ended mentorship history is immutable' using errcode = '23514';
    end if;
  end if;

  if new.status = 'ENDED' and new.ends_at is null then
    new.ends_at := current_date;
  end if;
  if new.ends_at is not null and new.ends_at < new.starts_at then
    raise exception 'mentorship end date precedes start date' using errcode = '23514';
  end if;
  return new;
end;
$$;

drop trigger if exists mentorship_history_guard on public.mentorships;
create trigger mentorship_history_guard
before insert or update on public.mentorships
for each row execute function public.preserve_mentorship_history();

revoke execute on function public.guard_cohort_member_role(),
  public.guard_project_member_role(), public.preserve_mentorship_history()
  from public, anon, authenticated;

commit;
