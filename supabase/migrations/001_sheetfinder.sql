-- SheetFinder — Supabase Postgres schema.
--
-- Every table is isolated per workspace (UUID). The app is "tanpa akun": the browser keeps the
-- workspace id in localStorage and sends it as the `X-Workspace-Id` header. There is no
-- Every table carries a workspace_id foreign key; that filter on every query and RPC is what
-- guarantees two workspaces can never read or touch each other's rows.
--
-- Security model (keep in mind before changing anything here):
--   * The API calls PostgREST exclusively with the service role key from the server. That key is
--     never exposed to the browser (the frontend only knows VITE_API_URL + its workspace id).
--   * RLS is enabled with NO policies on purpose: with anon/authenticated keys the tables are
--     completely closed, so a leaked public key cannot dump other workspaces. The service role
--     bypasses RLS (and we also REVOKE the default PUBLIC/anon/authenticated grants below).
--
-- Run this file once in Supabase Studio → SQL Editor (or `supabase db push`). It is idempotent.

-- ---------------------------------------------------------------- updated_at helper
create or replace function public.sf_set_updated_at()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  -- Only bump when the statement did not set updated_at itself (restores of backups/seed keep
  -- their recorded timestamps; normal edits, which pass updated_at = now(), still bump it).
  if new.updated_at is not distinct from old.updated_at then
    new.updated_at = now();
  end if;
  return new;
end;
$$;

-- ---------------------------------------------------------------- workspaces
create table if not exists public.workspaces (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now()
);

comment on table public.workspaces is
  'Satu baris per workspace anonim SheetFinder. UUID dibuat browser (localStorage) atau server lewat sf_create_workspace().';

-- ---------------------------------------------------------------- spreadsheets
create table if not exists public.spreadsheets (
  id bigint generated always as identity primary key,
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  name text not null,
  job text not null,
  source_type text not null default 'link',
  location_path text not null,
  drive_file_id text,
  tags text[] not null default '{}',
  notes text not null default '',
  location_status text not null default 'unchecked',
  open_count integer not null default 0,
  last_opened_at timestamptz,
  last_verified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint spreadsheets_name_not_blank check (length(btrim(name)) > 0),
  constraint spreadsheets_job_not_blank check (length(btrim(job)) > 0),
  constraint spreadsheets_source_type_valid check (source_type in ('local', 'link')),
  constraint spreadsheets_location_path_not_blank check (length(btrim(location_path)) > 0),
  constraint spreadsheets_location_status_valid check (location_status in ('ok', 'missing', 'unchecked', 'link')),
  constraint spreadsheets_open_count_non_negative check (open_count >= 0),
  -- A local file never has a Drive file id; a link may or may not point to Google Drive.
  constraint spreadsheets_drive_file_id_only_for_link check (drive_file_id is null or source_type = 'link'),
  -- Mirrors the API's link/local rules: links are always healthy and carry no verification time.
  constraint spreadsheets_link_status_is_link check (
    source_type <> 'link' or (location_status = 'link' and last_verified_at is null)
  )
);

comment on column public.spreadsheets.source_type is 'local = file lokal di disk, link = URL online (Google Drive / OneDrive / lainnya)';
comment on column public.spreadsheets.location_path is 'Path absolut Windows (local) atau URL lengkap http/https (link).';
comment on column public.spreadsheets.drive_file_id is 'ID file Google Drive dari extractDriveFileId(location_path) saat source_type = link; NULL untuk local atau link non-Drive.';
comment on column public.spreadsheets.tags is 'Daftar tag huruf kecil, unik, maksimal 10.';
comment on column public.spreadsheets.job is 'Selalu diisi nama kanonik dari tabel jobs (sync via RPC atomik).';

-- Left behind by early drafts of this migration (location_type / location).
alter table public.spreadsheets drop column if exists location_type;
alter table public.spreadsheets drop column if exists location;

drop trigger if exists trg_sheetfinder_spreadsheets_updated_at on public.spreadsheets;
create trigger trg_sheetfinder_spreadsheets_updated_at
  before update on public.spreadsheets
  for each row execute function public.sf_set_updated_at();

-- Index utama: daftar per workspace, urut terbaru (GET /api/spreadsheets).
create index if not exists idx_spreadsheets_workspace_updated_at
  on public.spreadsheets (workspace_id, updated_at desc);
create index if not exists idx_spreadsheets_workspace_created_at on public.spreadsheets (workspace_id, created_at desc);
create index if not exists idx_spreadsheets_workspace_job on public.spreadsheets (workspace_id, lower(job));
create index if not exists idx_spreadsheets_workspace_location_key on public.spreadsheets (workspace_id, lower(btrim(location_path)));
-- Pencarian workspace tidak pernah melihat baris workspace lain, termasuk saat hitung agregat.
create index if not exists idx_spreadsheets_workspace_open_count
  on public.spreadsheets (workspace_id, last_opened_at desc nulls last, name);

-- ---------------------------------------------------------------- jobs (daftar pekerjaan/proyek yang dikelola)
create table if not exists public.jobs (
  id bigint generated always as identity primary key,
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  name text not null,
  created_at timestamptz not null default now(),

  constraint jobs_name_not_blank check (length(btrim(name)) > 0)
);

