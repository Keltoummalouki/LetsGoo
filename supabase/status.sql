-- DEV and PRODUCTION. Shows what is installed in this project. Changes nothing.
select file, case when installed then 'installed' else 'MISSING - run it' end as status
from (values
  ('migrations/20260912180000_initial_schema.sql', to_regclass('public.places') is not null),
  ('migrations/20261102000000_account_moderation.sql', to_regprocedure('public.account_active()') is not null),
  ('migrations/20261102010000_place_visit.sql', exists (select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'places' and column_name = 'visit')),
  ('migrations/20261102020000_reviews_deals.sql', exists (select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'deals' and column_name = 'weekdays')),
  ('migrations/20261229000000_admin_dashboard.sql', to_regclass('public.cities') is not null),
  ('migrations/20261230000000_delete_own_account.sql', to_regprocedure('public.delete_own_account()') is not null),
  ('migrations/20261230010000_reviews_and_search.sql', to_regclass('public.place_cards') is not null)
) as files(file, installed)
union all
select 'This project is', case when to_regnamespace('this_is_dev') is null
  then 'not marked as dev' else 'marked as dev' end
order by file;
