begin;
create function public.handle_new_user() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into "Profiles"(id, full_name, email, role, status)
  values (new.id, new.raw_user_meta_data->>'full_name', new.email, 'INTERN', 'PENDING')
  on conflict (id) do nothing;
  return new;
end $$;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();
-- Accounts that never got a profile: visible to the admin, inactive until approved.
insert into "Profiles"(id, full_name, email, role, status)
  select id, raw_user_meta_data->>'full_name', email, 'INTERN', 'PENDING' from auth.users
  on conflict (id) do nothing;
drop policy "Users can insert own profile" on "Profiles";
create policy "Admin inserts profiles" on "Profiles" for insert to authenticated with check (public.is_admin());
commit;
