-- Phase 02 tracking: mentor check-ins and weekly report snapshots.
-- Additive migration: no existing business data is deleted or rewritten.
create table if not exists public.check_ins (
  id uuid primary key default gen_random_uuid(),
  intern_id uuid not null references public."Profiles"(id) on delete restrict,
  mentor_id uuid not null references public."Profiles"(id) on delete restrict,
  meeting_date timestamptz not null default now(),
  duration integer not null default 15 check (duration between 1 and 480),
  summary text not null check (length(trim(summary)) > 0),
  blockers text,
  next_actions text,
  created_at timestamptz not null default now(),
  constraint check_ins_mentor_assignment check (mentor_id <> intern_id)
);
create index if not exists check_ins_intern_date_idx on public.check_ins(intern_id, meeting_date desc);
create index if not exists check_ins_mentor_date_idx on public.check_ins(mentor_id, meeting_date desc);

create table if not exists public.weekly_reports (
  id uuid primary key default gen_random_uuid(),
  intern_id uuid not null references public."Profiles"(id) on delete restrict,
  week_start date not null,
  week_end date not null,
  snapshot jsonb not null default '{}'::jsonb,
  generated_by uuid references public."Profiles"(id) on delete set null,
  generated_at timestamptz not null default now(),
  constraint weekly_reports_dates check (week_end >= week_start),
  constraint weekly_reports_one_per_week unique (intern_id, week_start)
);
create index if not exists weekly_reports_intern_week_idx on public.weekly_reports(intern_id, week_start desc);

alter table public.check_ins enable row level security;
alter table public.weekly_reports enable row level security;

drop policy if exists check_ins_select_scope on public.check_ins;
create policy check_ins_select_scope on public.check_ins for select to authenticated
using (public.is_active() and (public.is_admin() or intern_id = auth.uid() or mentor_id = auth.uid()));
drop policy if exists check_ins_insert_mentor on public.check_ins;
create policy check_ins_insert_mentor on public.check_ins for insert to authenticated
with check (
  public.is_active() and (public.is_admin() or (mentor_id = auth.uid() and public.mentors(intern_id)))
);
drop policy if exists check_ins_update_authorized on public.check_ins;
create policy check_ins_update_authorized on public.check_ins for update to authenticated
using (public.is_active() and (public.is_admin() or (mentor_id = auth.uid() and public.mentors(intern_id))))
with check (public.is_active() and (public.is_admin() or (mentor_id = auth.uid() and public.mentors(intern_id))));
drop policy if exists check_ins_admin_delete on public.check_ins;
create policy check_ins_admin_delete on public.check_ins for delete to authenticated using (public.is_admin());

drop policy if exists weekly_reports_select_scope on public.weekly_reports;
create policy weekly_reports_select_scope on public.weekly_reports for select to authenticated
using (public.is_active() and (public.is_admin() or intern_id = auth.uid() or public.mentors(intern_id)));
drop policy if exists weekly_reports_insert_scope on public.weekly_reports;
create policy weekly_reports_insert_scope on public.weekly_reports for insert to authenticated
with check (public.is_active() and (public.is_admin() or public.mentors(intern_id)));
drop policy if exists weekly_reports_update_scope on public.weekly_reports;
create policy weekly_reports_update_scope on public.weekly_reports for update to authenticated
using (public.is_active() and (public.is_admin() or public.mentors(intern_id)))
with check (public.is_active() and (public.is_admin() or public.mentors(intern_id)));
drop policy if exists weekly_reports_admin_delete on public.weekly_reports;
create policy weekly_reports_admin_delete on public.weekly_reports for delete to authenticated using (public.is_admin());

grant select, insert, update on public.check_ins to authenticated;
grant delete on public.check_ins to authenticated;
grant select, insert, update on public.weekly_reports to authenticated;
grant delete on public.weekly_reports to authenticated;
