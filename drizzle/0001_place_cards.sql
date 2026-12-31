-- Accents, capitals, hyphens and apostrophes never decide a match.
-- Keep in step with plain() in src/lib/discovery.ts. The collation makes lower() treat
-- letters such as Œ the same way whatever language the database was created with.
create function search_text(value text) returns text
language sql immutable parallel safe set search_path = '' as $$
  select translate(
    replace(replace(
      lower(regexp_replace(normalize(value, NFD), '[\u0300-\u036f]', '', 'g') collate "und-x-icu"),
      'œ', 'oe'), 'æ', 'ae'),
    '''’‘-', '    ');
$$;
--> statement-breakpoint
-- What visitors may see. Drafts and the places of suspended owners are left out here,
-- once, so no page has to remember it.
create view place_cards as
select p.id, p.slug, p.name, p.category, p.neighborhood, p.city, p.address, p.price, p.image,
  p.activities, p.audience, p.outdoor, p.kid_friendly, p.transport, p.parking,
  nullif(lower(btrim(p.visit->>'franchise')), '') as franchise,
  public.search_text(concat_ws(' ', p.name, p.description, p.activities, p.neighborhood, p.city, p.category)) as search_text,
  r.review_count, r.rating
from places p
left join owners o on o.id = p.owner_id
cross join lateral (
  select count(*)::integer as review_count, avg(v.rating)::double precision as rating
  from reviews v where v.place_id = p.id and v.status = 'published'
) r
where p.published and o.suspended is not true;
--> statement-breakpoint
-- The launch city. Neighborhoods and places without a city belong to it.
insert into cities (name) values ('Casablanca') on conflict do nothing;
