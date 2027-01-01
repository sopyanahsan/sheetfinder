// Supabase Postgres repository. All persistence for the API goes through this module; route
// handlers never build PostgREST queries directly.
//
// Isolation: every method takes `workspaceId` (the validated X-Workspace-Id header) as its
// first argument and filters with `.eq('workspace_id', workspaceId)` (plus `.eq('id', id)` for
// single-row operations). Atomic multi-row writes go through the SQL functions defined in
// supabase/migrations/001_sheetfinder.sql — each one takes p_workspace_id and scopes every
// statement inside it to that workspace.
import { dbErrorMessage, isUniqueViolation } from './supabase.js';
import { normalizePriority } from './validate.js';
import { rpcSignal, quoteLabel, cleanMessage } from './prompt-guard.js';
import { TODO_MAX_ITEMS, TODO_TEXT_MAX, todosFromNotes } from '../shared/todos.js';

/** Derived helper (PRD: aturan_turunan.file_ext). */
export function computeFileExt(sourceType, locationPath) {
  if (sourceType === 'link') {
    try {
      const u = new URL(locationPath);
      const host = u.hostname.toLowerCase().replace(/^www\./, '');
      if (host === 'docs.google.com' && u.pathname.toLowerCase().startsWith('/spreadsheets')) return 'gs';
      return 'link';
    } catch {
      return 'link';
    }
  }
  const base = String(locationPath).split(/[\\/]/).pop() || '';
  const dot = base.lastIndexOf('.');
  if (dot <= 0 || dot === base.length - 1) return 'file';
  const ext = base.slice(dot + 1).toLowerCase();
  return /^[a-z0-9]{1,5}$/.test(ext) ? ext : 'file';
}

function tagsOf(row) {
  if (Array.isArray(row.tags)) return row.tags.filter((t) => typeof t === 'string');
  if (typeof row.tags === 'string') {
    try {
      const parsed = JSON.parse(row.tags);
      if (Array.isArray(parsed)) return parsed.filter((t) => typeof t === 'string');
    } catch {
      /* not JSON */
    }
  }
  return [];
}

/** Normalizes any ISO-ish timestamp string to UTC `...Z` (PostgREST sends `+00:00`). */
function isoOrNull(value) {
  if (value == null) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? String(value) : d.toISOString();
}

/** Normalizes the stored todos jsonb column (also falls back to legacy notes text if needed). */
function todosOf(row) {
  let list = [];
  if (Array.isArray(row.todos)) list = row.todos;
  else if (typeof row.todos === 'string') {
    try {
      const parsed = JSON.parse(row.todos);
      if (Array.isArray(parsed)) list = parsed;
    } catch {
      /* ignore malformed json */
    }
  }
  const out = [];
  const seen = new Set();
  for (const raw of list) {
    if (!raw || typeof raw !== 'object') continue;
    const text = typeof raw.text === 'string' ? raw.text.trim() : '';
    if (!text) continue;
    let id = typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : `todo-${out.length + 1}`;
    while (seen.has(id)) id = `${id}-${out.length + 1}`;
    seen.add(id);
    out.push({ id, text: text.slice(0, TODO_TEXT_MAX), done: Boolean(raw.done) });
    if (out.length >= TODO_MAX_ITEMS) break;
  }
  if (!out.length && typeof row.notes === 'string' && row.notes.trim()) return todosFromNotes(row.notes);
  return out;
}

