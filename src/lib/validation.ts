// Client-side form validation mirroring server/validate.js. The server remains the source of truth.
// Link rules (Google Drive / OneDrive shape checks) are shared with the server via ./link.
import { LIMITS } from './constants';
import type { LocationType, Priority, TodoItem } from './types';
import { isValidHttpUrl, locationError } from './link';

export { extractDriveFileId, isGoogleDriveLink, isOneDriveLink, locationError } from './link';

/** Normalizes the four priority levels; legacy "normal" (Biasa) maps to "biasa" ("B aja"). */
export function normalizePriority(value: unknown): Priority {
  const v = String(value ?? '').trim().toLowerCase();
  if (v === 'urgent') return 'urgent';
  if (v === 'penting') return 'penting';
  if (v === 'nanti') return 'nanti';
  return 'biasa';
}

const CONTROL_CHARS = /[\u0000-\u001F]/;
const LOCAL_PATH = /^(?:[A-Za-z]:[\\/]|\\\\[^\\]+\\[^\\]+)/;

export interface FormValues {
  name: string;
  job: string;
  location_type: LocationType;
  location: string;
  tagsInput: string;
  todos: TodoItem[];
  priority: Priority;
}

export interface FormErrors {
  name?: string;
  job?: string;
  location?: string;
  tags?: string;
  todos?: string;
}

export const EMPTY_FORM: FormValues = {
  name: '',
  job: '',
  // Online-only form: spreadsheets are always referenced by a public cloud link, never a local path.
  location_type: 'link',
  location: '',
  tagsInput: '',
  todos: [],
  priority: 'biasa',
};

/** Trims todo text and drops blank rows (used before saving the form or the detail popup). */
export function cleanTodos(todos: TodoItem[]): TodoItem[] {
  return todos
    .map((t) => ({ id: t.id, text: String(t.text ?? '').trim(), done: Boolean(t.done) }))
    .filter((t) => t.text.length > 0);
}

export function parseTagsClient(raw: string | string[]): { tags: string[]; error?: string } {
  const parts = Array.isArray(raw) ? raw : String(raw).split(',');
  const out: string[] = [];
  for (const part of parts) {
    const t = String(part).trim().toLowerCase();
    if (!t) continue;
    if (t.length > LIMITS.tag) return { tags: out, error: `Setiap tag maksimal ${LIMITS.tag} karakter.` };
    if (!out.includes(t)) out.push(t);
  }
  if (out.length > LIMITS.tags) return { tags: out, error: `Maksimal ${LIMITS.tags} tag.` };
  return { tags: out };
}

export function isValidLocalPath(location: string): boolean {
  return LOCAL_PATH.test(location) && !CONTROL_CHARS.test(location);
}

export function isValidLinkUrl(location: string): boolean {
  return isValidHttpUrl(location);
}

/** Error for the location field of the add/edit form (null when valid). */
export function validateLocation(sourceType: LocationType, location: string): string | null {
  return locationError(sourceType, location);
}

export function validateForm(values: FormValues): FormErrors {
  const errors: FormErrors = {};
  const name = values.name.trim();
  const job = values.job.trim();
  const location = values.location.trim();
  const todos = cleanTodos(values.todos);

  if (!name) errors.name = 'Nama spreadsheet wajib diisi.';
  else if (name.length > LIMITS.name) errors.name = `Nama spreadsheet maksimal ${LIMITS.name} karakter.`;

  if (!job) errors.job = 'Pekerjaan / proyek wajib diisi.';
  else if (job.length > LIMITS.job) errors.job = `Pekerjaan / proyek maksimal ${LIMITS.job} karakter.`;

  if (!location) errors.location = values.location_type === 'local' ? 'Path file wajib diisi.' : 'URL wajib diisi.';
  else if (location.length > LIMITS.location) {
    errors.location = `URL maksimal ${LIMITS.location} karakter.`;
  } else {
    // Google Drive / OneDrive links must look like real file share links; local paths must be absolute.
    const err = locationError(values.location_type, location);
    if (err) errors.location = err;
  }

  const tagCheck = parseTagsClient(values.tagsInput);
  if (tagCheck.error) errors.tags = tagCheck.error;

  if (todos.length > LIMITS.todos) errors.todos = `Maksimal ${LIMITS.todos} todo.`;
  else if (todos.some((t) => t.text.length > LIMITS.todoText)) errors.todos = `Setiap todo maksimal ${LIMITS.todoText} karakter.`;

  return errors;
}

export function hasErrors(errors: FormErrors): boolean {
  return Object.keys(errors).length > 0;
}

export function formFromItem(item: {
  name: string;
  job: string;
  sourceType: LocationType;
  locationPath: string;
  tags: string[];
  todos: TodoItem[];
  priority: Priority;
}): FormValues {
  return {
    name: item.name,
    job: item.job,
    location_type: item.sourceType,
    location: item.locationPath,
    tagsInput: item.tags.join(', '),
    todos: item.todos.map((t) => ({ ...t })),
    priority: normalizePriority(item.priority),
  };
}
