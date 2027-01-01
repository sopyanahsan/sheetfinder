// Input validation & normalization for spreadsheet write bodies (zod + domain rules from the PRD).
import { z } from 'zod';
import { extractDriveFileId, locationError } from './link.js';
import { quoteLabel } from './prompt-guard.js';
import { TODO_MAX_ITEMS, TODO_TEXT_MAX, newTodoId, todosFromNotes } from '../shared/todos.js';

export const LIMITS = {
  name: 120,
  job: 80,
  location: 500,
  notes: 1000,
  todos: TODO_MAX_ITEMS,
  todoText: TODO_TEXT_MAX,
  tags: 10,
  tag: 24,
};

const todoItemSchema = z.object({
  id: z.string().max(80, 'ID todo terlalu panjang.').optional(),
  text: z
    .string({ error: 'Teks todolist harus berupa teks.' })
    .trim()
    .min(1, 'Teks todolist wajib diisi.')
    .max(TODO_TEXT_MAX, `Setiap todo maksimal ${TODO_TEXT_MAX} karakter.`),
  done: z.boolean({ error: 'Status todo harus boolean.' }).optional().default(false),
});

const todoListSchema = z
  .array(todoItemSchema, { error: 'Todolist harus berupa daftar.' })
  .max(TODO_MAX_ITEMS, `Maksimal ${TODO_MAX_ITEMS} todo.`);

/** Assigns ids where missing/duplicated and strips control chars; assumes items already validated. */
export function cleanTodoItems(list) {
  const out = [];
  const seen = new Set();
  for (const raw of Array.isArray(list) ? list : []) {
    if (!raw || typeof raw !== 'object') continue;
    const text = typeof raw.text === 'string' ? raw.text.trim() : '';
    if (!text) continue;
    let id = typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim().slice(0, 80) : newTodoId();
    while (seen.has(id)) id = newTodoId();
    seen.add(id);
    out.push({ id, text: text.slice(0, TODO_TEXT_MAX), done: raw.done === true });
    if (out.length >= TODO_MAX_ITEMS) break;
  }
  return out;
}

/** Accepts the four priority levels; legacy "normal" maps to "biasa" (label "B aja"). */
export function normalizePriority(value) {
  const v = typeof value === 'string' ? value.trim().toLowerCase() : '';
  if (v === 'urgent' || v === 'penting' || v === 'nanti' || v === 'biasa') return v;
  if (v === 'normal') return 'biasa';
  return null;
}

const CONTROL_CHARS = /[\u0000-\u001F]/;
const LOCAL_PATH = /^(?:[A-Za-z]:[\\/]|\\\\[^\\]+\\[^\\]+)/;

/**
 * Accepts both the canonical camelCase body (`sourceType`, `locationPath`, `allowDuplicate`, …)
 * and the legacy snake_case names (`location_type`, `location`, …). `workspace_id` is never read:
 * the workspace always comes from the validated `X-Workspace-Id` header.
 */
function pickKey(obj, ...keys) {
  for (const key of keys) {
    if (obj[key] !== undefined) return obj[key];
  }
  return undefined;
}

export const spreadsheetSchema = z.object({
  name: z
    .string({ error: 'Nama spreadsheet wajib diisi.' })
    .trim()
    .min(1, 'Nama spreadsheet wajib diisi.')
    .max(LIMITS.name, `Nama spreadsheet maksimal ${LIMITS.name} karakter.`),
  job: z
    .string({ error: 'Pekerjaan / proyek wajib diisi.' })
    .trim()
    .min(1, 'Pekerjaan / proyek wajib diisi.')
    .max(LIMITS.job, `Pekerjaan / proyek maksimal ${LIMITS.job} karakter.`),
  sourceType: z.enum(['local', 'link'], { error: 'Tipe lokasi harus "local" atau "link".' }),
  locationPath: z
    .string({ error: 'Path file / URL wajib diisi.' })
    .trim()
    .min(1, 'Path file / URL wajib diisi.')
    .max(LIMITS.location, `Path file / URL maksimal ${LIMITS.location} karakter.`),
  tags: z.array(z.string({ error: 'Setiap tag harus berupa teks.' }), { error: 'Tag harus berupa daftar teks.' })
    .optional()
    .default([]),
  todos: todoListSchema.optional(),
  priority: z.enum(['urgent', 'penting', 'biasa', 'nanti'], { error: 'Prioritas harus salah satu dari urgent, penting, biasa, nanti.' }).optional().default('biasa'),
  // Legacy field kept for older clients/backups: converted to todo items when todos is absent.
  notes: z
    .string({ error: 'Catatan harus berupa teks.' })
    .trim()
    .max(LIMITS.notes, `Catatan maksimal ${LIMITS.notes} karakter.`)
    .optional()
    .default(''),
  allowDuplicate: z.boolean().optional().default(false),
  allowMissing: z.boolean().optional().default(false),
});