/** Maps a `spreadsheets` row (snake_case columns) to the public camelCase API item. */
export function rowToItem(row) {
  if (!row) return null;
  const tags = tagsOf(row);
  const sourceType = row.source_type === 'local' ? 'local' : 'link';
  const locationStatus = row.location_status;
  const locationPath = row.location_path;
  const fileExt = computeFileExt(sourceType, locationPath);
  const todos = todosOf(row);
  const criteria = [
    Boolean(row.name && String(row.name).trim()),
    Boolean(row.job && String(row.job).trim()),
    sourceType === 'link' ? true : locationStatus === 'ok',
    tags.length > 0,
    todos.length > 0,
  ];
    const completeness = criteria.filter(Boolean).length;
  return {
    id: Number(row.id),
    name: row.name,
    job: row.job,
    sourceType,
    locationPath,
    driveFileId: row.drive_file_id ?? null,
    tags,
    todos,
    priority: normalizePriority(row.priority) ?? 'biasa',
    locationStatus,
    fileExt,
    completeness,
    contentHash: row.content_hash ?? null,
    contentKind: row.content_kind ?? null,
    contentUpdates: Number(row.content_updates ?? 0),
    openCount: Number(row.open_count ?? 0),
    lastOpenedAt: isoOrNull(row.last_opened_at),
    lastVerifiedAt: isoOrNull(row.last_verified_at),
    createdAt: isoOrNull(row.created_at),
    updatedAt: isoOrNull(row.updated_at),
  };
}

export function rowToJob(row, count = 0) {
  if (!row) return null;
  return {
    id: Number(row.id),
    name: row.name,
    createdAt: isoOrNull(row.created_at),
    count: Number(count),
  };
}

export function normalizeLocationKey(location) {
  return String(location ?? '').trim().toLowerCase();
}

const ITEM_COLUMNS = [
  'workspace_id', 'name', 'job', 'source_type', 'location_path', 'drive_file_id', 'tags', 'todos',
  'location_status', 'open_count', 'last_opened_at', 'last_verified_at', 'created_at', 'updated_at',
];

function itemParams(workspaceId, data) {
  return {
    p_workspace_id: workspaceId,
    p_name: data.name,
    p_job: data.job,
    p_source_type: data.sourceType,
    p_location_path: data.locationPath,
    p_drive_file_id: data.driveFileId ?? null,
    p_tags: data.tags ?? [],
    // Embedded `pgrst_body` keeps the field order stable, so replays produce identical text.
    p_todos: Array.isArray(data.todos) ? data.todos : [],
    p_priority: normalizePriority(data.priority) ?? 'biasa',
    p_location_status: data.locationStatus,
    p_last_verified_at: data.lastVerifiedAt ?? null,
    p_created_at: data.createdAt,
    p_updated_at: data.updatedAt,
  };
}

export const NO_SUPABASE_MESSAGE = 'Konfigurasi Supabase belum lengkap (SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY).';

/**
 * @param {import('@supabase/supabase-js').SupabaseClient | null} supabase
 * @param {{ missingConfig?: boolean }} [opts]
 */
