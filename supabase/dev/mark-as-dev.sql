-- DEV ONLY. Run once in the dev project, and never in production.
-- The other files in this folder refuse to run in a project without this mark.
create schema if not exists this_is_dev;
