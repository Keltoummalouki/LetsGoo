-- Deleting an account also deletes its business details, and frees its places.
-- A suspended owner stays, without contact details, so that deleting the account
-- cannot put their hidden places back online.
create function forget_owner() returns trigger
language plpgsql set search_path = '' as $$
begin
  update public.places set owner_id = null
  where owner_id = (select id from public.owners where user_id = old.id and not suspended);
  delete from public.owners where user_id = old.id and not suspended;
  update public.owners set email = '', phone = '', notes = '' where user_id = old.id;
  return old;
end;
$$;
--> statement-breakpoint
create trigger forget_owner before delete on users
for each row execute function forget_owner();
