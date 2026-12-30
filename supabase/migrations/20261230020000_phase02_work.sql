begin;
create table projects (id uuid primary key default gen_random_uuid(), cohort_id uuid not null references cohorts(id), title text not null, description text,
 status text not null default 'PLANNED' check (status in ('PLANNED','ACTIVE','ON_HOLD','COMPLETED','ARCHIVED')), start_date date, end_date date check (end_date >= start_date),
 repository_url text check (repository_url ~ '^https?://'), demo_url text check (demo_url ~ '^https?://'));
create table project_members (id uuid primary key default gen_random_uuid(), project_id uuid not null references projects(id), intern_id uuid not null references "Profiles"(id), unique (project_id, intern_id));
create table tasks (id uuid primary key default gen_random_uuid(), project_id uuid not null, assigned_to uuid not null, created_by uuid references "Profiles"(id),
 title text not null, description text, acceptance_criteria text, priority text not null default 'MEDIUM' check (priority in ('LOW','MEDIUM','HIGH','URGENT')),
 status text not null default 'TODO' check (status in ('TODO','IN_PROGRESS','IN_REVIEW','CHANGES_REQUESTED','DONE','CANCELLED')),
 due_date date, estimated_hours numeric check (estimated_hours > 0), cancel_reason text,
 foreign key (project_id, assigned_to) references project_members(project_id, intern_id));
create table task_status_history (id bigserial primary key, task_id uuid not null references tasks(id), from_status text, to_status text, changed_by uuid, changed_at timestamptz default now());
create table submissions (id uuid primary key default gen_random_uuid(), task_id uuid not null references tasks(id), submitted_by uuid not null, version_no int not null, comment text, links text, submitted_at timestamptz default now(), unique (task_id, version_no));
create table submission_files (id uuid primary key default gen_random_uuid(), submission_id uuid not null references submissions(id), storage_path text not null, file_name text not null);
create table feedback (id uuid primary key default gen_random_uuid(), task_id uuid not null references tasks(id), submission_id uuid not null unique references submissions(id), author_id uuid not null, decision text not null, comment text, rating int check (rating between 1 and 5), created_at timestamptz default now());
create table notifications (id uuid primary key default gen_random_uuid(), recipient_id uuid not null references "Profiles"(id) on delete cascade, type text not null, resource_id uuid, created_at timestamptz default now(), read_at timestamptz);
create table audit_logs (id bigserial primary key, actor_id uuid, action text, entity_type text, entity_id text, created_at timestamptz default now());

create function sees_task(t uuid) returns boolean language sql stable security definer set search_path = public as
$$ select is_active() and exists(select 1 from tasks where id = t and (is_admin() or assigned_to = auth.uid() or mentors(assigned_to))) $$;

create function guard_task() returns trigger language plpgsql set search_path = public as $$
begin
 if current_user = 'authenticated' then
  if tg_op = 'INSERT' then new.status := 'TODO'; new.created_by := auth.uid();
  else new.status := old.status; new.created_by := old.created_by; end if;
  if nullif(trim(new.cancel_reason), '') is not null then new.status := 'CANCELLED'; end if;
 end if;
 return new;
end $$;
create trigger guard before insert or update on tasks for each row execute function guard_task();

create function after_event() returns trigger language plpgsql security definer set search_path = public as $$
declare r jsonb := to_jsonb(new);
begin
 if tg_table_name = 'tasks' then
  if tg_op = 'INSERT' then insert into notifications(recipient_id,type,resource_id) values (new.assigned_to,'NEW_TASK',new.id); end if;
  if tg_op = 'INSERT' or r->>'status' is distinct from to_jsonb(old)->>'status' then
   insert into task_status_history(task_id,from_status,to_status,changed_by) values (new.id, case when tg_op='UPDATE' then to_jsonb(old)->>'status' end, r->>'status', auth.uid()); end if;
 elsif tg_table_name = 'submissions' then
  insert into notifications(recipient_id,type,resource_id) select m.mentor_id,'NEW_SUBMISSION',new.task_id from mentorships m join tasks t on t.assigned_to = m.intern_id where t.id = new.task_id and m.status='ACTIVE';
 elsif tg_table_name = 'feedback' then
  insert into notifications(recipient_id,type,resource_id) select assigned_to, r->>'decision', id from tasks where id = new.task_id;
 end if;
 insert into audit_logs(actor_id,action,entity_type,entity_id) values (auth.uid(), tg_op, tg_table_name, r->>'id');
 return new;
