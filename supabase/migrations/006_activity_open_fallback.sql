-- 006: Activity fallback for opens whose content cannot be fingerprinted
--
-- Private/unsupported links (private Google Sheets/Drive, OneDrive, Dropbox, generic links) and
-- local files on a hosted server cannot be read from here, so content changes cannot be verified.
-- Every open of such an entry now counts as one valid activity update (heatmap + content_updates),
-- while entries with a readable fingerprint keep the strict rule: a same-hash open is NOT counted.
--
-- Run after 005_content_activity.sql. Idempotent (safe to re-run).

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
  v_has_hash boolean;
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

  v_has_hash := p_hash is not null and btrim(p_hash) <> '';

  -- With a fingerprint: a valid content update only when the hash differs from the last one
  -- (same hash = open without change, not counted). Without a fingerprint the content cannot be
  -- verified, so the open itself counts as an activity update.
  v_changed := (not v_has_hash) or (v_prev is distinct from p_hash);

  update public.spreadsheets s
     set open_count = s.open_count + 1,
         last_opened_at = p_at,
         content_hash = case when v_changed and v_has_hash then p_hash else s.content_hash end,
         content_kind = case when v_changed and v_has_hash then coalesce(p_kind, s.content_kind) else s.content_kind end,
         content_seen_at = case when v_changed and v_has_hash then p_at else s.content_seen_at end,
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

revoke all on function public.sf_record_content_update(uuid, bigint, timestamptz, text, text) from public;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    execute 'grant execute on function public.sf_record_content_update(uuid, bigint, timestamptz, text, text) to service_role';
  end if;
end;
$$;

notify pgrst, 'reload schema';
