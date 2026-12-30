-- Additive: no row is converted or deleted. USER stays valid until roles are assigned by hand.
begin;
alter table "Profiles"
  add column if not exists phone text,
  add column if not exists avatar_url text,
  add column if not exists preferred_language text not null default 'fr' check (preferred_language in ('fr','en')),
  add column if not exists updated_at timestamptz not null default now();
alter table "Profiles" add constraint profiles_role_chk check (role in ('USER','ADMIN','MENTOR','INTERN'));
alter table "Profiles" add constraint profiles_status_chk check (status in ('PENDING','ACTIVE','SUSPENDED'));

create function public.is_active() returns boolean language sql stable security definer set search_path = public as
$$ select exists(select 1 from "Profiles" where id = auth.uid() and status = 'ACTIVE') $$;
create or replace function public.is_admin() returns boolean language sql stable security definer set search_path = public as
$$ select exists(select 1 from "Profiles" where id = auth.uid() and role = 'ADMIN' and status = 'ACTIVE') $$;

-- auth.uid() is null for the SQL editor and service_role: let those assign roles.
create or replace function public.enforce_profile_privileged_columns() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and not public.is_admin() then
    new.id := old.id; new.email := old.email; new.role := old.role;
    new.status := old.status; new.created_at := old.created_at;
  end if;
  new.updated_at := now();
  return new;
end $$;

drop policy "Users can update own profile" on "Profiles";
create policy "Users can update own profile" on "Profiles" for update to authenticated
  using ((id = auth.uid() and public.is_active()) or public.is_admin())
  with check ((id = auth.uid() and public.is_active()) or public.is_admin());

create table cohorts (id uuid primary key default gen_random_uuid(), title text not null, description text,
  start_date date not null, end_date date,
  status text not null default 'PLANNED' check (status in ('PLANNED','ACTIVE','COMPLETED','ARCHIVED')),
  created_by uuid default auth.uid() references "Profiles"(id) on delete set null,
  check (end_date is null or end_date >= start_date));
create table tracks (id uuid primary key default gen_random_uuid(), name text not null unique, description text,
  is_active boolean not null default true);
create table cohort_members (id uuid primary key default gen_random_uuid(),
  cohort_id uuid not null references cohorts(id), intern_id uuid not null references "Profiles"(id),
  track_id uuid references tracks(id), joined_at timestamptz not null default now(),
  status text not null default 'ACTIVE', unique (cohort_id, intern_id));
create table mentorships (id uuid primary key default gen_random_uuid(),
  cohort_id uuid not null references cohorts(id), mentor_id uuid not null references "Profiles"(id),
  intern_id uuid not null references "Profiles"(id), starts_at date not null default current_date, ends_at date,
  status text not null default 'ACTIVE' check (status in ('ACTIVE','ENDED')),
  check (ends_at is null or ends_at >= starts_at));
create unique index mentorships_one_active on mentorships(cohort_id, intern_id) where status = 'ACTIVE';
create index on mentorships(mentor_id, intern_id, status);

create function public.check_mentorship_roles() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not exists(select 1 from "Profiles" where id = new.mentor_id and role = 'MENTOR')
     or not exists(select 1 from "Profiles" where id = new.intern_id and role = 'INTERN') then
    raise exception 'invalid mentorship roles';
  end if;
  return new;
end $$;
create trigger mentorship_roles before insert or update of mentor_id, intern_id on mentorships
  for each row execute function public.check_mentorship_roles();

create function public.mentors(target uuid) returns boolean language sql stable security definer set search_path = public as
$$ select public.is_active() and exists(select 1 from mentorships m join "Profiles" p on p.id = m.mentor_id
   where m.mentor_id = auth.uid() and p.role = 'MENTOR' and m.intern_id = target and m.status = 'ACTIVE') $$;

create policy "Mentor reads assigned interns" on "Profiles" for select to authenticated using (public.mentors(id));

do $$ declare t text; begin
  foreach t in array array['cohorts','tracks','cohort_members','mentorships'] loop
    execute format('alter table %I enable row level security', t);
    execute format('revoke all on %I from anon, authenticated', t);
    execute format('grant select, insert, update on %I to authenticated', t);
    execute format('grant all on %I to service_role', t);
    execute format('create policy admin_all on %I for all to authenticated using (public.is_admin()) with check (public.is_admin())', t);
  end loop;
end $$;
create policy own_read on mentorships for select to authenticated
  using (public.is_active() and auth.uid() in (mentor_id, intern_id));
create policy scoped_read on cohort_members for select to authenticated
  using ((public.is_active() and intern_id = auth.uid()) or public.mentors(intern_id));
create policy scoped_read on cohorts for select to authenticated using (public.is_active() and (
  exists(select 1 from cohort_members c where c.cohort_id = cohorts.id and c.intern_id = auth.uid())
  or exists(select 1 from mentorships m where m.cohort_id = cohorts.id and m.mentor_id = auth.uid() and m.status = 'ACTIVE')));
create policy active_read on tracks for select to authenticated using (public.is_active());

revoke execute on function public.is_active(), public.mentors(uuid), public.check_mentorship_roles() from public, anon;
grant execute on function public.is_active(), public.mentors(uuid) to authenticated;
commit;