/** Normalizes tags: trim, lowercase, drop empties & duplicates, max 10 items of 1–24 chars. */
export function normalizeTags(input) {
  let arr = input;
  if (typeof arr === 'string') arr = arr.split(',');
  if (!Array.isArray(arr)) return { error: 'Tag harus berupa daftar teks.' };
  const out = [];
  for (const raw of arr) {
    if (typeof raw !== 'string') return { error: 'Setiap tag harus berupa teks.' };
    const t = raw.trim().toLowerCase();
    if (!t) continue;
    if (CONTROL_CHARS.test(t)) return { error: 'Tag mengandung karakter yang tidak didukung.' };
    if (t.length > LIMITS.tag) return { error: `Setiap tag maksimal ${LIMITS.tag} karakter.` };
    if (!out.includes(t)) out.push(t);
  }
  if (out.length > LIMITS.tags) return { error: `Maksimal ${LIMITS.tags} tag.` };
  return { tags: out };
}

export function isValidLocalPath(location) {
  return LOCAL_PATH.test(location) && !CONTROL_CHARS.test(location);
}

export function isValidLinkUrl(location) {
  if (/\s/.test(location)) return false;
  try {
    const u = new URL(location);
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}

/** Mirrors src/lib/validation.ts: http(s) URL plus Google Drive / OneDrive shape checks. */
export function linkError(location) {
  if (!isValidLinkUrl(location)) return 'URL harus diawali http:// atau https:// dan valid.';
  return locationError('link', location);
}

/**
 * drive_file_id for storage: only link entries carry one, computed from the Google Drive /
 * Sheets URL. Local paths and non-Drive links (OneDrive, other sites) get null.
 */
export function driveFileIdFor(sourceType, locationPath) {
  return sourceType === 'link' ? extractDriveFileId(locationPath) : null;
}

function issueField(issue) {
  const key = Array.isArray(issue.path) && issue.path.length ? String(issue.path[0]) : '_';
  // Validation messages use the canonical camelCase field names.
  return key.replace(/^source_type$/, 'sourceType').replace(/^location_type$/, 'sourceType').replace(/^location$/, 'locationPath').replace(/^location_path$/, 'locationPath');
}

/**
 * Validates a POST/PATCH body.
 * @returns {{ok:true, value:object} | {ok:false, code:string, message:string, details:object}}
 */
export function validateSpreadsheetInput(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { ok: false, code: 'VALIDATION_ERROR', message: 'Data yang dikirim tidak valid.', details: { _: 'Body harus berupa objek JSON.' } };
  }
  const details = {};
  // Canonical camelCase keys, with snake_case accepted as an alias for older clients/backups.
  const input = {
    name: body.name,
    job: body.job,
    sourceType: pickKey(body, 'sourceType', 'source_type', 'locationType', 'location_type'),
    locationPath: pickKey(body, 'locationPath', 'location_path', 'location'),
    tags: body.tags,
    todos: body.todos,
    priority: body.priority === 'normal' ? 'biasa' : body.priority,
    notes: body.notes,
    allowDuplicate: pickKey(body, 'allowDuplicate', 'allow_duplicate'),
    allowMissing: pickKey(body, 'allowMissing', 'allow_missing'),
  };
  if (input.allowDuplicate === undefined) delete input.allowDuplicate;
  if (input.allowMissing === undefined) delete input.allowMissing;
  if (input.todos === undefined) delete input.todos;
  if (input.priority === undefined) delete input.priority;
  if (input.notes === undefined) delete input.notes;
  if (input.tags === undefined) delete input.tags;
  if (typeof input.allowDuplicate === 'string' && /^(true|false)$/i.test(input.allowDuplicate)) {
    input.allowDuplicate = input.allowDuplicate.toLowerCase() === 'true';
  }
  if (typeof input.allowMissing === 'string' && /^(true|false)$/i.test(input.allowMissing)) {
    input.allowMissing = input.allowMissing.toLowerCase() === 'true';
  }

  // Tags may also arrive as a comma separated string ("a, b, A"); normalize before the schema check.
  if (typeof input.tags === 'string') {
    const norm = normalizeTags(input.tags);
    if (norm.error) return { ok: false, code: 'VALIDATION_ERROR', message: norm.error, details: { tags: norm.error } };
    input.tags = norm.tags;
  }

  const parsed = spreadsheetSchema.safeParse(input);
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      const key = issueField(issue);
      if (!details[key]) details[key] = issue.message;
    }
  }

  const src = parsed.success ? parsed.data : null;
  const raw = input;

  // Tags (also accept a comma separated string for robustness).
  let tags = [];
  if (!details.tags && raw.tags !== undefined) {
    const norm = normalizeTags(raw.tags);
    if (norm.error) details.tags = norm.error;
    else tags = norm.tags;
  }
  if (!details.locationPath && typeof raw.locationPath === 'string' && raw.locationPath.trim()) {
    const loc = raw.locationPath.trim();
    if (raw.sourceType === 'link') {
      const err = linkError(loc);
      if (err) details.locationPath = err;
    } else if (raw.sourceType === 'local') {
      if (LOCAL_PATH.test(loc) === false || CONTROL_CHARS.test(loc)) {
        details.locationPath = CONTROL_CHARS.test(loc)
          ? 'Path mengandung karakter yang tidak didukung.'
          : 'Path lokal harus absolut, contoh C:\\Folder\\file.xlsx atau \\\\server\\share\\file.xlsx.';
      }
    }
  }
  if (!details.name && typeof body.name === 'string' && !src?.name) details.name = 'Nama spreadsheet wajib diisi.';
  if (!details.job && typeof body.job === 'string' && !src?.job) details.job = 'Pekerjaan / proyek wajib diisi.';
  if (!details.notes && typeof body.notes === 'string' && typeof src?.notes === 'string' && body.notes.trim().length > LIMITS.notes) {
    details.notes = `Catatan maksimal ${LIMITS.notes} karakter.`;
  }
  if (input.allowDuplicate !== undefined && typeof input.allowDuplicate !== 'boolean' && !details.allowDuplicate) {
    details.allowDuplicate = 'allowDuplicate harus boolean.';
  }
  if (input.allowMissing !== undefined && typeof input.allowMissing !== 'boolean' && !details.allowMissing) {
    details.allowMissing = 'allowMissing harus boolean.';
  }

  if (Object.keys(details).length) {
    const first = Object.values(details)[0];
    return { ok: false, code: 'VALIDATION_ERROR', message: first, details };
  }

  let todos = [];
  if (raw.todos !== undefined) {
    if (Array.isArray(src?.todos)) todos = cleanTodoItems(src.todos);
  } else if (typeof raw.notes === 'string' && raw.notes.trim()) {
    todos = todosFromNotes(raw.notes);
  }

  const value = {
    name: src.name,
    job: src.job,
    sourceType: src.sourceType,
    locationPath: src.locationPath,
    driveFileId: driveFileIdFor(src.sourceType, src.locationPath),
    tags,
    todos,
    priority: normalizePriority(src.priority) ?? 'biasa',
    allowDuplicate: Boolean(src.allowDuplicate),
    allowMissing: Boolean(src.allowMissing),
  };
  return { ok: true, value };
}

