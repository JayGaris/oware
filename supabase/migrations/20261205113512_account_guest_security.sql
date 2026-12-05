begin;

create schema if not exists app_private;

create table if not exists app_private.username_auth_rate_limits (
  fingerprint text primary key,
  window_started_at timestamptz not null,
  attempt_count integer not null check (attempt_count >= 0)
);
alter table app_private.username_auth_rate_limits enable row level security;

grant usage on schema app_private to service_role;
revoke all on table app_private.username_auth_rate_limits from public, anon, authenticated;
grant select, insert, update, delete on table app_private.username_auth_rate_limits to service_role;

create or replace function public.consume_username_auth_attempt(p_fingerprints text[])
returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_now timestamptz := pg_catalog.clock_timestamp();
  v_fingerprint text;
  v_window_started_at timestamptz;
  v_attempt_count integer;
  v_limit integer;
begin
  if p_fingerprints is null
     or coalesce(pg_catalog.array_length(p_fingerprints, 1), 0) <> 2
     or exists (
       select 1
       from pg_catalog.unnest(p_fingerprints) as value
       where value !~ '^(ip|pair):[0-9a-f]{64}$'
     ) then
    return false;
  end if;

  -- Lock both rate-limit buckets in a stable order before checking or incrementing.
  for v_fingerprint in
    select distinct item
    from pg_catalog.unnest(p_fingerprints) as fingerprints(item)
    order by item
  loop
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_fingerprint, 0));
  end loop;

  for v_fingerprint in
    select distinct item
    from pg_catalog.unnest(p_fingerprints) as fingerprints(item)
    order by item
  loop
    select limits.window_started_at, limits.attempt_count
      into v_window_started_at, v_attempt_count
    from app_private.username_auth_rate_limits as limits
    where limits.fingerprint = v_fingerprint;

    v_limit := case when v_fingerprint like 'ip:%' then 30 else 6 end;
    if found
       and v_window_started_at > v_now - interval '10 minutes'
       and v_attempt_count >= v_limit then
      return false;
    end if;
  end loop;

  for v_fingerprint in
    select distinct item
    from pg_catalog.unnest(p_fingerprints) as fingerprints(item)
    order by item
  loop
    insert into app_private.username_auth_rate_limits as current_limit (fingerprint, window_started_at, attempt_count)
    values (v_fingerprint, v_now, 1)
    on conflict (fingerprint) do update
      set window_started_at = case
            when current_limit.window_started_at <= v_now - interval '10 minutes' then v_now
            else current_limit.window_started_at
          end,
          attempt_count = case
            when current_limit.window_started_at <= v_now - interval '10 minutes' then 1
            else current_limit.attempt_count + 1
          end;
  end loop;

  delete from app_private.username_auth_rate_limits
  where window_started_at < v_now - interval '1 day';

  return true;
end;
$function$;

revoke all on function public.consume_username_auth_attempt(text[]) from public, anon, authenticated;
grant execute on function public.consume_username_auth_attempt(text[]) to service_role;

create or replace function app_private.create_profile_for_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  requested_username text;
  fallback_username text;
begin
  requested_username := pg_catalog.lower(pg_catalog.btrim(coalesce(new.raw_user_meta_data ->> 'username', '')));
  fallback_username := 'player_' || pg_catalog.substr(pg_catalog.replace(new.id::text, '-', ''), 1, 13);

  if requested_username <> '' and requested_username !~ '^[a-z0-9_]{3,20}$' then
    raise exception 'Invalid OWARE username' using errcode = '23514';
  end if;

  if requested_username = '' then
    requested_username := fallback_username;
  end if;

  -- The profiles_username_lower_uidx index is the final authority on uniqueness.
  -- A collision aborts signup instead of silently changing the requested username.
  insert into public.profiles (id, username, display_name, is_public)
  values (
    new.id,
    requested_username,
    nullif(pg_catalog.btrim(new.raw_user_meta_data ->> 'display_name'), ''),
    not coalesce(new.is_anonymous, false)
  )
  on conflict (id) do nothing;

  insert into public.player_stats (user_id) values (new.id)
  on conflict (user_id) do nothing;

  insert into public.player_streaks (user_id) values (new.id)
  on conflict (user_id) do nothing;

  return new;
end;
$function$;

commit;
