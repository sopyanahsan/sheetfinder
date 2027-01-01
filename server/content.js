// Server-side content-change detection for the Activity Heatmap.
//
// A day only counts when a file is opened AND its content hash differs from the last stored
// revision. This module turns the bytes of a file (on the local disk, or fetched from a public
// link) into a fingerprint and a human summary ("3 sel berubah") without touching the UI.
import {
  contentHash,
  hashCells,
  hashFileBytes,
  isTextFormat,
} from '../shared/file-content.js';
import { looksLikeZip, readXlsx } from '../shared/xlsx.js';

/** Max file size read for fingerprinting (5 MB). Larger files fall back to head+tail sampling. */
export const MAX_FINGERPRINT_BYTES = 5 * 1024 * 1024;
/** Max link body read (2 MB) — public sheet exports are much smaller in practice. */
export const MAX_LINK_BYTES = 2 * 1024 * 1024;
const LINK_TIMEOUT_MS = 4000;

/** Extension → kind. `sheet` files are parsed from .xlsx, `text` files are normalised text. */
export function contentKindOf(name) {
  const ext = String(name ?? '').split('.').pop()?.toLowerCase() ?? '';
  if (ext === 'xlsx' || ext === 'xlsm' || ext === 'ods') return 'xlsx';
  if (isTextFormat(ext)) return 'text';
  return 'binary';
}

/**
 * Fingerprints a local file's bytes. Returns `null` when the file is unreadable/empty so the
 * caller records a plain open (no heatmap contribution) instead of failing the open.
 * @param {string} name
 * @param {Uint8Array | Buffer} bytes
 * @returns {Promise<{ hash: string, kind: string, summary: string } | null>}
 */
export async function fingerprintFileBytes(name, bytes) {
  const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  if (!view.length) return null;
  const kind = contentKindOf(name);
  if (kind === 'xlsx' && looksLikeZip(view)) {
    try {
      const { cells } = await readXlsx(view);
      return { hash: hashCells(cells), kind: 'sheet', summary: 'Isi spreadsheet berubah' };
    } catch {
      // Not a readable workbook (protected/corrupt): fall through to the byte fingerprint.
    }
  }
  const out = hashFileBytes(name, view);
  if (!out) return null;
  return {
    hash: out.hash,
    kind: out.kind,
    summary: out.kind === 'text' ? 'Isi file teks berubah' : 'Isi file berubah',
  };
}

/**
 * Reads a local file (bounded to MAX_FINGERPRINT_BYTES) and fingerprints it.
 * @param {string} name
 * @param {string} locationPath
 * @returns {Promise<{ hash: string, kind: string, summary: string } | null>}
 */
export async function fingerprintLocalFile(name, locationPath, { fs } = {}) {
  const fileSystem = fs ?? (await import('node:fs'));
  let handle;
  try {
    const stat = await fileSystem.promises.stat(locationPath);
    if (!stat.isFile() || stat.size === 0) return null;
    handle = await fileSystem.promises.open(locationPath, 'r');
    const size = Math.min(stat.size, MAX_FINGERPRINT_BYTES);
    const buf = new Uint8Array(size);
    const { bytesRead } = await handle.read(buf, 0, size, 0);
    const head = buf.subarray(0, bytesRead);
    if (stat.size > size) {
      // Oversized file: hash size + first and last chunk so edits anywhere in the sampled range count.
      const tailSize = Math.min(stat.size - size, 64 * 1024);
      const tail = new Uint8Array(tailSize);
      const t = await handle.read(tail, 0, tailSize, stat.size - tailSize);
      const joined = new Uint8Array(head.length + t.bytesRead);
      joined.set(head, 0);
      joined.set(tail.subarray(0, t.bytesRead), head.length);
      return { hash: `<big:${stat.size}:${contentHash(joined)}>`, kind: 'binary', summary: 'Isi file berubah' };
    }
    return await fingerprintFileBytes(name, head);
  } catch {
    return null;
  } finally {
    try { await handle?.close(); } catch { /* already closed */ }
  }
}

/**
 * Recognises the public export URL of a shared online spreadsheet so it can be fetched as CSV:
 *   Google Sheets  → https://docs.google.com/spreadsheets/d/<id>/export?format=csv
 *   Google Drive   → https://drive.google.com/uc?export=download&id=<id> (file must be public)
 * Other links (OneDrive, Dropbox, arbitrary sites) return null: their content cannot be read
 * from here, so an open is only counted as "opened", never as a content update.
 * @param {string} url
 * @returns {{ exportUrl: string, id: string | null } | null}
 */
export function sheetExportUrl(url) {
  let u;
  try { u = new URL(String(url ?? '')); } catch { return null; }
  const host = u.hostname.toLowerCase().replace(/^www\./, '');
  if (host === 'docs.google.com') {
    const m = /^\/spreadsheets\/d\/([^/]+)/.exec(u.pathname);
    if (m) {
      // Both older `?gid=` links and the usual `#gid=` fragment pick the sheet tab.
      const hashGid = /(?:^|[#&])gid=(\d+)/.exec(u.hash)?.[1];
      const gid = u.searchParams.get('gid') ?? hashGid;
      return {
        exportUrl: `https://docs.google.com/spreadsheets/d/${m[1]}/export?format=csv${gid ? `&gid=${encodeURIComponent(gid)}` : ''}`,
        id: m[1],
      };
    }
    return null;
  }
  if (host === 'drive.google.com') {
    const id = u.searchParams.get('id') ?? /^\/file\/d\/([^/]+)/.exec(u.pathname)?.[1] ?? null;
    if (id) return { exportUrl: `https://drive.google.com/uc?export=download&id=${encodeURIComponent(id)}`, id };
  }
  return null;
}

/**
 * Fetches the exported content of a shared online spreadsheet and fingerprints it. Returns null
 * when the link is not an exportable sheet, the file is private (HTML login page), or the fetch
 * times out — the caller then records only the open.
 * @param {string} url
 * @param {{ fetchImpl?: typeof fetch, timeoutMs?: number }} [opts]
 * @returns {Promise<{ hash: string, kind: string, summary: string } | null>}
 */
export async function fingerprintOnlineSheet(url, { fetchImpl = globalThis.fetch, timeoutMs = LINK_TIMEOUT_MS } = {}) {
  const target = sheetExportUrl(url);
  if (!target || typeof fetchImpl !== 'function') return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetchImpl(target.exportUrl, { redirect: 'follow', signal: controller.signal });
    if (!res.ok) return null;
    const type = String(res.headers?.get?.('content-type') ?? '').toLowerCase();
    // A private file answers with an HTML sign-in page: not the sheet content.
    if (type.includes('text/html')) return null;
    const buf = new Uint8Array(await res.arrayBuffer());
    const view = buf.subarray(0, Math.min(buf.length, MAX_LINK_BYTES));
    if (!view.length) return null;
    // CSV export of Google Sheets is text; binary Drive files are xlsx.
    if (looksLikeZip(view)) return await fingerprintFileBytes('export.xlsx', view);
    return { hash: hashCells(new TextDecoder('utf-8').decode(view)), kind: 'text', summary: 'Isi spreadsheet berubah' };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Describes a content diff between two fingerprints for the activity log / heatmap tooltip.
 * @param {{ kind?: string }} _fp
 * @returns {string}
 */
export function activitySummary(_fp) {
  return 'Update isi file';
}
