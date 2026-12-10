-- Profile pictures.
-- Run once in Supabase: SQL Editor -> New query -> paste -> Run. Safe to run again.
alter table public.profiles add column if not exists avatar text;  -- public URL of the photo
alter table public.profiles drop constraint if exists profiles_avatar_check;
alter table public.profiles add constraint profiles_avatar_check check (avatar is null or (char_length(avatar) <= 500 and avatar like 'https://%'));

-- A storage folder for photos. Anyone with a photo's link can view it (like most apps);
-- each person can only add, change or delete photos in their own folder.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = true, file_size_limit = 2097152, allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];

drop policy if exists "see photos" on storage.objects;
drop policy if exists "add my photo" on storage.objects;
drop policy if exists "change my photo" on storage.objects;
drop policy if exists "delete my photo" on storage.objects;
create policy "see photos" on storage.objects for select using (bucket_id = 'avatars');
create policy "add my photo" on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "change my photo" on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "delete my photo" on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
