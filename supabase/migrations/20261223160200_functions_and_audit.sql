-- DineFlow POS: auth hooks, onboarding RPCs and audit triggers

-- ---------------------------------------------------------------------------
-- Profile row for every new auth user
-- ---------------------------------------------------------------------------
create function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, left(nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''), 120))
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
after insert on auth.users
for each row execute function private.handle_new_user();

-- ---------------------------------------------------------------------------
-- Audit trigger: records who changed what, with a field-level diff for updates.
-- ---------------------------------------------------------------------------
create function private.audit_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_new jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
  v_old jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end;
  v_row jsonb := coalesce(v_new, v_old);
  v_restaurant_id uuid;
  v_changes jsonb;
begin
  v_restaurant_id := case
    when tg_table_name = 'restaurants' then (v_row ->> 'id')::uuid
    else (v_row ->> 'restaurant_id')::uuid
  end;

  -- Parent restaurant already removed (cascade delete): nothing left to attribute.
  if not exists (select 1 from public.restaurants r where r.id = v_restaurant_id) then
    return null;
  end if;

  if tg_op = 'UPDATE' then
    select coalesce(jsonb_object_agg(n.key, jsonb_build_object('from', v_old -> n.key, 'to', n.value)), '{}'::jsonb)
    into v_changes
    from jsonb_each(v_new) as n
    where n.key <> 'updated_at'
      and (v_old -> n.key) is distinct from n.value;

    if v_changes = '{}'::jsonb then
      return null;
    end if;
  else
    v_changes := v_row - 'updated_at' - 'created_at';
  end if;

  insert into public.audit_logs (restaurant_id, actor_id, action, entity_type, entity_id, metadata)
  values (
    v_restaurant_id,
    (select auth.uid()),
    tg_table_name || '.' || lower(tg_op),
    tg_table_name,
    (v_row ->> 'id')::uuid,
    jsonb_build_object('changes', v_changes)
  );

  return null;
end;
$$;

create trigger restaurants_audit
after update on public.restaurants
for each row execute function private.audit_change();

create trigger restaurant_members_audit
after insert or update or delete on public.restaurant_members
for each row execute function private.audit_change();

create trigger restaurant_invitations_audit
after insert or delete on public.restaurant_invitations
for each row execute function private.audit_change();

-- ---------------------------------------------------------------------------
-- Onboarding: create a restaurant and make the caller its owner (atomic).
-- ---------------------------------------------------------------------------
create function public.create_restaurant(
  p_name text,
  p_phone text default null,
  p_address text default null,
  p_gstin text default null,
  p_tax_rate_bps integer default 500,
  p_currency text default 'INR'
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_restaurant_id uuid;
  v_owned integer;
begin
  if v_uid is null then
    raise exception 'Not authenticated' using errcode = '28000';
  end if;

  select count(*) into v_owned
  from public.restaurant_members
  where user_id = v_uid and role = 'owner';

  if v_owned >= 10 then
    raise exception 'Restaurant limit reached for this account' using errcode = 'P0001';
  end if;

  insert into public.restaurants (name, phone, address, gstin, tax_rate_bps, currency, created_by)
  values (
    btrim(p_name),
    nullif(btrim(p_phone), ''),
    nullif(btrim(p_address), ''),
    nullif(upper(btrim(p_gstin)), ''),
    p_tax_rate_bps,
    upper(btrim(p_currency)),
    v_uid
  )
  returning id into v_restaurant_id;

  insert into public.restaurant_members (restaurant_id, user_id, role)
  values (v_restaurant_id, v_uid, 'owner');

  insert into public.counters (restaurant_id, kind)
  select v_restaurant_id, k
  from unnest(enum_range(null::public.counter_kind)) as k;

  return v_restaurant_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Staff onboarding: link the caller to restaurants that invited their verified email.
-- ---------------------------------------------------------------------------
create function public.accept_pending_invitations()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_email text;
  v_count integer;
begin
  if v_uid is null then
    raise exception 'Not authenticated' using errcode = '28000';
  end if;

  select lower(u.email) into v_email
  from auth.users u
  where u.id = v_uid and u.email_confirmed_at is not null;

  if v_email is null then
    return 0;
  end if;

  with accepted as (
    update public.restaurant_invitations
    set accepted_at = now(), accepted_by = v_uid
    where email = v_email and accepted_at is null
    returning restaurant_id, role
  ),
  inserted as (
    insert into public.restaurant_members (restaurant_id, user_id, role)
    select restaurant_id, v_uid, role from accepted
    on conflict (restaurant_id, user_id) do nothing
    returning 1
  )
  select count(*) into v_count from inserted;

  return v_count;
end;
$$;

revoke all on function public.create_restaurant(text, text, text, text, integer, text) from public, anon;
revoke all on function public.accept_pending_invitations() from public, anon;
grant execute on function public.create_restaurant(text, text, text, text, integer, text) to authenticated;
grant execute on function public.accept_pending_invitations() to authenticated;
