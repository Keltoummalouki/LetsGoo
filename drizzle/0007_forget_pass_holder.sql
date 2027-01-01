-- Also covers passes. An unpaid one is dropped. A paid one keeps working by its code,
-- without saying whose it is.
create or replace function forget_guest() returns trigger
language plpgsql set search_path = '' as $$
begin
  update public.bookings set status = 'cancelled', cancelled_by = 'guest'
  where user_id = old.id and status = 'confirmed' and starts_at > now();
  update public.bookings set name = '', phone = '', note = '' where user_id = old.id;
  update public.passes set status = 'cancelled', cancelled_by = 'guest'
  where user_id = old.id and status = 'waiting';
  update public.passes set name = '', phone = '' where user_id = old.id;
  return old;
end;
$$;