end $$;
do $$ declare t text; begin
 foreach t in array array['Profiles','cohorts','cohort_members','mentorships','projects','project_members','tasks','submissions','feedback'] loop
  execute format('create trigger after_event after insert or update on %I for each row execute function after_event()', t); end loop;
 foreach t in array array['projects','project_members','tasks','task_status_history','submissions','submission_files','feedback','notifications','audit_logs'] loop
  execute format('alter table %I enable row level security', t);
  execute format('revoke all on %I from anon, authenticated', t);
  execute format('grant select on %I to authenticated', t);
  execute format('grant all on %I to service_role', t); end loop;
 foreach t in array array['projects','project_members','tasks'] loop
  execute format('grant insert, update on %I to authenticated', t);
  execute format('create policy admin_all on %I for all to authenticated using (is_admin()) with check (is_admin())', t); end loop;
end $$;
create policy r on project_members for select to authenticated using ((is_active() and intern_id = auth.uid()) or mentors(intern_id));
create policy r on projects for select to authenticated using (is_active() and exists(select 1 from project_members p where p.project_id = projects.id));
create policy own on tasks for select to authenticated using (is_active() and assigned_to = auth.uid());
create policy mentor on tasks for all to authenticated using (mentors(assigned_to)) with check (mentors(assigned_to));
create policy r on task_status_history for select to authenticated using (sees_task(task_id));
create policy r on submissions for select to authenticated using (sees_task(task_id));
create policy r on submission_files for select to authenticated using (exists(select 1 from submissions s where s.id = submission_id));
create policy r on feedback for select to authenticated using (sees_task(task_id));
create policy r on notifications for select to authenticated using (is_active() and recipient_id = auth.uid());
create policy u on notifications for update to authenticated using (is_active() and recipient_id = auth.uid());
grant update (read_at) on notifications to authenticated;
create policy r on audit_logs for select to authenticated using (is_admin());

create function start_task(t uuid) returns void language plpgsql security definer set search_path = public as $$
begin
 update tasks set status='IN_PROGRESS' where id=t and assigned_to=auth.uid() and is_active() and status in ('TODO','CHANGES_REQUESTED');
 if not found then raise exception 'forbidden'; end if;
end $$;
create function submit_task(t uuid, note text, link text, path text, fname text) returns void language plpgsql security definer set search_path = public as $$
declare s uuid;
begin
 perform 1 from tasks where id=t and assigned_to=auth.uid() and is_active() and status='IN_PROGRESS' for update;
 if not found then raise exception 'forbidden'; end if;
 if coalesce(nullif(trim(note),''), nullif(trim(link),''), path) is null then raise exception 'empty'; end if;
 if path is not null and (not starts_with(path, auth.uid()||'/'||t||'/') or not exists(select 1 from storage.objects where bucket_id='submissions' and name=path)) then raise exception 'bad file'; end if;
 insert into submissions(task_id,submitted_by,version_no,comment,links) select t, auth.uid(), coalesce(max(version_no),0)+1, note, link from submissions where task_id=t returning id into s;
 if path is not null then insert into submission_files(submission_id,storage_path,file_name) values (s,path,fname); end if;
 update tasks set status='IN_REVIEW' where id=t;
end $$;
create function review_task(s uuid, approve boolean, note text, score int) returns void language plpgsql security definer set search_path = public as $$
declare t tasks;
begin
 select k.* into t from tasks k join submissions x on x.task_id=k.id where x.id=s for update of k;
 if not found or t.status <> 'IN_REVIEW' or not (is_admin() or mentors(t.assigned_to)) then raise exception 'forbidden'; end if;
 if s <> (select id from submissions where task_id=t.id order by version_no desc limit 1) then raise exception 'outdated'; end if;
 if not approve and nullif(trim(note),'') is null then raise exception 'comment required'; end if;
 insert into feedback(task_id,submission_id,author_id,decision,comment,rating) values (t.id,s,auth.uid(), case when approve then 'APPROVED' else 'CHANGES_REQUESTED' end, note, score);
 update tasks set status = case when approve then 'DONE' else 'CHANGES_REQUESTED' end where id=t.id;
end $$;
revoke execute on function sees_task(uuid), start_task(uuid), submit_task(uuid,text,text,text,text), review_task(uuid,boolean,text,int), after_event() from public, anon;
grant execute on function sees_task(uuid), start_task(uuid), submit_task(uuid,text,text,text,text), review_task(uuid,boolean,text,int) to authenticated;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values ('submissions','submissions',false,10485760,array['application/pdf','application/zip','image/png','image/jpeg','text/plain']);
create policy sub_upload on storage.objects for insert to authenticated with check (bucket_id='submissions' and (storage.foldername(name))[1] = auth.uid()::text and public.is_active());
create policy sub_read on storage.objects for select to authenticated using (bucket_id='submissions' and public.is_active() and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin() or public.mentors(((storage.foldername(name))[1])::uuid)));
commit;
