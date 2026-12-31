// CSV export, clipboard copy, and JSON backup download helpers.
import type { SpreadsheetItem, ViewId } from './types';
import { localDateStamp } from './format';
import { statusLabel } from './selectors';
import { apiUrl } from './api';
import { getWorkspaceId } from './workspace';
import { todosFromNotes } from './todos';

export function csvCell(value: unknown): string {
  const s = value == null ? '' : String(value);
  // Neutralize spreadsheet formulas coming from user text (CSV injection), then quote.
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export const CSV_HEADER = ['nama', 'pekerjaan', 'tipe', 'lokasi', 'status', 'tag', 'todolist', 'terakhir dibuka', 'jumlah dibuka'];

/** One-cell text form of a checklist: "[x] Selesai; [ ] Belum". */
export function todoListText(todos: { text: string; done: boolean }[]): string {
  return todos.map((t) => `${t.done ? '[x]' : '[ ]'} ${t.text}`).join('; ');
}

/** CSV of exactly the rows currently shown (after filters + sort). UTF-8 BOM so Excel opens it cleanly. */
export function buildCsv(rows: SpreadsheetItem[]): string {
  const lines = [CSV_HEADER.map(csvCell).join(',')];
  for (const it of rows) {
    lines.push([
      it.name,
      it.job,
      it.fileExt.toUpperCase(),
      it.locationPath,
      statusLabel(it.locationStatus),
      it.tags.join(', '),
      todoListText(it.todos),
      it.lastOpenedAt ?? '',
      it.openCount,
    ].map(csvCell).join(','));
  }
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}

export function downloadBlob(filename: string, blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function exportCsvDownload(rows: SpreadsheetItem[], view: ViewId, now: Date = new Date()): string {
  const filename = `sheetfinder-${view}-${localDateStamp(now)}.csv`;
  downloadBlob(filename, new Blob([buildCsv(rows)], { type: 'text/csv;charset=utf-8' }));
  return filename;
}

/** Downloads the full JSON backup produced by GET /api/export (for the active workspace). */
export async function exportBackupDownload(now: Date = new Date()): Promise<string> {
  let res: Response;
  try {
    const wsId = getWorkspaceId();
    res = await fetch(apiUrl('/export'), {
      headers: wsId ? { 'X-Workspace-Id': wsId } : {},
    });
  } catch {
    throw new Error('Tidak dapat terhubung ke server.');
  }
  if (!res.ok) throw new Error('Gagal membuat backup JSON.');
  const blob = await res.blob();
  const disposition = res.headers.get('Content-Disposition') ?? '';
  const match = /filename="([^"]+)"/.exec(disposition);
  const filename = match?.[1] ?? `sheetfinder-backup-${localDateStamp(now)}.json`;
  downloadBlob(filename, blob);
  return filename;
}

/** Copies text to the clipboard, falling back to a hidden textarea + execCommand. */
export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* permission denied or insecure context → try the legacy path */
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.top = '-1000px';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  } catch {
    return false;
  }
}

/** Parses backup text; returns items or a user-facing Indonesian error. */
export function parseBackupText(text: string): { ok: true; items: unknown[]; exportedAt?: string } | { ok: false; error: string } {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { ok: false, error: 'File bukan JSON yang valid.' };
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return { ok: false, error: 'File backup tidak dikenali.' };
  }
  const obj = data as Record<string, unknown>;
  if (obj.app !== undefined && obj.app !== 'sheetfinder') {
    return { ok: false, error: 'File ini bukan backup SheetFinder.' };
  }
  if (obj.version !== undefined && obj.version !== 1) {
    return { ok: false, error: `Versi backup tidak dikenal (${String(obj.version)}).` };
  }
  if (!Array.isArray(obj.items)) {
    return { ok: false, error: 'File backup tidak memiliki daftar items.' };
  }
  return { ok: true, items: obj.items, exportedAt: typeof obj.exported_at === 'string' ? obj.exported_at : undefined };
}

/**
 * Normalizes one backup entry to camelCase before it is sent to POST /api/import. Old backups
 * (snake_case, `location_type`/`location`) and new ones (camelCase) both work; the server
 * accepts either shape too. `workspace_id` in a backup file is ignored.
 */
export function normalizeBackupItem(raw: unknown): unknown {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return raw;
  const r = raw as Record<string, unknown>;
  const pick = (...keys: string[]) => {
    for (const k of keys) if (r[k] !== undefined) return r[k];
    return undefined;
  };
  const out: Record<string, unknown> = { ...r };
  const sourceType = pick('sourceType', 'source_type', 'locationType', 'location_type');
  const locationPath = pick('locationPath', 'location_path', 'location');
  if (sourceType !== undefined) out.sourceType = sourceType;
  if (locationPath !== undefined) out.locationPath = locationPath;
  const openCount = pick('openCount', 'open_count');
  if (openCount !== undefined) out.openCount = openCount;
  const lastOpenedAt = pick('lastOpenedAt', 'last_opened_at');
  if (lastOpenedAt !== undefined) out.lastOpenedAt = lastOpenedAt;
  const createdAt = pick('createdAt', 'created_at');
  if (createdAt !== undefined) out.createdAt = createdAt;
  const updatedAt = pick('updatedAt', 'updated_at');
  if (updatedAt !== undefined) out.updatedAt = updatedAt;
  // Old backups carry Catatan text; the todo list replaced it, so convert to todo items.
  if (out.todos === undefined) {
    const notes = pick('notes', 'catatan');
    if (typeof notes === 'string' && notes.trim()) out.todos = todosFromNotes(notes);
  }
  delete out.notes;
  for (const k of ['source_type', 'locationType', 'location_type', 'location', 'location_path', 'open_count', 'last_opened_at', 'created_at', 'updated_at', 'workspace_id', 'workspaceId', 'id']) {
    delete out[k];
  }
  return out;
}