comment on table public.jobs is 'Daftar pekerjaan/proyek per workspace (termasuk yang belum dipakai spreadsheet).';

create unique index if not exists uq_jobs_workspace_name
  on public.jobs (workspace_id, lower(name));
create index if not exists idx_jobs_workspace on public.jobs (workspace_id);

-- ---------------------------------------------------------------- RLS + grants
-- Service role bypasses RLS; anon/authenticated get nothing (no policies) and the default
-- Supabase grants are revoked explicitly so the API key alone can never read these tables.
alter table public.workspaces enable row level security;
alter table public.spreadsheets enable row level security;
alter table public.jobs enable row level security;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke all on table public.workspaces, public.spreadsheets, public.jobs from anon';
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    execute 'revoke all on table public.workspaces, public.spreadsheets, public.jobs from authenticated';
  end if;
  revoke all on table public.workspaces, public.spreadsheets, public.jobs from public;
end;
$$;

-- ---------------------------------------------------------------- API helper RPCs
-- Functions are public (PostgREST needs execute for the service role) but every one is
-- workspace-scoped: the workspace id must be passed explicitly and is part of each filter.

create or replace function public.sf_create_workspace(p_id uuid default null)
returns table (id uuid, created_at timestamptz)
language plpgsql
security definer
set search_path = public, pg_temp
as $fn$
declare
  v_id uuid := coalesce(p_id, gen_random_uuid());
  v_created timestamptz;
begin
  insert into public.workspaces as w (id)
  values (v_id)
  on conflict on constraint workspaces_pkey do nothing;

  select w.created_at into v_created
  from public.workspaces w
  where w.id = v_id;

  return query select v_id, v_created;
end;
$fn$;

-- Atomic: register the job (case-insensitive, first casing wins) and insert the entry.
create or replace function public.sf_create_spreadsheet(
  p_workspace_id uuid,
  p_name text,
  p_job text,
  p_source_type text,
  p_location_path text,
  p_drive_file_id text,
  p_tags text[],
  p_notes text,
  p_location_status text,
  p_last_verified_at timestamptz,
  p_created_at timestamptz,
  p_updated_at timestamptz
)
returns setof public.spreadsheets
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_job text;
  v_row public.spreadsheets;
begin
  insert into public.jobs (workspace_id, name, created_at)
  values (p_workspace_id, p_job, p_created_at)
  on conflict (workspace_id, lower(name)) do nothing;

  select j.name into v_job
  from public.jobs j
  where j.workspace_id = p_workspace_id and lower(j.name) = lower(p_job)
  limit 1;

  if v_job is null then
    raise exception 'JOB_LOOKUP_FAILED' using errcode = 'P0001';
  end if;

  insert into public.spreadsheets (
    workspace_id, name, job, source_type, location_path, drive_file_id, tags, notes,
    location_status, open_count, last_opened_at, last_verified_at, created_at, updated_at
  )
  values (
    p_workspace_id, p_name, v_job, p_source_type, p_location_path, p_drive_file_id, coalesce(p_tags, '{}'), coalesce(p_notes, ''),
    p_location_status, 0, null, p_last_verified_at, p_created_at, p_updated_at
  )
  returning * into v_row;

  return next v_row;
end;
$$;

-- Atomic: ensure the job then overwrite the editable fields of one workspace's entry.
create or replace function public.sf_update_spreadsheet(
  p_workspace_id uuid,
  p_id bigint,
  p_name text,
  p_job text,
  p_source_type text,
  p_location_path text,
  p_drive_file_id text,
  p_tags text[],
  p_notes text,
  p_location_status text,
  p_last_verified_at timestamptz
)
returns setof public.spreadsheets
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_job text;
begin
  insert into public.jobs (workspace_id, name, created_at)
  values (p_workspace_id, p_job, now())
  on conflict (workspace_id, lower(name)) do nothing;

  select j.name into v_job
  from public.jobs j
  where j.workspace_id = p_workspace_id and lower(j.name) = lower(p_job)
  limit 1;

  if v_job is null then
    raise exception 'JOB_LOOKUP_FAILED' using errcode = 'P0001';
  end if;

  return query
  update public.spreadsheets s
     set name = p_name,
         job = v_job,
         source_type = p_source_type,
         location_path = p_location_path,
         drive_file_id = p_drive_file_id,
         tags = coalesce(p_tags, '{}'),
         notes = coalesce(p_notes, ''),
         location_status = p_location_status,
         last_verified_at = p_last_verified_at,
         updated_at = now()
   where s.workspace_id = p_workspace_id and s.id = p_id
  returning s.*;
end;
$$;

-- Increments open_count atomically (no lost updates when two tabs open the same entry).
create or replace function public.sf_record_open(p_workspace_id uuid, p_id bigint, p_at timestamptz)
returns setof public.spreadsheets
language sql
security definer
set search_path = public, pg_temp
as $$
  update public.spreadsheets s
     set open_count = s.open_count + 1,
         last_opened_at = p_at
   where s.workspace_id = p_workspace_id and s.id = p_id
  returning s.*;
