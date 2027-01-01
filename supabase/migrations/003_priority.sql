-- 003: File priority badge (urgent / biasa)
--
-- Every spreadsheet gets a priority flag shown as a badge on cards/rows and editable from
-- the detail popup. Existing rows default to 'normal' (Biasa). Run after 002_todos.sql.
-- Idempotent.

alter table public.spreadsheets
  add column if not exists priority text not null default 'normal';

alter table public.spreadsheets
  drop constraint if exists spreadsheets_priority_valid;

-- Keep this constraint forward-compatible because local/dev databases replay every migration
-- on boot; 004_priority_levels.sql narrows the allowed values to the final four levels.
alter table public.spreadsheets
  add constraint spreadsheets_priority_valid check (priority in ('urgent', 'normal', 'penting', 'biasa', 'nanti'));

comment on column public.spreadsheets.priority is
  'Prioritas file: urgent = pekerjaan penting, normal = biasa.';

-- Replace the create/update RPCs so p_priority is persisted atomically with the other fields.
drop function if exists public.sf_create_spreadsheet(
  uuid, text, text, text, text, text, text[], jsonb, text, timestamptz, timestamptz, timestamptz
);

create or replace function public.sf_create_spreadsheet(
  p_workspace_id uuid,
  p_name text,
  p_job text,
  p_source_type text,
  p_location_path text,
  p_drive_file_id text,
  p_tags text[],
  p_todos jsonb,
  p_location_status text,
  p_last_verified_at timestamptz,
  p_created_at timestamptz,
  p_updated_at timestamptz,
  p_priority text default 'normal'
)
returns setof public.spreadsheets
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_job text;
  v_row public.spreadsheets;
  v_priority text := case when lower(coalesce(p_priority, 'normal')) = 'urgent' then 'urgent' else 'normal' end;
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
    workspace_id, name, job, source_type, location_path, drive_file_id, tags, notes, todos,
    location_status, open_count, last_opened_at, last_verified_at, created_at, updated_at, priority
  )
  values (
    p_workspace_id, p_name, v_job, p_source_type, p_location_path, p_drive_file_id, coalesce(p_tags, '{}'), '',
    case when jsonb_typeof(coalesce(p_todos, '[]'::jsonb)) = 'array' then coalesce(p_todos, '[]'::jsonb) else '[]'::jsonb end,
    p_location_status, 0, null, p_last_verified_at, p_created_at, p_updated_at, v_priority
  )
  returning * into v_row;

  return next v_row;
end;
$$;

drop function if exists public.sf_update_spreadsheet(
  uuid, bigint, text, text, text, text, text, text[], jsonb, text, timestamptz
);

create or replace function public.sf_update_spreadsheet(
  p_workspace_id uuid,
  p_id bigint,
  p_name text,
  p_job text,
  p_source_type text,
  p_location_path text,
  p_drive_file_id text,
  p_tags text[],
  p_todos jsonb,
  p_location_status text,
  p_last_verified_at timestamptz,
  p_priority text default 'normal'
)
returns setof public.spreadsheets
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_job text;
  v_priority text := case when lower(coalesce(p_priority, 'normal')) = 'urgent' then 'urgent' else 'normal' end;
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
         notes = '',
         todos = case when jsonb_typeof(coalesce(p_todos, '[]'::jsonb)) = 'array' then coalesce(p_todos, '[]'::jsonb) else '[]'::jsonb end,
         location_status = p_location_status,
         last_verified_at = p_last_verified_at,
         priority = v_priority,
         updated_at = now()
   where s.workspace_id = p_workspace_id and s.id = p_id
  returning s.*;
end;
$$;

revoke all on function public.sf_create_spreadsheet(uuid, text, text, text, text, text, text[], jsonb, text, timestamptz, timestamptz, timestamptz, text) from public;
revoke all on function public.sf_update_spreadsheet(uuid, bigint, text, text, text, text, text, text[], jsonb, text, timestamptz, text) from public;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    execute 'grant execute on function public.sf_create_spreadsheet(uuid, text, text, text, text, text, text[], jsonb, text, timestamptz, timestamptz, timestamptz, text) to service_role';
    execute 'grant execute on function public.sf_update_spreadsheet(uuid, bigint, text, text, text, text, text, text[], jsonb, text, timestamptz, text) to service_role';
  end if;
end;
$$;

notify pgrst, 'reload schema';
