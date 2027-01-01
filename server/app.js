// Express app for SheetFinder: REST API (Supabase Postgres) + optional static serving of dist/.
// The same app is mounted by server/index.js (local) and api/index.js (Vercel serverless).
//
// Workspace isolation: every /api route except /api/health and /api/workspace/init requires a
// valid UUID in the `X-Workspace-Id` header (400 otherwise). The header is the ONLY source of the
// workspace id — `workspace_id` in a body or query string is ignored and never forwarded.
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { createRepo } from './repo.js';
import { createSupabaseClient, readSupabaseConfig, dbErrorMessage, isUniqueViolation } from './supabase.js';
import { validateSpreadsheetInput, validateJobInput } from './validate.js';
import { verifyAll, checkPath, canVerifyLocalFiles, DEFAULT_TIMEOUT_MS, DEFAULT_CONCURRENCY, DEFAULT_OVERALL_TIMEOUT_MS } from './verify.js';
import { defaultLauncher } from './launcher.js';
import { buildBackup, importMerge } from './export.js';
import { apiError, isValidUuid, isValidHttpUrl, localDateStamp } from './link.js';
import { quoteLabel, cleanMessage } from './prompt-guard.js';
import { fingerprintLocalFile, fingerprintOnlineSheet } from './content.js';

/** YYYY-MM-DD from a Date (UTC) — the heatmap's day buckets are stored as dates. */
function dayKeyUtc(date) {
  return date.toISOString().slice(0, 10);
}

