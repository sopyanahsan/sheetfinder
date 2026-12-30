// Local-file verification (PRD FR-09): parallel, max 16 concurrent checks, 4 s timeout per path.
// On Vercel (or any non-Windows host) the browser's disk is not reachable, so local paths can
// never be verified there: they are reported as `unchecked` without touching the filesystem.
import fs from 'node:fs';

export const DEFAULT_TIMEOUT_MS = 4000;
export const DEFAULT_CONCURRENCY = 16;
export const DEFAULT_OVERALL_TIMEOUT_MS = 6000;

/** True when this process can stat local Windows paths (the local app), false on Vercel/serverless. */
export function canVerifyLocalFiles(env = process.env) {
  return process.platform === 'win32' && !env.VERCEL;
}

function withTimeout(promise, ms, onTimeout) {
  let timer;
  const timeout = new Promise((resolve) => {
    timer = setTimeout(() => resolve(onTimeout), ms);
    if (typeof timer.unref === 'function') timer.unref();
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

function driveRootOf(location) {
  const m = /^([A-Za-z]):[\\/]/.exec(location);
  return m ? `${m[1].toUpperCase()}:\\` : null;
}

/**
 * Checks one local path.
 * @returns {Promise<{status:'ok'|'missing'|'unchecked', reason?:string}>}
 */
export async function checkPath(location, { timeoutMs = DEFAULT_TIMEOUT_MS, existsSync = fs.existsSync, stat = (p) => fs.promises.stat(p) } = {}) {
  const drive = driveRootOf(location);
  if (drive) {
    // A disconnected drive letter or removed USB disk resolves to "missing", not a 4 s timeout.
    let driveReady = false;
    try { driveReady = existsSync(drive); } catch { driveReady = false; }
    if (!driveReady) return { status: 'missing', reason: 'drive_unavailable' };
  }
  const check = stat(location).then(
    (s) => (s && typeof s.isFile === 'function' && s.isFile() ? { status: 'ok' } : { status: 'missing', reason: 'not_a_file' }),
    (err) => ({ status: 'missing', reason: err?.code || 'stat_failed' }),
  );
  return withTimeout(check, timeoutMs, { status: 'unchecked', reason: 'timeout' });
}

/** Runs `worker` over `items` with a bounded number of concurrent promises. */
export async function runPool(items, concurrency, worker) {
  const results = new Array(items.length);
  let next = 0;
  const n = Math.max(1, Math.min(concurrency, items.length || 1));
  const runners = Array.from({ length: n }, async () => {
    for (;;) {
      const i = next++;
      if (i >= items.length) return;
      results[i] = await worker(items[i], i);
    }
  });
  await Promise.all(runners);
  return results;
}

/**
 * Re-verifies every local entry in one workspace and persists the resulting status.
 * Links stay `link`. Returns `{ ok:true, healthy, missing, unchecked, changed, lastVerifiedAt }`.
 *
 * `verifyLocal: false` (Vercel / non-Windows, see canVerifyLocalFiles) marks local entries
 * `unchecked` instead of pretending they are missing — the server cannot see the user's disk.
 * Only entries whose status actually changed are written; the returned `items` already carry the
 * refreshed rows, so the list route does not need a second query.
 */
export async function verifyAll(repo, workspaceId, {
  timeoutMs = DEFAULT_TIMEOUT_MS,
  concurrency = DEFAULT_CONCURRENCY,
  overallTimeoutMs = DEFAULT_OVERALL_TIMEOUT_MS,
  now = () => new Date(),
  verifyLocal = true,
  ...checkOpts
} = {}) {
  if (!workspaceId) return { ok: false, code: 'MISSING_WORKSPACE', message: 'Workspace tidak ditemukan.' };
  const linked = await repo.normalizeLinkStatuses(workspaceId);
  if (!linked.ok) return linked;
  const listed = await repo.list(workspaceId);
  if (!listed.ok) return listed;
  const all = listed.data;
  const rows = all.filter((it) => it.sourceType === 'local');
  const at = now().toISOString();
  // Healthy = every usable location: verified local files plus online links (PRD: healthy 8 of 10 = 4 ok + 4 link).
  let healthy = all.length - rows.length;
  let missing = 0;
  let unchecked = 0;
  let changed = 0;
  const startedAt = Date.now();
  // A slow/offline UNC share must never hold the whole list hostage: once the overall
  // budget is spent, the remaining paths are reported as "unchecked" (timeout).
  const results = verifyLocal
    ? await runPool(rows, concurrency, (item) => {
      if (Date.now() - startedAt > overallTimeoutMs) return Promise.resolve({ status: 'unchecked', reason: 'deadline' });
      return checkPath(item.locationPath, { timeoutMs, ...checkOpts });
    })
    : rows.map(() => ({ status: 'unchecked', reason: 'server_tidak_akses_disk' }));
  // Sequential writes: PGlite is a single connection, so concurrent updates would queue anyway.
  const applied = [];
  for (let i = 0; i < rows.length; i += 1) {
    const item = rows[i];
    const res = results[i];
    if (res.status === 'ok') healthy += 1;
    else if (res.status === 'missing') missing += 1;
    else unchecked += 1;
    if (item.locationStatus === res.status) continue;
    changed += 1;
    const updated = await repo.setStatus(workspaceId, item.id, res.status, at);
    if (!updated.ok) return updated;
    if (updated.data) applied.push(updated.data);
  }
  const byId = new Map(applied.map((it) => [it.id, it]));
  const items = all.map((it) => byId.get(it.id) ?? it);
  const lastVerifiedAt = items.reduce(
    (acc, it) => (it.lastVerifiedAt && (!acc || it.lastVerifiedAt > acc) ? it.lastVerifiedAt : acc),
    null,
  );
  return { ok: true, healthy, missing, unchecked, changed, lastVerifiedAt, items };
}
