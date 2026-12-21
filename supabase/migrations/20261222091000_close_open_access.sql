-- Step 2 of 2. Run after the new site is live and at least one admin is listed.
-- Replaces every existing write policy on these tables, whatever its name, so
-- that a signed-up account is no longer an editor. Public reading stays.

do $$ begin
  if not exists (select 1 from public.site_admins) then
    raise exception 'Add an admin to public.site_admins first. Otherwise nobody can edit the site.';
  end if;
end $$;

do $$
declare
  item record;
  target text;
begin
  -- Site content: everyone keeps their current read access, only admins write.
  foreach target in array array['artists','sets','our_work_projects','radio_schedule_weekly','blogs','events','tracks','thisweek'] loop
    continue when to_regclass('public.' || target) is null;
    execute format('alter table public.%I enable row level security', target);
    for item in select policyname, cmd from pg_policies where schemaname = 'public' and tablename = target and cmd <> 'SELECT' loop
      execute format('drop policy %I on public.%I', item.policyname, target);
    end loop;
    execute format('grant select, insert, update, delete on public.%I to authenticated', target);
    execute format('create policy admin_write on public.%I for all to authenticated using (public.is_admin()) with check (public.is_admin())', target);
  end loop;

  -- Applications and tickets hold personal data: no reading for ordinary accounts.
  foreach target in array array['open_spectrum_applications','tickets'] loop
    continue when to_regclass('public.' || target) is null;
    execute format('alter table public.%I enable row level security', target);
    for item in select policyname from pg_policies where schemaname = 'public' and tablename = target
      and (cmd <> 'INSERT' or target <> 'tickets') loop
      execute format('drop policy %I on public.%I', item.policyname, target);
    end loop;
    execute format('create policy admin_read on public.%I for select to authenticated using (public.is_admin())', target);
  end loop;

  -- Files: nobody but admins may change or delete. See the release note for tickets.
  for item in select policyname, cmd, coalesce(qual, '') || coalesce(with_check, '') as rule
    from pg_policies where schemaname = 'storage' and tablename = 'objects' and cmd <> 'SELECT'
  loop
    continue when item.cmd = 'INSERT' and item.rule like '%tickets%';
    execute format('drop policy %I on storage.objects', item.policyname);
  end loop;
  create policy admin_media on storage.objects for all to authenticated
    using (public.is_admin() and bucket_id <> 'tickets') with check (public.is_admin() and bucket_id <> 'tickets');
end $$;

-- A FOR ALL policy dropped above may also have been the only read rule.
do $$
declare target text;
begin
  foreach target in array array['artists','sets','our_work_projects','radio_schedule_weekly','thisweek','events','tracks','blogs'] loop
    continue when to_regclass('public.' || target) is null;
    continue when target in ('events','tracks') and exists (
      select 1 from pg_policies where schemaname = 'public' and tablename = target and cmd = 'SELECT' and policyname <> 'public_read');
    execute format('drop policy if exists public_read on public.%I', target);
    execute format('create policy public_read on public.%I for select using (%s)', target,
      case target when 'blogs' then $rule$status = 'published'$rule$ else 'true' end);
  end loop;
end $$;

-- Artists with an approved account may edit their own profile text and sets.
drop policy if exists artist_accounts_insert_self on public.artist_accounts;
create policy artist_accounts_insert_self on public.artist_accounts for insert to authenticated
  with check (auth.uid() = user_id and approved_at is null
    and coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) is false);

create or replace function public.owns_artist(artist uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.artist_accounts
    where user_id = auth.uid() and artist_id = artist and approved_at is not null)
$$;
revoke all on function public.owns_artist(uuid) from public;
grant execute on function public.owns_artist(uuid) to authenticated;

create policy owner_update on public.artists for update to authenticated
  using (public.owns_artist(id)) with check (public.owns_artist(id));
create policy owner_insert on public.sets for insert to authenticated with check (public.owns_artist(artist_id));

-- Owners cannot rename themselves, change their address or become residents.
create or replace function public.keep_artist_identity() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user in ('anon', 'authenticated') and not public.is_admin() then
    new.name := old.name;
    new.slug := old.slug;
    new.featured := old.featured;
    new.views_count := old.views_count;
  end if;
  return new;
end $$;
drop trigger if exists keep_artist_identity on public.artists;
create trigger keep_artist_identity before update on public.artists
  for each row execute function public.keep_artist_identity();

-- Weekly maintenance runs with the service role.
do $$ begin
  if to_regprocedure('public.archive_old_radio_schedules()') is not null then
    revoke execute on function public.archive_old_radio_schedules() from public, anon, authenticated;
    grant execute on function public.archive_old_radio_schedules() to service_role;
  end if;
end $$;
