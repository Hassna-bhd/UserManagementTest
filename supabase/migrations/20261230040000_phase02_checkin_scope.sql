-- Restrict mentor access to check-ins for interns they currently mentor.
-- This changes only row visibility; it does not alter or delete business data.
begin;

drop policy if exists check_ins_select_scope on public.check_ins;
create policy check_ins_select_scope on public.check_ins
  for select to authenticated
  using (
    public.is_active()
    and (
      public.is_admin()
      or intern_id = auth.uid()
      or (mentor_id = auth.uid() and public.mentors(intern_id))
    )
  );

commit;
