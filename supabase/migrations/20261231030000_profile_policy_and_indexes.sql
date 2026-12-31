-- S3: only the signup trigger or an admin may create a profile. Indexes: spec 6.3.
begin;
drop policy if exists "Chacun crée son profil" on public."Profiles";
drop policy if exists "Users can insert own profile" on public."Profiles";
create index if not exists tasks_assignee_status on public.tasks(assigned_to, status);
create index if not exists tasks_project_status on public.tasks(project_id, status);
create index if not exists tasks_due_date on public.tasks(due_date);
create index if not exists submissions_task_date on public.submissions(task_id, submitted_at desc);
create index if not exists notifications_recipient_read on public.notifications(recipient_id, read_at);
commit;
