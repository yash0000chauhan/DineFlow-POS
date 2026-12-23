-- Storage deletes need SELECT on the object as well as DELETE. Without this, removing a menu
-- photo silently affected zero rows. Public URLs keep working without it (public bucket).

create policy "managers read menu image objects" on storage.objects
for select to authenticated
using (
  bucket_id = 'menu-images'
  and private.has_role(private.storage_restaurant_id(name), array['owner', 'manager']::public.member_role[])
);
