-- 002: Todolist checklist replaces Catatan (notes)
--
-- Each spreadsheet now stores a JSON array of todo items:
--   [{ "id": "todo-…", "text": "…", "done": false }, …]  (max 50 items, 200 chars each)
-- Existing Catatan rows are converted into unchecked todo items (one per line / wrapped to
-- 200 chars) so no text is lost; the legacy notes column stays but is cleared and unused.
-- Run after 001_sheetfinder.sql. Idempotent.

alter table public.spreadsheets
  add column if not exists todos jsonb not null default '[]'::jsonb;

comment on column public.spreadsheets.todos is
  'Todo list checklist: JSON array of {id,text,done}; max 50 item, teks maks 200 karakter.';

do $$
declare
  r record;
  v_lines text[];
  v_line text;
  v_rest text;
  v_cut integer;
  v_items jsonb := '[]'::jsonb;
  v_idx integer := 0;
begin
  for r in
    select id, notes
    from public.spreadsheets
    where btrim(coalesce(notes, '')) <> ''
      and (todos is null or todos = '[]'::jsonb)
  loop
    v_items := '[]'::jsonb;
    v_idx := 0;
    v_lines := string_to_array(replace(replace(r.notes, E'\r\n', E'\n'), E'\r', E'\n'), E'\n');
    foreach v_line in array v_lines loop
      v_rest := btrim(v_line);
      while length(v_rest) > 0 and v_idx < 50 loop
        if length(v_rest) > 200 then
          v_cut := 200;
          -- Prefer breaking at the last space inside the first 200 chars.
          if position(' ' in reverse(left(v_rest, 200))) > 0 then
            v_cut := 201 - position(' ' in reverse(left(v_rest, 200)));
            if v_cut < 100 then v_cut := 200; end if;
          end if;
          v_idx := v_idx + 1;
          v_items := v_items || jsonb_build_array(jsonb_build_object(
            'id', 'legacy-' || v_idx,
            'text', btrim(left(v_rest, v_cut)),
            'done', false
          ));
          v_rest := btrim(substr(v_rest, v_cut + 1));
        else
          v_idx := v_idx + 1;
          v_items := v_items || jsonb_build_array(jsonb_build_object(
            'id', 'legacy-' || v_idx,
            'text', v_rest,
            'done', false
          ));
          v_rest := '';
        end if;
      end loop;
      exit when v_idx >= 50;
    end loop;
    update public.spreadsheets
       set todos = v_items,
           notes = ''
     where id = r.id;
  end loop;
end;
$$;

-- Clear any leftover notes that had no content to convert (whitespace only).
update public.spreadsheets set notes = '' where notes <> '';

-- Replace the create/update RPCs: p_notes (text) becomes p_todos (jsonb); notes is always ''.
drop function if exists public.sf_create_spreadsheet(
  uuid, text, text, text, text, text, text[], text, text, timestamptz, timestamptz, timestamptz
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
    workspace_id, name, job, source_type, location_path, drive_file_id, tags, notes, todos,
    location_status, open_count, last_opened_at, last_verified_at, created_at, updated_at
  )
  values (
    p_workspace_id, p_name, v_job, p_source_type, p_location_path, p_drive_file_id, coalesce(p_tags, '{}'), '',
    case when jsonb_typeof(coalesce(p_todos, '[]'::jsonb)) = 'array' then coalesce(p_todos, '[]'::jsonb) else '[]'::jsonb end,
    p_location_status, 0, null, p_last_verified_at, p_created_at, p_updated_at
  )
  returning * into v_row;

  return next v_row;
end;
$$;

drop function if exists public.sf_update_spreadsheet(
  uuid, bigint, text, text, text, text, text, text[], text, text, timestamptz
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
         notes = '',
         todos = case when jsonb_typeof(coalesce(p_todos, '[]'::jsonb)) = 'array' then coalesce(p_todos, '[]'::jsonb) else '[]'::jsonb end,
         location_status = p_location_status,
         last_verified_at = p_last_verified_at,
         updated_at = now()
   where s.workspace_id = p_workspace_id and s.id = p_id
  returning s.*;
end;
$$;