export function createRepo(supabase, { missingConfig = false } = {}) {
  /** Single-item RPC helpers return SETOF (array) or a single row; normalize both. */
  const firstRow = (data) => (Array.isArray(data) ? (data[0] ?? null) : (data ?? null));

  function assertConfigured() {
    if (!supabase) {
      return { ok: false, code: 'SUPABASE_NOT_CONFIGURED', message: NO_SUPABASE_MESSAGE };
    }
    return null;
  }

  /** Maps a PostgREST error to the repo's `{ ok:false, code, message? }` shape, or null. */
  function failure(error) {
    const message = dbErrorMessage(error);
    if (message) return { ok: false, code: 'DATABASE_ERROR', message };
    return { ok: false, code: 'DATABASE_ERROR', message: 'Gagal mengakses database Supabase. Coba lagi.' };
  }

  function rpcFailure(error) {
    const sig = rpcSignal(error?.message);
    switch (sig?.code) {
      case 'NOT_FOUND':
        return { ok: false, code: 'NOT_FOUND' };
      case 'DUPLICATE_JOB': {
        const existing = cleanMessage(sig.arg || 'pekerjaan lain');
        return { ok: false, code: 'DUPLICATE_JOB', existing, message: `Pekerjaan “${quoteLabel(existing)}” sudah ada.` };
      }
      case 'JOB_IN_USE':
        return { ok: false, code: 'JOB_IN_USE', count: Number.parseInt(sig.arg, 10) || 0 };
      case 'MOVE_TARGET_NOT_FOUND':
        return { ok: false, code: 'MOVE_TARGET_NOT_FOUND' };
      case 'INVALID_MOVE_TARGET':
        return { ok: false, code: 'INVALID_MOVE_TARGET' };
      case 'JOB_LOOKUP_FAILED':
        return { ok: false, code: 'DATABASE_ERROR', message: 'Gagal menyinkronkan daftar pekerjaan. Coba lagi.' };
      default:
        if (isUniqueViolation(error)) return { ok: false, code: 'DUPLICATE_JOB' };
        return failure(error);
    }
  }

  /** Runs an RPC that is expected to return one row (SETOF or scalar) and maps errors. */
  async function rpcRow(fn, args) {
    const missing = assertConfigured();
    if (missing) return missing;
    const { data, error } = await supabase.rpc(fn, args);
    if (error) return rpcFailure(error);
    return { ok: true, data: firstRow(data) };
  }

  const repo = {
    // ---------------------------------------------------------------- workspaces
    async initWorkspace() {
      const res = await rpcRow('sf_create_workspace', { p_id: null });
      if (!res.ok) return res;
      return { ok: true, workspaceId: String(res.data.id).toLowerCase(), createdAt: isoOrNull(res.data.created_at) };
    },

    /** Registers a caller-chosen workspace UUID (idempotent: an existing row is returned untouched). */
    async createWorkspace(workspaceId) {
      const res = await rpcRow('sf_create_workspace', { p_id: workspaceId });
      if (!res.ok) return res;
      return { ok: true, data: { workspaceId: String(res.data.id).toLowerCase(), createdAt: isoOrNull(res.data.created_at) } };
    },

    async workspaceExists(workspaceId) {
      const missing = assertConfigured();
      if (missing) return missing;
      const { data, error } = await supabase
        .from('workspaces')
        .select('id')
        .eq('id', workspaceId)
        .maybeSingle();
      if (error) return failure(error);
      return { ok: true, exists: Boolean(data) };
    },

    // ---------------------------------------------------------------- spreadsheets
    async list(workspaceId) {
      const missing = assertConfigured();
      if (missing) return missing;
      const { data, error } = await supabase
        .from('spreadsheets')
        .select('*')
        .eq('workspace_id', workspaceId)
        .order('last_opened_at', { ascending: false, nullsFirst: false })
        .order('name', { ascending: true })
        .order('id', { ascending: true });
      if (error) return failure(error);
      return { ok: true, data: data.map(rowToItem) };
    },

    async get(workspaceId, id) {
      const missing = assertConfigured();
      if (missing) return missing;
      const { data, error } = await supabase
        .from('spreadsheets')
        .select('*')
        .eq('workspace_id', workspaceId)
        .eq('id', id)
        .maybeSingle();
      if (error) return failure(error);
      return { ok: true, data: rowToItem(data) };
    },

    async findByLocation(workspaceId, location) {
      const missing = assertConfigured();
      if (missing) return missing;
      const { data, error } = await supabase
        .from('spreadsheets')
        .select('*')
        .eq('workspace_id', workspaceId)
        .ilike('location_path', escapeLike(location.trim()))
        .limit(50);
      if (error) return failure(error);
      const key = normalizeLocationKey(location);
      const match = (data ?? []).find((row) => normalizeLocationKey(row.location_path) === key);
      return { ok: true, data: rowToItem(match ?? null) };
    },

    async count(workspaceId) {
      const missing = assertConfigured();
      if (missing) return missing;
      const { count, error } = await supabase
        .from('spreadsheets')
        .select('id', { count: 'exact', head: true })
        .eq('workspace_id', workspaceId);
      if (error) return failure(error);
      return { ok: true, data: Number(count ?? 0) };
    },

    async insert(workspaceId, data) {
      const res = await rpcRow('sf_create_spreadsheet', itemParams(workspaceId, data));
      if (!res.ok) return res;
      return { ok: true, data: rowToItem(res.data) };
    },

    /** Batch insert for imports: each row goes through the same atomic create RPC. */
    async insertMany(workspaceId, rows) {
      let inserted = 0;
      for (const data of rows) {
        const res = await rpcRow('sf_create_spreadsheet', itemParams(workspaceId, data));
        if (res.ok) {
          inserted += 1;
          // Backups carry the historical openCount/lastOpenedAt/updatedAt; the create RPC always
          // starts entries at 0/null (POST /api/spreadsheets never accepts those fields), so
          // restore them. updated_at is passed explicitly so the trigger keeps the backup value.
          if (data.openCount > 0 || data.lastOpenedAt || data.updatedAt) {
            const patch = { open_count: data.openCount ?? 0, last_opened_at: data.lastOpenedAt ?? null };
            if (data.updatedAt) patch.updated_at = data.updatedAt;
            await supabase
              .from('spreadsheets')
              .update(patch)
              .eq('workspace_id', workspaceId)
              .eq('id', res.data.id);
          }
        }
      }
      return { ok: true, data: inserted };
    },

    async update(workspaceId, id, data) {
      const res = await rpcRow('sf_update_spreadsheet', {
        p_workspace_id: workspaceId,
        p_id: id,
        p_name: data.name,
        p_job: data.job,
        p_source_type: data.sourceType,
        p_location_path: data.locationPath,
        p_drive_file_id: data.driveFileId ?? null,
        p_tags: data.tags ?? [],
        p_todos: Array.isArray(data.todos) ? data.todos : [],
        p_priority: normalizePriority(data.priority) ?? 'biasa',
        p_location_status: data.locationStatus,
        p_last_verified_at: data.lastVerifiedAt ?? null,
      });
      if (!res.ok) return res.code === 'NOT_FOUND' ? { ok: true, data: null } : res;
      return { ok: true, data: rowToItem(res.data) };
    },

    async remove(workspaceId, id) {
      const missing = assertConfigured();
      if (missing) return missing;
      const { data, error } = await supabase
        .from('spreadsheets')
        .delete()
        .eq('workspace_id', workspaceId)
        .eq('id', id)
        .select('id');
      if (error) return failure(error);
      return { ok: true, data: (data ?? []).length > 0 };
    },

    async recordOpen(workspaceId, id, at) {
      const res = await rpcRow('sf_record_open', { p_workspace_id: workspaceId, p_id: id, p_at: at });
      if (!res.ok) return res.code === 'NOT_FOUND' ? { ok: true, data: null } : res;
      return { ok: true, data: rowToItem(res.data) };
    },

    /**
     * Records an open with a content fingerprint. Only a hash that differs from the stored
     * revision bumps the entry's counters and the day's heatmap bucket (atomic RPC); returns
     * `{ ok:true, data: item }` when a valid update was recorded, `{ ok:true, data:null }` when the
     * content was unchanged (or the entry is gone).
     */
    async recordContentUpdate(workspaceId, id, at, hash, kind = null) {
      const res = await rpcRow('sf_record_content_update', {
        p_workspace_id: workspaceId,
        p_id: id,
        p_at: at,
        p_hash: hash,
        p_kind: kind,
      });
      if (!res.ok) return res.code === 'NOT_FOUND' ? { ok: true, data: null } : res;
      const out = res.data;
      if (!out || typeof out !== 'object' || out.found !== true) return { ok: true, data: null };
      return { ok: true, data: { changed: Boolean(out.changed), item: rowToItem(out.item) } };
    },

    /** Heatmap buckets: `[{ day: 'YYYY-MM-DD', updates: n }]` for one workspace in a date range. */
    async activityDays(workspaceId, from, to) {
      const missing = assertConfigured();
      if (missing) return missing;
      const { data, error } = await supabase
        .from('activity_days')
        .select('day, updates')
        .eq('workspace_id', workspaceId)
        .gte('day', from)
        .lte('day', to)
        .order('day', { ascending: true });
      if (error) return failure(error);
      return {
        ok: true,
        data: (data ?? []).map((row) => ({
          day: String(row.day).slice(0, 10),
          updates: Number(row.updates ?? 0),
        })),
      };
    },

    /** Records the current content fingerprint without counting it as an update. */
    async touchContentHash(workspaceId, id, at, hash) {
      const res = await rpcRow('sf_touch_content_hash', {
        p_workspace_id: workspaceId,
        p_id: id,
        p_at: at,
        p_hash: hash,
      });
      if (!res.ok) return res;
      return { ok: true, data: rowToItem(res.data) };
    },

    async setStatus(workspaceId, id, status, verifiedAt = null) {
      const missing = assertConfigured();
      if (missing) return missing;
      const { data, error } = await supabase
        .from('spreadsheets')
        .update({ location_status: status, last_verified_at: verifiedAt })
        .eq('workspace_id', workspaceId)
        .eq('id', id)
        .select('*')
        .maybeSingle();
      if (error) return failure(error);
      return { ok: true, data: rowToItem(data) };
    },

    /** Links always carry the `link` status for one workspace; repairs rows left inconsistent. */
    async normalizeLinkStatuses(workspaceId) {
      const missing = assertConfigured();
      if (missing) return missing;
      const { error } = await supabase
        .from('spreadsheets')
        .update({ location_status: 'link', last_verified_at: null })
        .eq('workspace_id', workspaceId)
        .eq('source_type', 'link')
        .neq('location_status', 'link');
      if (error) return failure(error);
      return { ok: true };
    },

    // ---------------------------------------------------------------- jobs
    async listJobs(workspaceId) {
      const missing = assertConfigured();
      if (missing) return missing;
      const [{ data: jobs, error: jobsError }, { data: sheets, error: sheetsError }] = await Promise.all([
        supabase.from('jobs').select('id, name, created_at').eq('workspace_id', workspaceId),
        supabase.from('spreadsheets').select('job').eq('workspace_id', workspaceId),
      ]);
      if (jobsError) return failure(jobsError);
      if (sheetsError) return failure(sheetsError);
      const counts = new Map();
      for (const row of sheets ?? []) {
        const key = String(row.job ?? '').trim().toLowerCase();
        counts.set(key, (counts.get(key) ?? 0) + 1);
      }
      const out = (jobs ?? []).map((j) => rowToJob(j, counts.get(String(j.name).trim().toLowerCase()) ?? 0));
      out.sort((a, b) => a.name.localeCompare(b.name, 'id', { sensitivity: 'base' }) || a.id - b.id);
      return { ok: true, data: out };
    },

    async getJob(workspaceId, id) {
      const missing = assertConfigured();
      if (missing) return missing;
      const { data, error } = await supabase
        .from('jobs')
        .select('id, name, created_at')
        .eq('workspace_id', workspaceId)
        .eq('id', id)
        .maybeSingle();
      if (error) return failure(error);
      return { ok: true, data: rowToJob(data) };
    },

    async findJobByName(workspaceId, name) {
      const missing = assertConfigured();
      if (missing) return missing;
      const clean = String(name ?? '').trim();
      const { data, error } = await supabase
        .from('jobs')
        .select('id, name, created_at')
        .eq('workspace_id', workspaceId)
        .ilike('name', escapeLike(clean))
        .limit(50);
      if (error) return failure(error);
      const match = (data ?? []).find((j) => String(j.name).trim().toLowerCase() === clean.toLowerCase());
      return { ok: true, data: rowToJob(match ?? null) };
    },

    /** Returns the existing job (case-insensitive) or creates it; returns the row with canonical casing. */
    async ensureJob(workspaceId, name, at = new Date().toISOString()) {
      const clean = String(name ?? '').trim();
      const found = await this.findJobByName(workspaceId, clean);
      if (!found.ok) return found;
      if (found.data) return { ok: true, data: { ...found.data, count: 0 } };
      const missing = assertConfigured();
      if (missing) return missing;
      const inserted = await supabase
        .from('jobs')
        .insert({ workspace_id: workspaceId, name: clean, created_at: at })
        .select('id, name, created_at')
        .maybeSingle();
      if (inserted.error && isUniqueViolation(inserted.error)) {
        // Another tab created the same job a moment ago: reuse it.
        return this.findJobByName(workspaceId, clean);
      }
      if (inserted.error) return failure(inserted.error);
      return { ok: true, data: rowToJob(inserted.data, 0) };
    },

    /** Creates a job explicitly; reports a conflict when the name already exists (case-insensitive). */
    async addJob(workspaceId, name, at = new Date().toISOString()) {
      const clean = String(name ?? '').trim();
      const existing = await this.findJobByName(workspaceId, clean);
      if (!existing.ok) return existing;
      if (existing.data) {
        return { ok: false, code: 'DUPLICATE_JOB', existing: existing.data.name };
      }
      const missing = assertConfigured();
      if (missing) return missing;
      const inserted = await supabase
        .from('jobs')
        .insert({ workspace_id: workspaceId, name: clean, created_at: at })
        .select('id, name, created_at')
        .maybeSingle();
      if (inserted.error && isUniqueViolation(inserted.error)) {
        const clash = await this.findJobByName(workspaceId, clean);
        return { ok: false, code: 'DUPLICATE_JOB', existing: clash.ok && clash.data ? clash.data.name : clean };
      }
      if (inserted.error) return failure(inserted.error);
      return { ok: true, job: rowToJob(inserted.data, 0) };
    },

    /** Atomically renames a job and moves every spreadsheet using the old name along with it. */
    async renameJob(workspaceId, id, name) {
      const res = await rpcRow('sf_rename_job', { p_workspace_id: workspaceId, p_job_id: id, p_new_name: String(name ?? '').trim() });
      if (!res.ok) return res;
      const row = res.data;
      return {
        ok: true,
        updated: Number(row.updated ?? 0),
        job: { id: Number(row.job_id), name: row.job_name, createdAt: isoOrNull(row.job_created_at), count: Number(row.job_count ?? 0) },
      };
    },

    /** Atomically deletes a job; when in use, `moveTo` must name another existing job. */
    async deleteJob(workspaceId, id, moveTo = null) {
      const missing = assertConfigured();
      if (missing) return missing;
      const { data, error } = await supabase.rpc('sf_delete_job', {
        p_workspace_id: workspaceId,
        p_job_id: id,
        p_move_to: typeof moveTo === 'string' && moveTo.trim() ? moveTo.trim() : null,
      });
      if (error) return rpcFailure(error);
      return { ok: true, moved: Number(firstRow(data) ?? 0) };
    },
    /** Empties one workspace (all spreadsheets + managed jobs); other workspaces are untouched. */
    async clearWorkspace(workspaceId) {
      const missing = assertConfigured();
      if (missing) return missing;
      const sheets = await supabase.from('spreadsheets').delete().eq('workspace_id', workspaceId);
      if (sheets.error) return failure(sheets.error);
      const jobs = await supabase.from('jobs').delete().eq('workspace_id', workspaceId);
      if (jobs.error) return failure(jobs.error);
      return { ok: true };
    },

  };
  return repo;
}

/** Escapes `%`, `_` and `\` so a user-typed location is matched literally in ILIKE/ILIKE (exact match is re-checked). */
function escapeLike(value) {
  return String(value).replace(/[\\%_]/g, (ch) => `\\${ch}`);
}

export { ITEM_COLUMNS };
