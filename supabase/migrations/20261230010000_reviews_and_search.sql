-- Review approval, reports and spam limits, and views that let pages load only what they show.
-- It only adds to the schema, so run it before deploying the code that uses it.
begin;

-- Reviews that are already public stay public. New ones wait for approval.
alter table public.reviews add column status text not null default 'published'
  check (status in ('pending', 'published', 'hidden'));
alter table public.reviews alter column status set default 'pending';
create index reviews_place_status_idx on public.reviews(place_id, status, created_at desc);

-- Authors still see their own review while it waits.
drop policy "Public reviews" on public.reviews;
create policy "Public reviews" on public.reviews for select using (
  public.is_admin() or (
    (status = 'published' or user_id = auth.uid())
    and exists (select 1 from public.places where id = place_id and published)
  )
);
create policy "Moderate reviews" on public.reviews for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

create table public.review_reports (
  id uuid primary key default gen_random_uuid(),
  review_id uuid not null references public.reviews(id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  reason text not null check (reason in ('spam', 'offensive', 'untrue', 'private')),
  created_at timestamptz not null default now(),
  unique (review_id, user_id)
);
alter table public.review_reports enable row level security;
create policy "Report a review" on public.review_reports for insert to authenticated with check (
  user_id = auth.uid() and public.account_active() and exists (
    select 1 from public.reviews r
    where r.id = review_id and r.status = 'published' and r.user_id <> auth.uid()
  )
);
create policy "Admin reads reports" on public.review_reports for select to authenticated
  using (public.is_admin());
create policy "Admin clears reports" on public.review_reports for delete to authenticated
  using (public.is_admin());
revoke all on public.review_reports from anon, authenticated;
grant select, insert, delete on public.review_reports to authenticated;

-- Counts what each member sent in the last day. Deleting a review does not reset it.
create table public.member_activity (
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null,
  created_at timestamptz not null default now()
);
create index member_activity_idx on public.member_activity(user_id, kind, created_at);
alter table public.member_activity enable row level security;
revoke all on public.member_activity from anon, authenticated;

create function public.spend_daily_limit(activity text, allowed integer, message text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  -- Parallel requests from one member take turns, so they cannot slip past the count.
  perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text, 0));
  delete from public.member_activity
    where user_id = auth.uid() and created_at < now() - interval '1 day';
  if (select count(*) from public.member_activity
      where user_id = auth.uid() and kind = activity) >= allowed then
    raise exception '%', message;
  end if;
  insert into public.member_activity(user_id, kind) values (auth.uid(), activity);
end;
$$;
revoke all on function public.spend_daily_limit(text, integer, text) from public, anon, authenticated;

-- Members cannot approve their own review, move it to another place, or change its date.
create function public.guard_review() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- No signed-in user means the SQL editor or a server key.
  if auth.uid() is null then return new; end if;
  if public.is_admin() then
    if tg_op = 'INSERT' then new.status := 'published'; end if;
    return new;
  end if;
  if tg_op = 'UPDATE' then
    new.place_id := old.place_id;
    new.created_at := old.created_at;
    if (new.rating, new.body, new.display_name)
      is not distinct from (old.rating, old.body, old.display_name) then
      new.status := old.status;
      return new;
    end if;
  else
    new.created_at := now();
  end if;
  new.status := 'pending';
  perform public.spend_daily_limit('review', 10,
    'You’ve reached today’s limit for reviews. Please try again tomorrow.');
  return new;
end;
$$;
create trigger guard_review before insert or update on public.reviews
  for each row execute function public.guard_review();

create function public.guard_report() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then return new; end if;
  new.created_at := now();
  perform public.spend_daily_limit('report', 20,
    'You’ve reached today’s limit for reports. Please try again tomorrow.');
  return new;
end;
$$;
create trigger guard_report before insert on public.review_reports
  for each row execute function public.guard_report();

-- Approving or hiding a review settles its reports.
create function public.settle_reports() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.review_reports where review_id = new.id;
  return null;
end;
$$;
create trigger settle_reports after update of status on public.reviews
  for each row when (old.status is distinct from new.status)
  execute function public.settle_reports();

-- Accents, capitals, hyphens and apostrophes never decide a match.
-- Keep in step with plain() in src/lib/discovery.ts.
create function public.search_text(value text) returns text
language sql immutable parallel safe set search_path = '' as $$
  select translate(
    replace(replace(
      lower(regexp_replace(normalize(value, NFD), '[\u0300-\u036f]', '', 'g')),
      'œ', 'oe'), 'æ', 'ae'),
    '''’‘-', '    ');
$$;

-- What a card, a filter or a sort needs. security_invoker keeps the row policies in force.
create view public.place_cards with (security_invoker = true) as
select p.id, p.slug, p.name, p.category, p.neighborhood, p.city, p.address, p.price, p.image,
  p.activities, p.audience, p.outdoor, p.kid_friendly,
  lower(btrim(p.visit->>'franchise')) as franchise,
  public.search_text(concat_ws(' ', p.name, p.description, p.activities, p.neighborhood, p.city, p.category)) as search_text,
  r.review_count, r.rating
from public.places p
cross join lateral (
  select count(*)::integer as review_count, avg(v.rating)::double precision as rating
  from public.reviews v where v.place_id = p.id and v.status = 'published'
) r
where p.published;

-- The cities, neighborhoods and categories that have something to show.
create view public.place_facets with (security_invoker = true) as
select city, neighborhood, category, count(*)::integer as places
from public.places where published group by city, neighborhood, category;

grant select on public.place_cards, public.place_facets to anon, authenticated;
commit;
