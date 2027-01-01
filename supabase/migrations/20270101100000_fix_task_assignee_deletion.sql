
BEGIN;

ALTER TABLE public.tasks
  ALTER COLUMN assigned_to DROP NOT NULL;

ALTER TABLE public.tasks
  DROP CONSTRAINT tasks_project_id_assigned_to_fkey;

ALTER TABLE public.tasks
  ADD CONSTRAINT tasks_project_id_assigned_to_fkey
  FOREIGN KEY (project_id, assigned_to)
  REFERENCES public.project_members (project_id, intern_id)
  ON DELETE SET NULL (assigned_to);

COMMIT;
