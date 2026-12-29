-- Admin dashboard: cities, place owners, and finding or deleting member accounts.
begin;

-- A blank price means nobody has confirmed it; 0 means free.
alter table public.places alter column price drop not null;

-- Cities. Existing neighborhoods and places all belong to Casablanca.
create table public.cities (
  name text primary key check (length(btrim(name)) between 1 and 80)
);
insert into public.cities(name) values ('Casablanca');
alter table public.cities enable row level security;
create policy "Public cities" on public.cities for select using (true);
create policy "Admin cities" on public.cities for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
grant select on public.cities to anon, authenticated;
grant insert, update, delete on public.cities to authenticated;

-- Two cities can each have a "City center", so a neighborhood is identified by both names.
alter table public.neighborhoods add column city text not null default 'Casablanca'
  references public.cities(name) on update cascade;
alter table public.places add column city text not null default 'Casablanca';
alter table public.places drop constraint places_neighborhood_fkey;
alter table public.neighborhoods drop constraint neighborhoods_pkey, add primary key (city, name);
alter table public.places add constraint places_neighborhood_fkey
  foreign key (city, neighborhood) references public.neighborhoods(city, name) on update cascade;
create index places_city_neighborhood_idx on public.places(city, neighborhood);

-- Owners are private contact records. Only administrators can read them.
create table public.owners (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(btrim(name)) between 1 and 120),
  email text not null default '' check (length(email) <= 254),
  phone text not null default '' check (length(phone) <= 40),
  notes text not null default '' check (length(notes) <= 2000),
  suspended boolean not null default false,
  created_at timestamptz not null default now()
);
alter table public.owners enable row level security;
create policy "Admin owners" on public.owners for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
revoke all on public.owners from anon;
grant select, insert, update, delete on public.owners to authenticated;

-- Restrict, so deleting a suspended owner cannot put their places back online.
alter table public.places add column owner_id uuid references public.owners(id) on delete restrict;
create index places_owner_id_idx on public.places(owner_id);

-- Suspending an owner hides their places. Deals and reviews follow, because
-- their own policies only show rows whose place the visitor can see.
create function public.owner_active(owner uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select owner is null or exists (
    select 1 from public.owners o where o.id = owner and not o.suspended
  );
$$;
revoke all on function public.owner_active(uuid) from public;
grant execute on function public.owner_active(uuid) to anon, authenticated;
drop policy "Published places" on public.places;
create policy "Published places" on public.places for select
  using ((published and public.owner_active(owner_id)) or public.is_admin());

-- Replaces admin_accounts, which could not search or filter.
drop function if exists public.admin_accounts(integer);
create function public.admin_members(
  search text default '', state text default 'all', page_index integer default 0
)
returns table (
  id uuid, email text, joined_at timestamptz, last_seen_at timestamptz,
  suspended boolean, protected boolean, review_count bigint, total bigint
)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise insufficient_privilege; end if;
  return query
    with members as (
      select u.id, u.email::text as email, u.created_at, u.last_sign_in_at,
        coalesce(u.banned_until > now(), false) as suspended
      from auth.users u
      where position(lower(btrim(coalesce(search, ''))) in lower(coalesce(u.email, ''))) > 0
    )
    select m.id, m.email, m.created_at, m.last_sign_in_at, m.suspended,
      exists (select 1 from public.admins a where a.user_id = m.id),
      (select count(*) from public.reviews r where r.user_id = m.id),
      count(*) over ()
    from members m
    where state = 'all' or m.suspended = (state = 'suspended')
    order by m.created_at desc, m.id
    limit 25 offset (greatest(page_index, 0)::bigint * 25);
end;
$$;

-- Also removes the member's saved places and reviews, through their foreign keys.
create function public.admin_delete_account(account_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise insufficient_privilege; end if;
  if account_id = auth.uid() or exists
    (select 1 from public.admins where user_id = account_id) then
    raise exception 'Administrator accounts cannot be deleted here.';
  end if;
  delete from auth.users where id = account_id;
  if not found then raise exception 'Account no longer exists.'; end if;
end;
$$;

revoke all on function public.admin_members(text, text, integer),
  public.admin_delete_account(uuid) from public, anon;
grant execute on function public.admin_members(text, text, integer),
  public.admin_delete_account(uuid) to authenticated;
commit;