// ---------------------------------------------------------------- managed jobs
export const jobNameSchema = z
  .string({ error: 'Nama pekerjaan wajib diisi.' })
  .trim()
  .min(1, 'Nama pekerjaan wajib diisi.')
  .max(LIMITS.job, `Nama pekerjaan maksimal ${LIMITS.job} karakter.`);

/** Validates a POST/PUT body for /api/jobs (`{ name }`). */
export function validateJobInput(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { ok: false, code: 'VALIDATION_ERROR', message: 'Data yang dikirim tidak valid.', details: { _: 'Body harus berupa objek JSON.' } };
  }
  const parsed = jobNameSchema.safeParse(body.name);
  if (!parsed.success) {
    const message = parsed.error.issues[0]?.message || 'Nama pekerjaan tidak valid.';
    return { ok: false, code: 'VALIDATION_ERROR', message, details: { name: message } };
  }
  if (CONTROL_CHARS.test(parsed.data)) {
    const message = 'Nama pekerjaan mengandung karakter yang tidak didukung.';
    return { ok: false, code: 'VALIDATION_ERROR', message, details: { name: message } };
  }
  return { ok: true, value: { name: parsed.data } };
}

const ISO_OR_NULL = z.union([z.string().datetime({ offset: true }), z.null()]);

