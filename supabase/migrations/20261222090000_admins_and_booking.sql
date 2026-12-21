-- Step 1 of 2. Only adds things, so it is safe to run while the old site is live.
-- Run it before releasing the new site. Step 2 closes the old open access.

create table if not exists public.site_admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.site_admins enable row level security;
revoke all on public.site_admins from anon, authenticated;
-- Add admins by hand, with the same ids as MEDIA_ADMIN_USER_IDS:
--   insert into public.site_admins (user_id) values ('<auth.users id>');

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.site_admins where user_id = auth.uid())
$$;
revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated, service_role;

-- A signed-up user may ask for an artist profile. An admin approves it:
--   update public.artist_accounts set approved_at = now() where id = '...';
alter table public.artist_accounts add column if not exists approved_at timestamptz;

create table if not exists public.booking_requests (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  status text not null default 'new' check (status in ('new', 'contacted', 'confirmed', 'closed')),
  kind text not null check (kind in ('night', 'artist')),
  lang text not null check (lang in ('tr', 'en')),
  artist_id uuid references public.artists (id) on delete set null,
  artist_name text,
  city text not null,
  event_date date,
  venue text,
  capacity integer,
  genre text,
  budget text,
  notes text,
  name text not null,
  email text not null,
  phone text
);
create index if not exists booking_requests_created_idx on public.booking_requests (created_at desc);
create index if not exists booking_requests_email_idx on public.booking_requests (email, created_at desc);

-- Visitors never touch this table. The site's server writes with the service
-- role; admins read it and can change only the status.
alter table public.booking_requests enable row level security;
revoke all on public.booking_requests from anon, authenticated;
grant select, update (status) on public.booking_requests to authenticated;
grant select, insert, update, delete on public.booking_requests to service_role;
drop policy if exists booking_admin_read on public.booking_requests;
create policy booking_admin_read on public.booking_requests for select to authenticated using (public.is_admin());
drop policy if exists booking_admin_status on public.booking_requests;
create policy booking_admin_status on public.booking_requests for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

create or replace function public.record_artist_view(artist_uuid uuid) returns void
language sql security definer set search_path = '' as $$
  update public.artists set views_count = coalesce(views_count, 0) + 1 where id = artist_uuid
$$;
revoke all on function public.record_artist_view(uuid) from public;
grant execute on function public.record_artist_view(uuid) to anon, authenticated;

-- One ticket for whoever holds its code, instead of a readable table.
create or replace function public.get_ticket(ticket_code text)
returns table (email text, event_title text, event_date text, event_location text)
language sql stable security definer set search_path = '' as $$
  select t.email::text, t.event_title::text, t.event_date::text, t.event_location::text
  from public.tickets t where t.code::text = ticket_code limit 1
$$;
revoke all on function public.get_ticket(text) from public;
grant execute on function public.get_ticket(text) to anon, authenticated;
