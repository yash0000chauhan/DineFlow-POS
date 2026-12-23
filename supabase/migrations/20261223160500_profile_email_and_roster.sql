-- Profiles carry the account email (read-only for clients) so restaurant rosters can show it,
-- and memberships reference profiles so the API can embed names in one query.

alter table public.profiles add column email text check (char_length(email) <= 254);

update public.profiles p
set email = u.email
from auth.users u
where u.id = p.id and p.email is distinct from u.email;

create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name, email)
  values (new.id, left(nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''), 120), new.email)
  on conflict (id) do nothing;
  return new;
end;
$$;

create function private.sync_user_email()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.profiles set email = new.email where id = new.id;
  return new;
end;
$$;

create trigger on_auth_user_email_updated
after update of email on auth.users
for each row
when (old.email is distinct from new.email)
execute function private.sync_user_email();

alter table public.restaurant_members
  add constraint restaurant_members_user_profile_fkey
  foreign key (user_id) references public.profiles (id) on delete cascade;