export const backupItemSchema = z.object({
  name: spreadsheetSchema.shape.name,
  job: spreadsheetSchema.shape.job,
  sourceType: z.enum(['local', 'link']).optional(),
  source_type: z.enum(['local', 'link']).optional(),
  locationPath: spreadsheetSchema.shape.locationPath.optional(),
  location_path: spreadsheetSchema.shape.locationPath.optional(),
  location: spreadsheetSchema.shape.locationPath.optional(),
  location_type: z.enum(['local', 'link']).optional(),
  tags: z.array(z.string()).optional().default([]),
  todos: todoListSchema.optional(),
  priority: z.enum(['urgent', 'penting', 'biasa', 'nanti'], { error: 'Prioritas harus salah satu dari urgent, penting, biasa, nanti.' }).optional().default('biasa'),
  notes: z.string().max(1000, 'Catatan maksimal 1000 karakter.').optional().default(''),
  openCount: z.number().int().min(0).max(1_000_000_000).optional(),
  open_count: z.number().int().min(0).max(1_000_000_000).optional(),
  lastOpenedAt: ISO_OR_NULL.optional(),
  last_opened_at: ISO_OR_NULL.optional(),
  createdAt: z.string().datetime({ offset: true }).optional(),
  created_at: z.string().datetime({ offset: true }).optional(),
  updatedAt: z.string().datetime({ offset: true }).optional(),
  updated_at: z.string().datetime({ offset: true }).optional(),
});

/** Validates one backup item for import merge (accepts both camelCase and snake_case backups). */
export function validateBackupItem(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { error: 'Item tidak valid.' };
  const parsed = backupItemSchema.safeParse({
    ...raw,
    priority: raw && typeof raw === 'object' && raw.priority === 'normal' ? 'biasa' : raw?.priority,
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message || 'Item tidak valid.' };
  const v = parsed.data;
  const sourceType = pickKey(v, 'sourceType', 'source_type', 'locationType', 'location_type');
  const locationPath = pickKey(v, 'locationPath', 'location_path', 'location');
  const name = v.name;
  const job = v.job;
  if (!sourceType) return { error: 'Tipe lokasi harus "local" atau "link".' };
  if (!locationPath) return { error: 'Path file / URL wajib diisi.' };
  const norm = normalizeTags(v.tags);
  if (norm.error) return { error: norm.error };
  if (sourceType === 'link' && linkError(locationPath)) return { error: 'URL tidak valid.' };
  if (sourceType === 'local' && !isValidLocalPath(locationPath)) return { error: 'Path lokal tidak valid.' };
  if (v.notes.length > LIMITS.notes) return { error: 'Catatan terlalu panjang.' };
  const todos = Array.isArray(v.todos) ? cleanTodoItems(v.todos) : todosFromNotes(v.notes);
  return {
    value: {
      name,
      job,
      sourceType,
      locationPath,
      driveFileId: driveFileIdFor(sourceType, locationPath),
      tags: norm.tags,
      todos,
      priority: normalizePriority(v.priority) ?? 'biasa',
      openCount: pickKey(v, 'openCount', 'open_count') ?? 0,
      lastOpenedAt: pickKey(v, 'lastOpenedAt', 'last_opened_at') ?? null,
      createdAt: pickKey(v, 'createdAt', 'created_at'),
      updatedAt: pickKey(v, 'updatedAt', 'updated_at'),
    },
  };
}

// Re-exported for callers that build user-facing conflict messages (defangs control chars / markers).
export { quoteLabel };
