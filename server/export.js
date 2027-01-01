// JSON backup serialization (GET /api/export) and merge import (POST /api/import).
// Backup files stay snake_case + version 1 so backups exported before the Supabase migration can
// still be imported; the import validator accepts both snake_case and camelCase entries.
import { validateBackupItem, validateJobInput } from './validate.js';
import { checkPath } from './verify.js';

/** Backup payload per PRD FR-10 (plus the managed job list, including unused jobs). */
export function buildBackup(items, { now = () => new Date(), jobs = [] } = {}) {
  return {
    app: 'sheetfinder',
    version: 1,
    exported_at: now().toISOString(),
    jobs: [...jobs],
    items: items.map((it) => ({
      name: it.name,
      job: it.job,
      source_type: it.sourceType,
      location_path: it.locationPath,
      tags: it.tags,
      todos: it.todos,
      priority: it.priority ?? 'normal',
      open_count: it.openCount,
      last_opened_at: it.lastOpenedAt,
      created_at: it.createdAt,
      updated_at: it.updatedAt,
    })),
  };
}

export function validateBackupEnvelope(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { ok: false, code: 'INVALID_BACKUP', message: 'File backup tidak dikenali.' };
  }
  if (body.app !== undefined && body.app !== 'sheetfinder') {
    return { ok: false, code: 'INVALID_BACKUP', message: 'File ini bukan backup SheetFinder.' };
  }
  if (body.version !== undefined && body.version !== 1) {
    return { ok: false, code: 'INVALID_BACKUP', message: `Versi backup tidak dikenal (${String(body.version)}).` };
  }
  if (!Array.isArray(body.items)) {
    return { ok: false, code: 'INVALID_BACKUP', message: 'File backup tidak memiliki daftar items.' };
  }
  return { ok: true };
}

/**
 * Merge import: invalid items are counted and skipped, items whose location already exists
 * (case-insensitive, within the same workspace) are skipped, the rest are inserted as new rows
 * belonging to `workspaceId`. Never deletes or overwrites data, never trusts workspace ids from
 * the backup file.
 */
export async function importMerge(repo, body, { check = checkPath, now = () => new Date(), workspaceId } = {}) {
  const env = validateBackupEnvelope(body);
  if (!env.ok) return env;
  if (!workspaceId) return { ok: false, code: 'VALIDATION_ERROR', message: 'Workspace wajib diisi.' };

  const at = now().toISOString();
  const existing = await repo.list(workspaceId);
  if (!existing.ok) return existing;
  const seen = new Set(existing.data.map((it) => normalizeKey(it.locationPath)));
  let skipped = 0;
  let invalid = 0;
  const toInsert = [];

  for (const raw of body.items) {
    const v = validateBackupItem(raw);
    if (v.error) { invalid += 1; continue; }
    const item = v.value;
    const key = normalizeKey(item.locationPath);
    if (seen.has(key)) { skipped += 1; continue; }
    seen.add(key);

    let status = 'link';
    let verifiedAt = null;
    if (item.sourceType === 'local') {
      const res = await check(item.locationPath);
      status = res.status; // ok | missing | unchecked
      verifiedAt = at;
    }
    toInsert.push({
      ...item,
      locationStatus: status,
      lastVerifiedAt: verifiedAt,
      createdAt: item.createdAt ?? at,
      updatedAt: item.updatedAt ?? at,
    });
  }

  if (toInsert.length) {
    const inserted = await repo.insertMany(workspaceId, toInsert);
    if (!inserted.ok) return inserted;
  }

  // Restore explicitly managed jobs from the backup, including ones no entry uses yet.
  if (Array.isArray(body.jobs)) {
    for (const raw of body.jobs) {
      const v = validateJobInput({ name: raw });
      if (!v.ok) continue;
      const res = await repo.ensureJob(workspaceId, v.value.name, at);
      if (!res.ok) return res;
    }
  }

  const after = await repo.list(workspaceId);
  if (!after.ok) return after;
  return { ok: true, added: toInsert.length, skipped, invalid, items: after.data };
}

/** Same normalization as repo.normalizeLocationKey (kept local so export.js has no repo dependency). */
function normalizeKey(location) {
  return String(location ?? '').trim().toLowerCase();
}
