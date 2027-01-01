/**
 * Reads the content of a spreadsheet entry in the browser to predict whether opening it will be
 * a valid content update (content changed since the last stored revision).
 *
 * The logic is split from the UI on purpose: the heatmap never computes anything itself — the
 * server records the update (POST /open → sf_record_content_update) and the heatmap only renders
 * the day buckets returned by GET /api/activity.
 *
 * For online sheets the browser can read a CORS-friendly copy of the content:
 *   Google Sheets → gviz/tq?tqx=out:csv (same CSV shape as the server's export?format=csv)
 *   Google Drive  → uc?export=download&id=… (public files; xlsx parsed client-side)
 * Anything that is not readable here returns null and the server's own fingerprint is used.
 */
import { hashCells } from '../../shared/file-content.js';
import { looksLikeZip, readXlsx } from '../../shared/xlsx.js';
import type { SpreadsheetItem } from './types';

/** Public, CORS-enabled CSV view of a Google Sheets link (same content as the export CSV). */
export function sheetExportUrls(url: string): { csv?: string; binary?: string } | null {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  const host = u.hostname.toLowerCase().replace(/^www\./, '');
  if (host === 'docs.google.com') {
    const m = /^\/spreadsheets\/(?:u\/\d+\/)?d\/([^/]+)/.exec(u.pathname);
    if (!m) return null;
    const hashGid = /(?:^|[#&])gid=(\d+)/.exec(u.hash)?.[1];
    const gid = u.searchParams.get('gid') ?? hashGid;
    const base = `https://docs.google.com/spreadsheets/d/${m[1]}/gviz/tq?tqx=out:csv${gid ? `&gid=${encodeURIComponent(gid)}` : ''}`;
    // The plain csv export is sent with CORS headers too; gviz is the fallback for sheets where
    // the export route redirects to a login page for private files.
    return { csv: base };
  }
  if (host === 'drive.google.com') {
    const id = u.searchParams.get('id') ?? /^\/file\/d\/([^/]+)/.exec(u.pathname)?.[1] ?? null;
    if (id) return { binary: `https://drive.google.com/uc?export=download&id=${encodeURIComponent(id)}` };
  }
  return null;
}

/**
 * Fingerprint the content of an online sheet the browser can read. Returns null for links whose
 * content is not publicly readable (the open is then recorded as an open WITHOUT an update).
 */
export async function hashRemoteSheet(url: string, fetchImpl: typeof fetch = fetch): Promise<{ contentHash: string; contentKind: string } | null> {
  const targets = sheetExportUrls(url);
  if (!targets) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4000);
  try {
    if (targets.csv) {
      const res = await fetchImpl(targets.csv, { redirect: 'follow', signal: controller.signal });
      if (!res.ok) return null;
      const type = (res.headers.get('content-type') ?? '').toLowerCase();
      if (type.includes('text/html')) return null;
      const text = await res.text();
      if (!text.trim()) return null;
      return { contentHash: hashCells(text), contentKind: 'sheet' };
    }
    if (targets.binary) {
      const res = await fetchImpl(targets.binary, { redirect: 'follow', signal: controller.signal });
      if (!res.ok) return null;
      const buf = new Uint8Array(await res.arrayBuffer());
      if (!buf.length) return null;
      if (looksLikeZip(buf)) {
        try {
          const { cells } = await readXlsx(buf);
          return { contentHash: hashCells(cells), contentKind: 'sheet' };
        } catch {
          /* fall through to the byte fingerprint */
        }
      }
      return { contentHash: hashCells(new TextDecoder().decode(buf.subarray(0, 200_000))), contentKind: 'text' };
    }
    return null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Fingerprint a local file the user picked in the browser (File System Access API) — a static
 * page cannot read an arbitrary disk path, so this is only possible with a granted handle.
 * Returns null when no handle/permission is available.
 */
async function hashFileHandle(handle: FileSystemFileHandle): Promise<{ contentHash: string; contentKind: string } | null> {
  try {
    const file = await handle.getFile();
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (!bytes.length) return null;
    const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
    if (ext === 'xlsx' || ext === 'xlsm' || ext === 'ods') {
      if (looksLikeZip(bytes)) {
        try {
          const { cells } = await readXlsx(bytes);
          return { contentHash: hashCells(cells), contentKind: 'sheet' };
        } catch {
          /* fall through */
        }
      }
    }
    if (ext === 'csv' || ext === 'tsv' || ext === 'txt' || ext === 'json') {
      return { contentHash: hashCells(new TextDecoder().decode(bytes.subarray(0, 200_000))), contentKind: 'text' };
    }
    // Binary fallback: hash the bytes' length + head + tail so edits are detected.
    const head = bytes.subarray(0, Math.min(bytes.length, 64 * 1024));
    const tail = bytes.length > 64 * 1024 ? bytes.subarray(Math.max(0, bytes.length - 64 * 1024)) : new Uint8Array();
    const joined = new Uint8Array(head.length + tail.length);
    joined.set(head, 0);
    joined.set(tail, head.length);
    return { contentHash: `<big:${bytes.length}:${hashCells(Array.from(joined))}>`, contentKind: 'binary' };
  } catch {
    return null;
  }
}

/** Permissions granted for local files this session: path → handle. */
const handles = new Map<string, FileSystemFileHandle>();

type PickerWindow = Window & {
  showOpenFilePicker?: (opts?: { multiple?: boolean }) => Promise<FileSystemFileHandle[]>;
};

/**
 * Asks the user (once per session, path-keyed) for a local file handle so its content can be
 * fingerprinted. Must be called from a click so the picker is allowed by the browser.
 */
export async function pickLocalHandle(item: Pick<SpreadsheetItem, 'id' | 'name' | 'locationPath'>): Promise<void> {
  const picker = (window as PickerWindow).showOpenFilePicker;
  if (typeof picker !== 'function') return;
  try {
    const [handle] = await picker({ multiple: false });
    if (handle) handles.set(String(item.id), handle);
  } catch {
    /* user cancelled */
  }
}

/**
 * Computes the content fingerprint for an entry right before it is opened.
 * @returns `{ contentHash, contentKind }` or null when the browser cannot read the content
 *          (the server then falls back to its own reader).
 */
export async function prepareContentHash(item: Pick<SpreadsheetItem, 'id' | 'sourceType' | 'locationPath'>): Promise<{ contentHash: string; contentKind: string } | null> {
  if (item.sourceType === 'link') return hashRemoteSheet(item.locationPath);
  const handle = handles.get(String(item.id));
  return handle ? hashFileHandle(handle) : null;
}
