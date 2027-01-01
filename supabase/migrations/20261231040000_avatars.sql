begin;

insert into storage.buckets (
  id, name, public, file_size_limit, allowed_mime_types
)
values (
  'avatars',
  'avatars',
  false,
  2097152,
  array['image/png','image/jpeg','image/webp']
)
on conflict (id) do nothing;

drop policy if exists avatars_insert on storage.objects;
drop policy if exists avatars_delete on storage.objects;
drop policy if exists avatars_read on storage.objects;

create policy avatars_insert
on storage.objects
for insert to authenticated
with check (
  bucket_id = 'avatars'
  and public.is_active()
  and (storage.foldername(name))[1] = auth.uid()::text
);

create policy avatars_delete
on storage.objects
for delete to authenticated
using (
  bucket_id = 'avatars'
  and public.is_active()
  and (storage.foldername(name))[1] = auth.uid()::text
);

create policy avatars_read
on storage.objects
for select to authenticated
using (
  bucket_id = 'avatars'
  and public.is_active()
  and (
    (storage.foldername(name))[1] = auth.uid()::text
    or public.is_admin()
    or public.mentors(((storage.foldername(name))[1])::uuid)
  )
);

commit;
