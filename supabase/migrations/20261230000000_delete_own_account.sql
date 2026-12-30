-- Members can delete their own account, as law 09-08 and the privacy page promise.
begin;

-- Also removes saved places and reviews, through their foreign keys, and the copies
-- that casablanca-places.sql keeps in its private backup schema.
create function public.erase_account(account_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if to_regclass('backup_20261230.reviews') is not null then
    execute 'delete from backup_20261230.reviews where user_id = $1' using account_id;
  end if;
  if to_regclass('backup_20261230.favorites') is not null then
    execute 'delete from backup_20261230.favorites where user_id = $1' using account_id;
  end if;
  delete from auth.users where id = account_id;
  if not found then raise exception 'Account no longer exists.'; end if;
end;
$$;
-- Only the two functions below may call it.
revoke all on function public.erase_account(uuid) from public, anon, authenticated;

create function public.delete_own_account()
returns void language plpgsql security definer set search_path = '' as $$
begin
  -- Suspended members cannot erase the suspension by deleting and signing up again.
  if auth.uid() is null or not public.account_active() then raise insufficient_privilege; end if;
  if public.is_admin() then
    raise exception 'Administrator accounts cannot be deleted here.';
  end if;
  -- A session left open on a shared device is not enough: the password is asked again.
  if not exists (select 1 from auth.users
    where id = auth.uid() and last_sign_in_at > now() - interval '5 minutes') then
    raise exception 'Enter your password again to delete your account.';
  end if;
  perform public.erase_account(auth.uid());
end;
$$;
revoke all on function public.delete_own_account() from public, anon;
grant execute on function public.delete_own_account() to authenticated;

create or replace function public.admin_delete_account(account_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise insufficient_privilege; end if;
  if account_id = auth.uid() or exists
    (select 1 from public.admins where user_id = account_id) then
    raise exception 'Administrator accounts cannot be deleted here.';
  end if;
  perform public.erase_account(account_id);
end;
$$;
commit;
