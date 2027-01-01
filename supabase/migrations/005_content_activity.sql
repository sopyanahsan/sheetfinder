-- 005: Content-change activity tracking for the Activity Heatmap
--
-- The heatmap only counts a day when a file was opened AND its content changed since the last
-- seen revision (a different content hash). Opening without changing content records nothing.
--
--   * spreadsheets.content_hash / content_seen_at — last known content fingerprint of the file.
--   * content_updates — running total of valid content updates per entry.
--   * activity_days — one row per (workspace, day) with the number of valid updates that day.
--   * sf_record_content_update(p_workspace_id, p_id, p_at, p_hash) — atomic: bumps the entry's
--     counters AND the day bucket, only when the hash differs from the stored one.
--
-- Run after 004_priority_levels.sql. Idempotent (safe to re-run).

alter table public.spreadsheets
  add column if not exists content_hash text,
  add column if not exists content_kind text,
  add column if not exists content_seen_at timestamptz,
  add column if not exists content_updates integer not null default 0;

alter table public.spreadsheets
  drop constraint if exists spreadsheets_content_updates_non_negative;
alter table public.spreadsheets
  add constraint spreadsheets_content_updates_non_negative check (content_updates >= 0);

comment on column public.spreadsheets.content_hash is
  'Fingerprint isi file terakhir yang tercatat (shared/file-content.js). NULL = belum pernah terlihat.';
comment on column public.spreadsheets.content_updates is
  'Jumlah update isi valid (dibuka dan hash isi berubah) untuk entri ini.';

create table if not exists public.activity_days (
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  day date not null,
  updates integer not null default 0,
  updated_at timestamptz not null default now(),
  constraint activity_days_updates_non_negative check (updates >= 0),
  primary key (workspace_id, day)
);

comment on table public.activity_days is
  'Hitungan update isi valid per hari (tanggal lokal server/client yang dikirim saat update) untuk heatmap aktivitas.';

-- Bucket lookup: one workspace's days ordered by date.
create index if not exists idx_activity_days_workspace_day
  on public.activity_days (workspace_id, day);

alter table public.activity_days enable row level security;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke all on table public.activity_days from anon';
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    execute 'revoke all on table public.activity_days from authenticated';
  end if;
  revoke all on table public.activity_days from public;
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    execute 'grant all on table public.activity_days to service_role';
  end if;
end;
$$;

drop function if exists public.sf_record_content_update(uuid, bigint, timestamptz, text);
drop function if exists public.sf_record_content_update(uuid, bigint, timestamptz, text, text);

-- Atomic open recorder with content fingerprint. EVERY open bumps open_count and last_opened_at;
-- the content update counters (content_updates + the activity_days bucket for p_at's UTC date)
-- only bump when p_hash differs from the stored revision. Returns jsonb:
--   { found: false }                          when the entry does not exist
--   { found: true, changed: bool, item: row } otherwise (item is the updated spreadsheet row)
create or replace function public.sf_record_content_update(
  p_workspace_id uuid,
  p_id bigint,
  p_at timestamptz,
  p_hash text,
  p_kind text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $fn$
declare
  v_prev text;
  v_changed boolean;
  v_item jsonb;
  v_day date;
begin
  select s.content_hash into v_prev
  from public.spreadsheets s
  where s.workspace_id = p_workspace_id and s.id = p_id
  for update;

  if not found then
    return jsonb_build_object('found', false);
  end if;

  -- Valid content update = open AND a new non-empty fingerprint different from the last one.
  -- Same hash (or no fingerprint at all) = open without change: only the open counter moves.
  v_changed := p_hash is not null and btrim(p_hash) <> '' and v_prev is distinct from p_hash;

  update public.spreadsheets s
     set open_count = s.open_count + 1,
         last_opened_at = p_at,
         content_hash = case when v_changed then p_hash else s.content_hash end,
         content_kind = case when v_changed then coalesce(p_kind, s.content_kind) else s.content_kind end,
         content_seen_at = case when v_changed then p_at else s.content_seen_at end,
         content_updates = case when v_changed then s.content_updates + 1 else s.content_updates end
   where s.workspace_id = p_workspace_id and s.id = p_id
  returning to_jsonb(s.*) into v_item;

  if v_changed then
    -- Bucket by the calendar day of p_at in UTC (independent of the session TimeZone).
    v_day := (p_at at time zone 'UTC')::date;
    insert into public.activity_days (workspace_id, day, updates, updated_at)
    values (p_workspace_id, v_day, 1, p_at)
    on conflict (workspace_id, day)
    do update set updates = public.activity_days.updates + 1, updated_at = excluded.updated_at;
  end if;

  return jsonb_build_object('found', true, 'changed', v_changed, 'item', v_item);
end;
$fn$;

-- Tracks the content fingerprint of an entry without counting an update (used when a file is
-- first catalogued or changed outside an open, e.g. after verification).
create or replace function public.sf_touch_content_hash(
  p_workspace_id uuid,
  p_id bigint,
  p_at timestamptz,
  p_hash text
)
returns setof public.spreadsheets
language plpgsql
security definer
set search_path = public, pg_temp
as $fn$
declare
  v_row public.spreadsheets;
begin
  update public.spreadsheets s
     set content_hash = p_hash,
         content_seen_at = p_at
   where s.workspace_id = p_workspace_id and s.id = p_id
  returning s.* into v_row;
  if found then
    return next v_row;
  end if;
end;
$fn$;

revoke all on function public.sf_record_content_update(uuid, bigint, timestamptz, text, text) from public;
revoke all on function public.sf_touch_content_hash(uuid, bigint, timestamptz, text) from public;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    execute 'grant execute on function public.sf_record_content_update(uuid, bigint, timestamptz, text, text) to service_role';
    execute 'grant execute on function public.sf_touch_content_hash(uuid, bigint, timestamptz, text) to service_role';
  end if;
end;
$$;

notify pgrst, 'reload schema';
