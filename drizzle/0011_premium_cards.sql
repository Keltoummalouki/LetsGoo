-- The same view as in 0001, with whether the place's business is premium today in Casablanca.
-- The date itself stays private.
create or replace view place_cards as
select p.id, p.slug, p.name, p.category, p.neighborhood, p.city, p.address, p.price, p.image,
  p.activities, p.audience, p.outdoor, p.kid_friendly, p.transport, p.parking,
  nullif(lower(btrim(p.visit->>'franchise')), '') as franchise,
  public.search_text(concat_ws(' ', p.name, p.description, p.activities, p.neighborhood, p.city, p.category)) as search_text,
  r.review_count, r.rating,
  coalesce(o.premium_until >= (now() at time zone 'Africa/Casablanca')::date, false) as premium
from places p
left join owners o on o.id = p.owner_id
cross join lateral (
  select count(*)::integer as review_count, avg(v.rating)::double precision as rating
  from reviews v where v.place_id = p.id and v.status = 'published'
) r
where p.published and o.suspended is not true;
