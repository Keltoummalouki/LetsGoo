-- Deleting an account frees the times its owner had booked, and clears their details
-- from past bookings. What was sold stays, without saying to whom.
create function forget_guest() returns trigger
language plpgsql set search_path = '' as $$
begin
  update public.bookings set status = 'cancelled', cancelled_by = 'guest'
  where user_id = old.id and status = 'confirmed' and starts_at > now();
  update public.bookings set name = '', phone = '', note = '' where user_id = old.id;
  return old;
end;
$$;
--> statement-breakpoint
create trigger forget_guest before delete on users
for each row execute function forget_guest();