$$;

-- Atomic job rename: move every spreadsheet of the workspace to the new name, then rename the job.
-- p_force_allows_case_change mirrors the old behavior: renaming to the same job with a different
-- casing is allowed; renaming to another existing job raises 'DUPLICATE_JOB'.
drop function if exists public.sf_rename_job(uuid, bigint, text);
create or replace function public.sf_rename_job(p_workspace_id uuid, p_job_id bigint, p_new_name text)
returns table (updated integer, job_id bigint, job_name text, job_created_at timestamptz, job_count integer)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_old text;
  v_created timestamptz;
  v_dup_id bigint;
  v_dup_name text;
  v_updated integer;
begin
  select j.name, j.created_at into v_old, v_created
  from public.jobs j
  where j.workspace_id = p_workspace_id and j.id = p_job_id
  for update;
  if not found then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;

  select j.id, j.name into v_dup_id, v_dup_name
  from public.jobs j
  where j.workspace_id = p_workspace_id and lower(j.name) = lower(p_new_name) and j.id <> p_job_id
  limit 1;
  if v_dup_id is not null then
    raise exception 'DUPLICATE_JOB:%', v_dup_name using errcode = 'P0001';
  end if;

  update public.spreadsheets s
     set job = p_new_name
   where s.workspace_id = p_workspace_id and lower(s.job) = lower(v_old);
  get diagnostics v_updated = row_count;

  update public.jobs j
     set name = p_new_name
   where j.workspace_id = p_workspace_id and j.id = p_job_id;

  return query
  select v_updated,
         p_job_id,
         p_new_name,
         v_created,
         (select count(*)::integer from public.spreadsheets s where s.workspace_id = p_workspace_id and lower(s.job) = lower(p_new_name));
end;
$$;

-- Atomic job delete: without a move target an in-use job raises JOB_IN_USE:<count>; with one,
-- the workspace's spreadsheets are reassigned first, then the job row is removed.
create or replace function public.sf_delete_job(p_workspace_id uuid, p_job_id bigint, p_move_to text default null)
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_name text;
  v_count integer;
  v_target_name text;
  v_moved integer := 0;
begin
  select j.name into v_name
  from public.jobs j
  where j.workspace_id = p_workspace_id and j.id = p_job_id
  for update;
  if not found then
    raise exception 'NOT_FOUND' using errcode = 'P0001';
  end if;

  select count(*)::integer into v_count
  from public.spreadsheets s
  where s.workspace_id = p_workspace_id and lower(s.job) = lower(v_name);

  if v_count > 0 then
    if p_move_to is null or btrim(p_move_to) = '' then
      raise exception 'JOB_IN_USE:%', v_count using errcode = 'P0001';
    end if;

    select j.name into v_target_name
    from public.jobs j
    where j.workspace_id = p_workspace_id and lower(j.name) = lower(btrim(p_move_to))
    limit 1;

    if v_target_name is null then
      raise exception 'MOVE_TARGET_NOT_FOUND' using errcode = 'P0001';
    end if;
    if lower(v_target_name) = lower(v_name) then
      raise exception 'INVALID_MOVE_TARGET' using errcode = 'P0001';
    end if;

    update public.spreadsheets s
       set job = v_target_name
     where s.workspace_id = p_workspace_id and lower(s.job) = lower(v_name);
    get diagnostics v_moved = row_count;
  end if;

  delete from public.jobs j where j.workspace_id = p_workspace_id and j.id = p_job_id;
  return v_moved;
end;
$$;

revoke all on function public.sf_create_workspace(uuid) from public;
revoke all on function public.sf_create_spreadsheet(uuid, text, text, text, text, text, text[], text, text, timestamptz, timestamptz, timestamptz) from public;
revoke all on function public.sf_update_spreadsheet(uuid, bigint, text, text, text, text, text, text[], text, text, timestamptz) from public;
revoke all on function public.sf_record_open(uuid, bigint, timestamptz) from public;
revoke all on function public.sf_rename_job(uuid, bigint, text) from public;
revoke all on function public.sf_delete_job(uuid, bigint, text) from public;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    execute 'grant execute on function public.sf_create_workspace(uuid) to service_role';
    execute 'grant execute on function public.sf_create_spreadsheet(uuid, text, text, text, text, text, text[], text, text, timestamptz, timestamptz, timestamptz) to service_role';
    execute 'grant execute on function public.sf_update_spreadsheet(uuid, bigint, text, text, text, text, text, text[], text, text, timestamptz) to service_role';
    execute 'grant execute on function public.sf_record_open(uuid, bigint, timestamptz) to service_role';
    execute 'grant execute on function public.sf_rename_job(uuid, bigint, text) to service_role';
    execute 'grant execute on function public.sf_delete_job(uuid, bigint, text) to service_role';
    execute 'grant all on table public.workspaces, public.spreadsheets, public.jobs to service_role';
    execute 'grant usage, select on all sequences in schema public to service_role';
  end if;
end;
$$;

-- ---------------------------------------------------------------- PostgREST schema cache
notify pgrst, 'reload schema';
