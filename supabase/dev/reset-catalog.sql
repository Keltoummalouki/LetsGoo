-- DEV ONLY. Empties the catalog so catalog/1-places.sql can run again.
-- Deletes every place, deal, review, saved place, category, neighborhood, and every city
-- except Casablanca. Accounts, administrators and owners stay.
begin;

do $$ begin
  if to_regnamespace('this_is_dev') is null then
    raise exception 'Stopped: this project is not marked as dev. Nothing was changed.';
  end if;
end $$;

-- Deals, reviews, reports and saved places go with their place.
delete from public.places;
delete from public.neighborhoods;
delete from public.categories;
delete from public.cities where name <> 'Casablanca';
commit;