/** Shift a YYYY-MM-DD key by whole days (calendar-safe in UTC). */
function shiftDay(day, delta) {
  const d = new Date(`${day}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + delta);
  return dayKeyUtc(d);
}

/** Sanitizes a client-supplied content hash (hex-ish, <= 80 chars) or returns null. */
function cleanHash(value) {
  if (typeof value !== 'string') return null;
  const h = value.trim();
  if (!h || h.length > 80 || !/^[A-Za-z0-9_:.<>-]+$/.test(h)) return null;
  return h;
}

/** Unsigned 53-bit bigints that arrive as strings (e.g. via RPC) are converted; anything else untouched. */
function bigintSafe(_key, value) {
  if (typeof value === 'string' && /^\d{1,16}$/.test(value)) {
    const n = Number(value);
    if (Number.isSafeInteger(n)) return n;
  }
  return value;
}

function okJson(res, status, payload) {
  return res.status(status).send(JSON.stringify(payload, bigintSafe));
}

function parseId(raw) {
  if (!/^\d+$/.test(String(raw))) return null;
  const id = Number(raw);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

function sortItems(items, sort) {
  const nameAsc = (a, b) => a.name.localeCompare(b.name, 'id', { sensitivity: 'base' });
  const byJob = (a, b) => a.job.localeCompare(b.job, 'id', { sensitivity: 'base' }) || nameAsc(a, b);
  const byName = (a, b) => nameAsc(a, b);
  const byCreated = (a, b) => (b.createdAt || '').localeCompare(a.createdAt || '') || nameAsc(a, b);
  switch (sort) {
    case 'name': return [...items].sort(byName);
    case 'job': return [...items].sort(byJob);
    case 'created': return [...items].sort(byCreated);
    default: return items; // repo.list() is already ordered by last opened (default sort)
  }
}

function filterItems(items, query) {
  const q = typeof query.q === 'string' ? query.q.trim().toLowerCase() : '';
  const words = q.split(/\s+/).filter(Boolean);
  const type = query.type;
  const status = query.status;
  const job = query.job;
  const tag = typeof query.tag === 'string' ? query.tag.trim().toLowerCase() : '';
  return items.filter((it) => {
    if (type && it.sourceType !== type) return false;
    if (status) {
      if (status === 'ok' || status === 'link' || status === 'unchecked' || status === 'missing') {
        if (status === 'ok' && !(it.locationStatus === 'ok')) return false;
        if (status !== 'ok' && it.locationStatus !== status) return false;
      }
    }
    if (job && it.job !== job) return false;
    if (tag && !it.tags.includes(tag)) return false;
    if (words.length) {
      const hay = [it.name, it.job, it.tags.join(' '), (it.todos ?? []).map((t) => t.text).join(' '), it.locationPath].join(' ').toLowerCase();
      if (!words.every((w) => hay.includes(w))) return false;
    }
    return true;
  });
}

function buildMeta(allItems, lastVerifiedAt, jobNames = []) {
  const count = (fn) => allItems.filter(fn).length;
  // The managed jobs table is the source of truth (it may also hold unused jobs).
  const jobs = [...new Set([...jobNames, ...allItems.map((it) => it.job)])]
    .sort((a, b) => a.localeCompare(b, 'id', { sensitivity: 'base' }));
  const tags = [...new Set(allItems.flatMap((it) => it.tags))].sort((a, b) => a.localeCompare(b, 'id'));
  const latest = allItems.reduce((acc, it) => (it.lastVerifiedAt && (!acc || it.lastVerifiedAt > acc) ? it.lastVerifiedAt : acc), lastVerifiedAt || null);
  return {
    total: allItems.length,
    local: count((it) => it.sourceType === 'local'),
    link: count((it) => it.sourceType === 'link'),
    healthy: count((it) => it.locationStatus === 'ok' || it.locationStatus === 'link'),
    missing: count((it) => it.locationStatus === 'missing'),
    unchecked: count((it) => it.locationStatus === 'unchecked'),
    jobs,
    tags,
    lastVerifiedAt: latest,
  };
}

/** Maps a repo failure `{ ok:false, code, message? }` to a JSON error response. */
function sendRepoFailure(res, failure, fallbackMessage = 'Terjadi kesalahan pada database. Coba lagi.') {
  if (failure.code === 'SUPABASE_NOT_CONFIGURED') return apiError(res, 503, failure.code, failure.message);
  if (failure.code === 'DATABASE_ERROR') {
    console.error('[sheetfinder] database error:', cleanMessage(failure.message));
    return apiError(res, 503, 'DATABASE_ERROR', failure.message || fallbackMessage);
  }
  return apiError(res, 500, failure.code || 'INTERNAL_ERROR', failure.message || fallbackMessage);
}

export function createApp(options = {}) {
  const {
    supabase: injectedSupabase,
    repo: injectedRepo,
    launcher = defaultLauncher,
    staticDir = null,
    verifyOptions = {},
    now = () => new Date(),
    verifyLocal = canVerifyLocalFiles(),
    workspaceInitLimit = 30,
    close: onClose = null,
    /** Fingerprint of a local file's bytes (tests inject a fake reader). */
    readLocalContent = fingerprintLocalFile,
    /** Fingerprint of an online sheet export (null when the link is not exportable/private). */
    readOnlineContent = fingerprintOnlineSheet,
  } = options;

  // Supabase client: injected (tests) or created from SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY.
  // When the configuration is missing the app still boots (health answers, init/data routes
  // return 503 with a clear message instead of crashing the whole function).
  let supabase = injectedSupabase ?? null;
  let missingConfig = !supabase && !injectedRepo;
  if (missingConfig) {
    try {
      supabase = createSupabaseClient(readSupabaseConfig());
      missingConfig = false;
    } catch (err) {
      console.warn(`[sheetfinder] ${err.message}`);
    }
  }
  const repo = injectedRepo ?? createRepo(supabase);

  const checkOptions = verifyOptions.checkOptions || {};
  const verifyOpts = {
    ...verifyOptions,
    timeoutMs: verifyOptions.timeoutMs ?? DEFAULT_TIMEOUT_MS,
    concurrency: verifyOptions.concurrency ?? DEFAULT_CONCURRENCY,
    overallTimeoutMs: verifyOptions.overallTimeoutMs ?? DEFAULT_OVERALL_TIMEOUT_MS,
    ...checkOptions,
    verifyLocal,
    now,
  };
  /** Single-path check used by create/update/open/reveal (honours test overrides for stat/existsSync/timeout). */
  const check = (location) => (verifyLocal
    ? checkPath(location, { timeoutMs: verifyOpts.timeoutMs, ...checkOptions })
    : Promise.resolve({ status: 'unchecked', reason: 'server_tidak_akses_disk' }));

  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  // ---------------------------------------------------------------- CORS for cross-origin VITE_API_URL
  // Auth is a header (X-Workspace-Id), not a cookie, so "*" is safe and no credentials are sent.
  app.use((req, res, next) => {
    if (req.headers.origin && req.path.startsWith('/api')) {
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Workspace-Id');
      res.setHeader('Access-Control-Max-Age', '600');
      if (req.method === 'OPTIONS') return res.status(204).end();
    }
    next();
  });

  app.use(express.json({ limit: '1mb' }));

  // ---------------------------------------------------------------- health (no workspace needed)
  app.get('/api/health', (req, res) => {
    okJson(res, 200, { ok: true, storage: missingConfig ? 'unconfigured' : 'supabase' });
  });

  // ---------------------------------------------------------------- bootstrap a workspace (no header needed)
  // Rate limited per IP so a script cannot flood the workspaces table (no-op in tests).
  const initHits = new Map();
  app.post('/api/workspace/init', async (req, res) => {
    if (workspaceInitLimit > 0) {
      const ip = String(req.ip || req.socket?.remoteAddress || 'unknown');
      const cutoff = Date.now() - 60_000;
      const recent = (initHits.get(ip) ?? []).filter((t) => t > cutoff);
      if (recent.length >= workspaceInitLimit) {
        return apiError(res, 429, 'RATE_LIMITED', 'Terlalu banyak permintaan. Coba lagi sebentar lagi.');
      }
      recent.push(Date.now());
      initHits.set(ip, recent);
      if (initHits.size > 5000) initHits.clear();
    }
    const result = await repo.initWorkspace();
    if (!result.ok) return sendRepoFailure(res, result, 'Gagal membuat workspace baru.');
    return okJson(res, 201, { workspaceId: result.workspaceId, createdAt: result.createdAt });
  });

  // ---------------------------------------------------------------- workspace guard for every other /api route
  // The header must be a canonical UUID; anything else (missing, malformed, array) → 400.
  // `workspace_id` in the query or body is never read.
  app.use('/api', (req, res, next) => {
    const raw = req.headers['x-workspace-id'];
    const workspaceId = Array.isArray(raw) ? raw[0] : raw;
    if (typeof workspaceId !== 'string' || !isValidUuid(workspaceId)) {
      return apiError(
        res,
        400,
        workspaceId ? 'INVALID_WORKSPACE' : 'MISSING_WORKSPACE',
        workspaceId
          ? 'Header X-Workspace-Id harus berupa UUID yang valid.'
          : 'Header X-Workspace-Id wajib diisi.',
      );
    }
    req.workspaceId = workspaceId.toLowerCase();
    return next();
  });

  /**
   * Ensures the workspace row exists (FK target) and creates it on demand; 503 if Supabase is
   * unconfigured. A brand-new random UUID from the header is fine too — that is the documented
   * no-account flow (the frontend always calls /api/workspace/init first, this covers manual
   * API calls and links opened on a fresh device).
   */
  const ensureWorkspace = async (req, res) => {
    const existing = await repo.workspaceExists(req.workspaceId);
    if (!existing.ok) {
      sendRepoFailure(res, existing, 'Gagal memeriksa workspace.');
      return false;
    }
    if (existing.exists) return true;
    const created = await repo.createWorkspace(req.workspaceId);
    if (!created.ok) {
      sendRepoFailure(res, created, 'Gagal membuat workspace.');
      return false;
    }
    return true;
  };

  // ---------------------------------------------------------------- list
  app.get('/api/spreadsheets', async (req, res) => {
    const ws = req.workspaceId;
    const summary = await verifyAll(repo, ws, verifyOpts);
    if (!summary.ok) return sendRepoFailure(res, summary, 'Gagal memverifikasi lokasi.');
    const jobsRes = await repo.listJobs(ws);
    if (!jobsRes.ok) return sendRepoFailure(res, jobsRes, 'Gagal memuat daftar pekerjaan.');
    const all = summary.items;
    const filtered = sortItems(filterItems(all, req.query), String(req.query.sort || 'last_opened'));
    okJson(res, 200, { items: filtered, meta: buildMeta(all, summary.lastVerifiedAt, jobsRes.data.map((j) => j.name)) });
  });

  // ---------------------------------------------------------------- jobs (managed list)
  app.get('/api/jobs', async (req, res) => {
    const list = await repo.listJobs(req.workspaceId);
    if (!list.ok) return sendRepoFailure(res, list, 'Gagal memuat daftar pekerjaan.');
    okJson(res, 200, { jobs: list.data });
  });

  app.post('/api/jobs', async (req, res) => {
    const v = validateJobInput(req.body);
    if (!v.ok) return apiError(res, 422, v.code, v.message, v.details);
    if (!(await ensureWorkspace(req, res))) return undefined;
    const result = await repo.addJob(req.workspaceId, v.value.name, now().toISOString());
    if (!result.ok) {
      if (result.code === 'DUPLICATE_JOB') {
        return apiError(res, 409, result.code, `Pekerjaan “${quoteLabel(result.existing)}” sudah ada.`, { existing: result.existing });
      }
      return sendRepoFailure(res, result, 'Gagal menambah pekerjaan.');
    }
    return okJson(res, 201, result.job);
  });

  app.put('/api/jobs/:id', async (req, res) => {
    const id = parseId(req.params.id);
    if (!id) return apiError(res, 404, 'NOT_FOUND', 'Pekerjaan tidak ditemukan.');
    const v = validateJobInput(req.body);
    if (!v.ok) return apiError(res, 422, v.code, v.message, v.details);
    if (!(await ensureWorkspace(req, res))) return undefined;
    const result = await repo.renameJob(req.workspaceId, id, v.value.name);
    if (!result.ok) {
      if (result.code === 'NOT_FOUND') return apiError(res, 404, result.code, 'Pekerjaan tidak ditemukan.');
      if (result.code === 'DUPLICATE_JOB') {
        return apiError(res, 409, result.code, `Pekerjaan “${quoteLabel(result.existing)}” sudah ada.`, { existing: result.existing });
      }
      return sendRepoFailure(res, result, 'Gagal mengganti nama pekerjaan.');
    }
    return okJson(res, 200, { job: result.job, updated: result.updated });
  });

  app.delete('/api/jobs/:id', async (req, res) => {
    const id = parseId(req.params.id);
    if (!id) return apiError(res, 404, 'NOT_FOUND', 'Pekerjaan tidak ditemukan.');
    const moveToParam = req.query.move_to ?? req.query.moveTo;
    const moveTo = typeof moveToParam === 'string' && moveToParam.trim() ? moveToParam : null;
    if (!(await ensureWorkspace(req, res))) return undefined;
    const result = await repo.deleteJob(req.workspaceId, id, moveTo);
    if (!result.ok) {
      if (result.code === 'NOT_FOUND') return apiError(res, 404, result.code, 'Pekerjaan tidak ditemukan.');
      if (result.code === 'JOB_IN_USE') {
        return apiError(
          res,
          409,
          result.code,
          `Pekerjaan ini masih dipakai ${result.count} spreadsheet. Pindahkan dulu ke pekerjaan lain sebelum menghapus.`,
          { count: result.count },
        );
      }
      if (result.code === 'MOVE_TARGET_NOT_FOUND') return apiError(res, 404, result.code, 'Pekerjaan tujuan tidak ditemukan.');
      if (result.code === 'INVALID_MOVE_TARGET') {
        return apiError(res, 422, result.code, 'Tidak bisa memindahkan spreadsheet ke pekerjaan yang sedang dihapus.');
      }
      return sendRepoFailure(res, result, 'Gagal menghapus pekerjaan.');
    }
    return okJson(res, 200, { ok: true, moved: result.moved });
  });

  // ---------------------------------------------------------------- create
  app.post('/api/spreadsheets', async (req, res) => {
    const v = validateSpreadsheetInput(req.body);
    if (!v.ok) return apiError(res, 422, v.code, v.message, v.details);
    const data = v.value;
    if (!(await ensureWorkspace(req, res))) return undefined;

    if (!data.allowDuplicate) {
      const existing = await repo.findByLocation(req.workspaceId, data.locationPath);
      if (!existing.ok) return sendRepoFailure(res, existing, 'Gagal memeriksa duplikat.');
      if (existing.data) {
        return apiError(
          res, 409, 'DUPLICATE_LOCATION',
          `Sudah tercatat untuk pekerjaan ${quoteLabel(existing.data.job)}.`,
          { existing: existing.data },
        );
      }
    }

    const at = now().toISOString();
    let status;
    let verifiedAt = null;
    if (data.sourceType === 'link') {
      status = 'link';
    } else {
      const res0 = await check(data.locationPath);
      if (res0.status !== 'ok' && !data.allowMissing) {
        return apiError(res, 409, 'FILE_NOT_FOUND', 'File tidak ditemukan saat ini. Tetap simpan?', { status: res0.status });
      }
      status = res0.status;
      verifiedAt = at;
    }

    const created = await repo.insert(req.workspaceId, {
      name: data.name,
      job: data.job,
      sourceType: data.sourceType,
      locationPath: data.locationPath,
      driveFileId: data.driveFileId,
      tags: data.tags,
      todos: data.todos,
      priority: data.priority,
      locationStatus: status,
      lastVerifiedAt: verifiedAt,
      createdAt: at,
      updatedAt: at,
    });
    if (!created.ok) return sendRepoFailure(res, created, 'Gagal menyimpan spreadsheet.');
    // First observation of a local file (add) stores its fingerprint WITHOUT counting an update:
    // only a later open whose content differs from that baseline bumps the heatmap.
    if (created.data.sourceType === 'local' && created.data.locationStatus === 'ok') {
      const fp = readLocalContent ? await readLocalContent(created.data.name, created.data.locationPath) : null;
      if (fp?.hash) await repo.touchContentHash(req.workspaceId, created.data.id, at, fp.hash);
    }
    return okJson(res, 201, created.data);
  });

  // ---------------------------------------------------------------- update (PATCH is canonical; PUT kept as alias)
  const updateHandler = async (req, res) => {
    const id = parseId(req.params.id);
    if (!id) return apiError(res, 404, 'NOT_FOUND', 'Spreadsheet tidak ditemukan.');
    const ws = req.workspaceId;
    const existing = await repo.get(ws, id);
    if (!existing.ok) return sendRepoFailure(res, existing, 'Gagal memuat spreadsheet.');
    if (!existing.data) return apiError(res, 404, 'NOT_FOUND', 'Spreadsheet tidak ditemukan.');
    const existingItem = existing.data;

    const v = validateSpreadsheetInput(req.body);
    if (!v.ok) return apiError(res, 422, v.code, v.message, v.details);
    const data = v.value;
    const hasPriority = Boolean(req.body) && typeof req.body === 'object' && !Array.isArray(req.body)
      && Object.prototype.hasOwnProperty.call(req.body, 'priority');

    if (!data.allowDuplicate) {
      const dup = await repo.findByLocation(ws, data.locationPath);
      if (!dup.ok) return sendRepoFailure(res, dup, 'Gagal memeriksa duplikat.');
      if (dup.data && dup.data.id !== id) {
        return apiError(
          res, 409, 'DUPLICATE_LOCATION',
          `Sudah tercatat untuk pekerjaan ${quoteLabel(dup.data.job)}.`,
          { existing: dup.data },
        );
      }
    }

    const at = now().toISOString();
    const sameLocation = existingItem.sourceType === 'local' && data.sourceType === 'local'
      && existingItem.locationPath.trim().toLowerCase() === data.locationPath.trim().toLowerCase();
    let status;
    let verifiedAt = existingItem.lastVerifiedAt;
    if (data.sourceType === 'link') {
      status = 'link';
      verifiedAt = null;
    } else {
      const res0 = await check(data.locationPath);
      verifiedAt = at;
      if (res0.status !== 'ok' && !data.allowMissing && !(sameLocation && existingItem.locationStatus === res0.status)) {
        return apiError(res, 409, 'FILE_NOT_FOUND', 'File tidak ditemukan saat ini. Tetap simpan?', { status: res0.status });
      }
      status = res0.status;
    }

    const updated = await repo.update(ws, id, {
      name: data.name,
      job: data.job,
      sourceType: data.sourceType,
      locationPath: data.locationPath,
      driveFileId: data.driveFileId,
      tags: data.tags,
      todos: data.todos,
      priority: hasPriority ? data.priority : existingItem.priority,
      locationStatus: status,
      lastVerifiedAt: verifiedAt,
      updatedAt: at,
    });
    if (!updated.ok) return sendRepoFailure(res, updated, 'Gagal menyimpan perubahan.');
    if (!updated.data) return apiError(res, 404, 'NOT_FOUND', 'Spreadsheet tidak ditemukan.');
    // Moving the location to a different file resets the baseline silently; a same-file edit in
    // the form is metadata, not a content change of an opened file.
    if (updated.data.sourceType === 'local' && (!sameLocation || updated.data.contentHash === null)) {
      const fp = readLocalContent ? await readLocalContent(updated.data.name, updated.data.locationPath) : null;
      if (fp?.hash) await repo.touchContentHash(ws, id, at, fp.hash);
    }
    return okJson(res, 200, updated.data);
  };
  app.patch('/api/spreadsheets/:id', updateHandler);
  app.put('/api/spreadsheets/:id', updateHandler);

  // ---------------------------------------------------------------- delete
  app.delete('/api/spreadsheets/:id', async (req, res) => {
    const id = parseId(req.params.id);
    if (!id) return apiError(res, 404, 'NOT_FOUND', 'Spreadsheet tidak ditemukan.');
    const removed = await repo.remove(req.workspaceId, id);
    if (!removed.ok) return sendRepoFailure(res, removed, 'Gagal menghapus spreadsheet.');
    if (!removed.data) return apiError(res, 404, 'NOT_FOUND', 'Spreadsheet tidak ditemukan.');
    return res.status(204).end();
  });

  // ---------------------------------------------------------------- open
  app.post('/api/spreadsheets/:id/open', async (req, res) => {
    const id = parseId(req.params.id);
    if (!id) return apiError(res, 404, 'NOT_FOUND', 'Spreadsheet tidak ditemukan.');
    const ws = req.workspaceId;
    const found = await repo.get(ws, id);
    if (!found.ok) return sendRepoFailure(res, found, 'Gagal memuat spreadsheet.');
    const item = found.data;
    if (!item) return apiError(res, 404, 'NOT_FOUND', 'Spreadsheet tidak ditemukan.');
    const at = now().toISOString();

    // Valid content update = opened AND the content fingerprint differs from the last stored one.
    // When the open request carries a client-computed hash (browser read the file bytes), use it;
    // otherwise the server reads the file / fetches the public sheet export itself.
    const clientBody = req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {};
    const clientHash = cleanHash(clientBody.contentHash ?? clientBody.content_hash);
    const clientKind = typeof clientBody.contentKind === 'string' ? clientBody.contentKind.slice(0, 16) : null;
    const kindOf = (it) => (it.sourceType === 'link' ? 'link' : 'file');
    const recordContent = async (hash, kind) => {
      const updated = await repo.recordContentUpdate(ws, id, at, hash, kind);
      if (!updated.ok) return updated;
      const changed = Boolean(updated.data?.changed);
      const item = updated.data?.item ?? found.data;
      return {
        ok: true,
        data: {
          item,
          contentChanged: changed,
          activity: { valid: changed, hash, kind: kind ?? kindOf(item) },
        },
      };
    };
    const plainOpen = async () => {
      const updated = await repo.recordOpen(ws, id, at);
      if (!updated.ok) return updated;
      if (!updated.data) return { ok: true, data: null };
      return {
        ok: true,
        data: {
          item: updated.data,
          contentChanged: false,
          activity: { valid: false, hash: null, kind: kindOf(updated.data) },
        },
      };
    };

    if (item.sourceType === 'link') {
      if (!isValidHttpUrl(item.locationPath)) {
        return apiError(res, 422, 'INVALID_LINK', 'URL tidak valid atau bukan http/https.');
      }
      // Browser-provided hash only applies to links when the page could read the sheet export.
      const fp = clientHash
        ? { hash: clientHash, kind: clientKind ?? 'link' }
        : readOnlineContent
          ? await readOnlineContent(item.locationPath)
          : null;
      const recorded = fp?.hash ? await recordContent(fp.hash, fp.kind) : await plainOpen();
      if (!recorded.ok) return sendRepoFailure(res, recorded, 'Gagal mencatat pembukaan.');
      if (!recorded.data) return apiError(res, 404, 'NOT_FOUND', 'Spreadsheet tidak ditemukan.');
      return okJson(res, 200, { ok: true, url: recorded.data.item.locationPath, ...recorded.data });
    }

    // On a hosted server (Vercel) the browser's disk is not reachable: return the path and let the
    // browser hand it to the OS / copy it, instead of failing with a launcher error. The stored
    // status stays `unchecked` (there is no disk to verify against here).
    if (!verifyLocal) {
      const fp = clientHash ? { hash: clientHash, kind: clientKind ?? 'file' } : null;
      const recorded = fp ? await recordContent(fp.hash, fp.kind) : await plainOpen();
      if (!recorded.ok) return sendRepoFailure(res, recorded, 'Gagal mencatat pembukaan.');
      if (!recorded.data) return apiError(res, 404, 'NOT_FOUND', 'Spreadsheet tidak ditemukan.');
      return okJson(res, 200, { ok: true, ...recorded.data, path: item.locationPath, serverOpen: false });
    }

    const res0 = await check(item.locationPath);
    if (res0.status !== 'ok') {
      const updated = await repo.setStatus(ws, id, res0.status, at);
      if (!updated.ok) return sendRepoFailure(res, updated, 'Gagal memperbarui status.');
      return okJson(res, 409, {
        error: { code: 'FILE_NOT_FOUND', message: 'File tidak ditemukan di lokasi ini.', details: { item: updated.data, reason: res0.reason } },
        item: updated.data,
      });
    }

    // Local disk is readable here: fingerprint the bytes before the file is handed to the OS.
    const fp = readLocalContent ? await readLocalContent(item.name, item.locationPath) : null;
    const hash = fp?.hash ?? clientHash;
    const kind = fp?.kind ?? clientKind ?? 'file';

    const launched = await launcher.launchFile(item.locationPath);
    if (!launched.ok) {
      if (item.locationStatus !== 'ok') await repo.setStatus(ws, id, 'ok', at);
      return apiError(res, 502, 'OPEN_FAILED', launched.message || 'Tidak ada aplikasi default untuk file ini. Salin path lalu buka manual.');
    }
    if (item.locationStatus !== 'ok') await repo.setStatus(ws, id, 'ok', at);
    const recorded = hash ? await recordContent(hash, kind) : await plainOpen();
    if (!recorded.ok) return sendRepoFailure(res, recorded, 'Gagal mencatat pembukaan.');
    return okJson(res, 200, { ok: true, ...recorded.data });
  });

  // ---------------------------------------------------------------- activity heatmap
  // GET /api/activity?from=YYYY-MM-DD&to=YYYY-MM-DD — per-day count of valid content updates
  // (opened AND content hash changed). Days without updates are simply absent.
  app.get('/api/activity', async (req, res) => {
    const today = dayKeyUtc(now());
    const toRaw = typeof req.query.to === 'string' ? req.query.to : '';
    const fromRaw = typeof req.query.from === 'string' ? req.query.from : '';
    const isDay = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s);
    const to = isDay(toRaw) ? toRaw : today;
    const from = isDay(fromRaw) ? fromRaw : shiftDay(to, -365);
    if (from > to) return apiError(res, 422, 'INVALID_RANGE', 'Rentang tanggal tidak valid.');
    const days = await repo.activityDays(req.workspaceId, from, to);
    if (!days.ok) return sendRepoFailure(res, days, 'Gagal memuat aktivitas.');
    const map = new Map(days.data.map((d) => [d.day, Number(d.updates ?? 0)]));
    const out = [];
    for (let day = from; day <= to; day = shiftDay(day, 1)) {
      out.push({ date: day, count: map.get(day) ?? 0 });
    }
    okJson(res, 200, { from, to, today, days: out });
  });

  // ---------------------------------------------------------------- reveal in Explorer
  app.post('/api/spreadsheets/:id/reveal', async (req, res) => {
    const id = parseId(req.params.id);
    if (!id) return apiError(res, 404, 'NOT_FOUND', 'Spreadsheet tidak ditemukan.');
    const ws = req.workspaceId;
    const found = await repo.get(ws, id);
    if (!found.ok) return sendRepoFailure(res, found, 'Gagal memuat spreadsheet.');
    const item = found.data;
    if (!item) return apiError(res, 404, 'NOT_FOUND', 'Spreadsheet tidak ditemukan.');
    if (item.sourceType !== 'local') return apiError(res, 400, 'NOT_LOCAL', 'Hanya file lokal yang bisa dibuka foldernya.');
    if (!verifyLocal) return apiError(res, 501, 'NOT_SUPPORTED', 'Buka folder hanya tersedia saat SheetFinder dijalankan di komputer ini.');
    const at = now().toISOString();
    const res0 = await check(item.locationPath);
    if (res0.status !== 'ok') {
      const updated = await repo.setStatus(ws, id, res0.status, at);
      if (!updated.ok) return sendRepoFailure(res, updated, 'Gagal memperbarui status.');
      return okJson(res, 409, {
        error: { code: 'FILE_NOT_FOUND', message: 'File tidak ditemukan di lokasi ini.', details: { item: updated.data } },
        item: updated.data,
      });
    }
    const revealed = await launcher.revealInExplorer(item.locationPath);
    if (!revealed.ok) return apiError(res, 502, 'REVEAL_FAILED', revealed.message || 'Gagal membuka folder.');
    return res.json({ ok: true });
  });

  // ---------------------------------------------------------------- verify
  app.post('/api/verify', async (req, res) => {
    const summary = await verifyAll(repo, req.workspaceId, verifyOpts);
    if (!summary.ok) return sendRepoFailure(res, summary, 'Gagal memverifikasi lokasi.');
    return okJson(res, 200, {
      healthy: summary.healthy,
      missing: summary.missing,
      unchecked: summary.unchecked,
      lastVerifiedAt: summary.lastVerifiedAt,
      items: summary.items,
    });
  });

  // ---------------------------------------------------------------- backup export
  app.get('/api/export', async (req, res) => {
    const ws = req.workspaceId;
    const [list, jobs] = await Promise.all([repo.list(ws), repo.listJobs(ws)]);
    if (!list.ok) return sendRepoFailure(res, list, 'Gagal membuat backup.');
    if (!jobs.ok) return sendRepoFailure(res, jobs, 'Gagal membuat backup.');
    const backup = buildBackup(list.data, { now, jobs: jobs.data.map((j) => j.name) });
    const filename = `sheetfinder-backup-${localDateStamp(now())}.json`;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    return res.send(JSON.stringify(backup, null, 2));
  });

  // ---------------------------------------------------------------- backup import (merge only)
  app.post('/api/import', async (req, res) => {
    const body = req.body;
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return apiError(res, 400, 'INVALID_BACKUP', 'File backup tidak dikenali.');
    }
    if (body.mode !== undefined && body.mode !== 'merge') {
      return apiError(res, 400, 'UNSUPPORTED_MODE', 'Hanya mode merge yang didukung.');
    }
    if (!(await ensureWorkspace(req, res))) return undefined;
    const { workspaceId: _ignoredWorkspaceId, workspace_id: _ignoredWorkspaceId2, ...envelope } = body;
    const result = await importMerge(repo, envelope, { check, now, workspaceId: req.workspaceId });
    if (!result.ok) {
      if (result.code === 'DATABASE_ERROR' || result.code === 'SUPABASE_NOT_CONFIGURED') return sendRepoFailure(res, result, 'Gagal mengimpor backup.');
      return apiError(res, 400, result.code, result.message);
    }
    return okJson(res, 200, { added: result.added, skipped: result.skipped, invalid: result.invalid, items: result.items });
  });

  // ---------------------------------------------------------------- unknown API + static
  app.use('/api', (req, res) => apiError(res, 404, 'NOT_FOUND', 'Endpoint tidak ditemukan.'));

  if (staticDir) {
    const indexFile = path.join(staticDir, 'index.html');
    if (fs.existsSync(indexFile)) {
      app.use(express.static(staticDir, { index: false, maxAge: '1h' }));
      app.use((req, res, next) => {
        if (req.method !== 'GET' && req.method !== 'HEAD') return next();
        return res.sendFile(indexFile);
      });
    }
  }

  // JSON parse errors and unexpected failures.
  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    if (err?.type === 'entity.too.large') {
      return apiError(res, 413, 'PAYLOAD_TOO_LARGE', 'Data terlalu besar (maksimal 1 MB).');
    }
    if (err instanceof SyntaxError && 'body' in err) {
      return apiError(res, 400, 'INVALID_JSON', 'Format JSON tidak valid.');
    }
    console.error('[sheetfinder] unexpected error:', err);
    if (res.headersSent) return next(err);
    return apiError(res, 500, 'INTERNAL_ERROR', 'Terjadi kesalahan di server.');
  });

  return {
    app,
    repo,
    supabase,
    close: async () => {
      if (typeof onClose === 'function') await onClose();
    },
  };
}

export { bigintSafe, okJson, parseId, sortItems, filterItems, buildMeta, sendRepoFailure, dbErrorMessage, isUniqueViolation };
