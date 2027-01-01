// Content-change detection shared by the Node API and the browser bundle.
//
// The activity heatmap only counts a day when a file was opened AND its content changed since
// the last time it was seen (a different content revision / hash). Opening a file without
// changing its content never records a valid update.
//
// Two independent helpers make up the check:
//   1. `djb2Hash` / `hashCells` — a fast, deterministic content fingerprint (the "diff-hash").
//   2. `diffCells` / `hasContentChanged` — a structural diff of the cell grid that ignores
//      trailing empty rows/columns, whitespace-only padding and number formatting (`"10"` vs 10).
//
// Plain ESM JavaScript with JSDoc types; type declarations live in shared/file-content.d.ts.
// Keep this file dependency-free: Vercel runs it unbundled and the browser imports it via Vite.

/** Max sheet cells read for hashing (guards against huge or hostile files). */
export const MAX_SHEET_CELLS = 5000;
/** Max text characters read for a CSV/JSON/text fingerprint. */
export const MAX_TEXT_CHARS = 200_000;
/** Rows/columns compared by the structural diff (the grid is clipped, never rejected). */
export const DIFF_MAX_ROWS = 200;
export const DIFF_MAX_COLS = 50;

/**
 * 32-bit FNV-1a hash rendered as 8 lowercase hex chars. Not cryptographic — it is a fingerprint
 * used to tell "same content" from "different content" and to spot edits, not a security boundary.
 * @param {string} input
 * @returns {string}
 */
export function fnv1a(input) {
  const text = String(input ?? '');
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}

/**
 * 64-bit DJB2 (two interleaved lanes) rendered as 16 hex chars. Combined with `fnv1a` it makes
 * accidental collisions between two different sheets negligible.
 * @param {string} input
 * @returns {string}
 */
export function djb2(input) {
  const text = String(input ?? '');
  let a = 5381;
  let b = 52711;
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    a = (Math.imul(a, 33) + code) >>> 0;
    b = (Math.imul(b, 31) + code) >>> 0;
  }
  return a.toString(16).padStart(8, '0') + b.toString(16).padStart(8, '0');
}

/**
 * Stable content hash for any serialisable value (cells, text, numbers). Objects/lists are
 * serialised with sorted keys so `{a:1,b:2}` and `{b:2,a:1}` hash identically.
 * @param {unknown} value
 * @returns {string}
 */
export function contentHash(value) {
  const text = typeof value === 'string' ? value : canonicalJson(value);
  return `${djb2(text)}${fnv1a(text)}`.slice(0, 32);
}

/** Deterministic JSON serialisation (object keys sorted, undefined dropped). */
export function canonicalJson(value) {
  if (value === null || value === undefined) return 'null';
  if (typeof value === 'number') return Number.isFinite(value) ? JSON.stringify(value) : 'null';
  if (typeof value === 'boolean' || typeof value === 'string') return JSON.stringify(value);
  if (value instanceof Date) return JSON.stringify(value.toISOString());
  if (Array.isArray(value)) return `[${value.map((v) => canonicalJson(v)).join(',')}]`;
  if (typeof value === 'object') {
    const keys = Object.keys(value).filter((k) => value[k] !== undefined).sort();
    return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalJson(value[k])}`).join(',')}}`;
  }
  return JSON.stringify(String(value));
}

/**
 * Canonical cell value: numbers and numeric strings compare equal (`10` == `"10"`), booleans
 * become text (`TRUE`/`FALSE`), everything else is trimmed text. Empty cells are `null`.
 * @param {unknown} raw
 * @returns {string | number | boolean | null}
 */
export function normalizeCell(raw) {
  if (raw === null || raw === undefined) return null;
  if (raw instanceof Date) return Number.isNaN(raw.getTime()) ? null : raw.toISOString();
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : null;
  if (typeof raw === 'boolean') return raw;
  if (typeof raw === 'object') {
    if (typeof raw.text === 'string') return normalizeCell(raw.text);
    if (raw.v !== undefined) return normalizeCell(raw.v);
    if (raw.value !== undefined) return normalizeCell(raw.value);
    return canonicalJson(raw);
  }
  const text = String(raw).trim();
  if (!text) return null;
  if (/^-?(0|[1-9]\d*)(\.\d+)?$/.test(text) && text.length <= 15) return Number(text);
  return text;
}

/** One row of the diff: the column index plus the before/after values. */
/**
 * Structural diff of two cell grids. Returns `null` when nothing changed, otherwise the list of
 * changed/added/removed cells plus counts. Trailing empty rows/columns are ignored so padding a
 * sheet with blank cells is not an edit.
 * @param {unknown[][] | null | undefined} prevRows
 * @param {unknown[][] | null | undefined} nextRows
 * @returns {{ changes: { r: number, c: number, before: unknown, after: unknown }[], added: number, removed: number, changed: number } | null}
 */
export function diffCells(prevRows, nextRows) {
  const a = clipGrid(prevRows);
  const b = clipGrid(nextRows);
  const changes = [];
  let added = 0;
  let removed = 0;
  let changed = 0;
  const rows = Math.max(a.length, b.length);
  for (let r = 0; r < rows; r += 1) {
    const ra = a[r] ?? [];
    const rb = b[r] ?? [];
    const cols = Math.max(ra.length, rb.length);
    for (let c = 0; c < cols; c += 1) {
      const before = c < ra.length ? ra[c] : null;
      const after = c < rb.length ? rb[c] : null;
      if (before === after) continue;
      changes.push({ r, c, before, after });
      if (before === null) added += 1;
      else if (after === null) removed += 1;
      else changed += 1;
      if (changes.length >= 200) return { changes, added, removed, changed };
    }
  }
  if (!changes.length) return null;
  return { changes, added, removed, changed };
}

/**
 * True when the content fingerprint differs from the previously stored revision. A missing
 * previous hash means "never seen" → the first observation counts as a change.
 * @param {string | null | undefined} prevHash
 * @param {string | null | undefined} nextHash
 * @returns {boolean}
 */
export function hasContentChanged(prevHash, nextHash) {
  if (!nextHash) return false;
  if (!prevHash) return true;
  return prevHash !== nextHash;
}

/**
 * Clips a raw grid to the diff budget, normalises every cell and trims trailing empty rows and
 * columns.
 * @param {unknown[][] | null | undefined} rows
 * @returns {(string | number | boolean | null)[][]}
 */
export function clipGrid(rows) {
  const source = Array.isArray(rows) ? rows.slice(0, DIFF_MAX_ROWS) : [];
  const grid = source.map((row) => (Array.isArray(row) ? row.slice(0, DIFF_MAX_COLS).map(normalizeCell) : []));
  // Trim trailing empty columns, then trailing empty rows.
  let lastCol = -1;
  for (const row of grid) {
    for (let c = row.length - 1; c > lastCol; c -= 1) {
      if (row[c] !== null) { lastCol = c; break; }
    }
  }
  const trimmed = grid.map((row) => row.slice(0, lastCol + 1).map((v) => (v === undefined ? null : v)));
  let lastRow = trimmed.length - 1;
  while (lastRow >= 0 && trimmed[lastRow].every((v) => v === null)) lastRow -= 1;
  return trimmed.slice(0, lastRow + 1);
}

/**
 * Canonical grid used for the fingerprint: clipped, cells normalised, every row padded to the
 * same width so the hash only depends on the content, not on row lengths.
 * @param {unknown[][] | null | undefined} rows
 * @returns {(string | number | boolean | null)[][]}
 */
export function canonicalGrid(rows) {
  const grid = clipGrid(rows);
  const width = grid.reduce((max, row) => Math.max(max, row.length), 0);
  return grid.map((row) => {
    const out = row.slice();
    while (out.length < width) out.push(null);
    return out;
  });
}

/**
 * Hash of a sheet's cells (worksheet grid or CSV/TSV text split into rows).
 * @param {unknown} content — unknown[][] | string | object
 * @returns {string}
 */
export function hashCells(content) {
  if (typeof content === 'string') return contentHash(content.replace(/\r\n?/g, '\n').trim());
  if (Array.isArray(content)) return contentHash(canonicalGrid(content));
  return contentHash(content ?? null);
}

// ---------------------------------------------------------------- content sources

/**
 * Reads a file's fingerprint from its bytes. Plain text formats (CSV/TSV/JSON/text) are hashed as
 * normalised text; binary formats (xlsx/xls/ods/…) are hashed from their bytes so the browser can
 * compare without a spreadsheet library. Returns `{ hash, kind, cells? }` or `null` when empty.
 * @param {string} name — file name (extension decides the reader)
 * @param {Uint8Array | ArrayBuffer} bytes
 * @returns {{ hash: string, kind: 'text' | 'binary' | 'sheet', cells?: (string | number | boolean | null)[][] } | null}
 */
export function hashFileBytes(name, bytes) {
  const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  if (!view.length) return null;
  const ext = String(name).split('.').pop()?.toLowerCase() ?? '';
  const textExt = ext === 'csv' || ext === 'tsv' || ext === 'txt' || ext === 'md' || ext === 'json';
  if (textExt) {
    return { hash: hashCells(decodeUtf8(view.slice(0, MAX_TEXT_CHARS * 2))), kind: 'text' };
  }
  return { hash: contentHash(bytesToHex(view)), kind: 'binary' };
}

/** Prefix + hash of a byte range: lets a growing/shrinking file produce a distinct hash while capping cost. */
export function contentHashOfBytes(bytes) {
  const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  return `<bin:${view.length}:${contentHash(bytesToHex(view))}>`;
}

/** Hex of a byte array (FNV/DJB2 operate on UTF-16 code units, so each byte is one char). */
export function bytesToHex(bytes) {
  let out = '';
  for (let i = 0; i < bytes.length; i += 1) out += String.fromCharCode(bytes[i]);
  return out;
}

function decodeUtf8(bytes) {
  if (typeof TextDecoder !== 'undefined') return new TextDecoder('utf-8').decode(bytes);
  let out = '';
  for (let i = 0; i < bytes.length; i += 1) out += String.fromCharCode(bytes[i]);
  return out;
}

/**
 * Structural diff of two text-based files (CSV/TSV/JSON/text) by normalised text fingerprint.
 * Returns `{ changed, before, after, summary }`.
 * @param {string | null | undefined} prevText
 * @param {string | null | undefined} nextText
 */
export function diffTextFiles(prevText, nextText) {
  const a = normalizeText(prevText);
  const b = normalizeText(nextText);
  const before = prevText == null ? null : hashCells(a);
  const after = nextText == null ? null : hashCells(b);
  const prevLines = a ? a.split('\n') : [];
  const nextLines = b ? b.split('\n') : [];
  let added = 0;
  let removed = 0;
  let changed = 0;
  const max = Math.max(prevLines.length, nextLines.length);
  for (let i = 0; i < max; i += 1) {
    const x = prevLines[i];
    const y = nextLines[i];
    if (x === y) continue;
    if (x === undefined) added += 1;
    else if (y === undefined) removed += 1;
    else changed += 1;
  }
  return { changed: hasContentChanged(before, after), before, after, summary: { added, removed, changed } };
}

function normalizeText(text) {
  return String(text ?? '').replace(/\r\n?/g, '\n').trim();
}

/**
 * Extracts the plain-text fingerprint of a CSV/TSV body, or `null` for non-text content.
 * @param {string} ext
 * @param {string} text
 */
export function isTextFormat(ext) {
  const e = String(ext ?? '').toLowerCase();
  return e === 'csv' || e === 'tsv' || e === 'txt' || e === 'md' || e === 'json';
}

/**
 * Checks a recorded open against the current file revision.
 * @param {{ prevHash?: string | null, prevUpdatedAt?: string | null }} prev
 * @param {{ hash?: string | null, updatedAt?: string | null }} next
 */
export function isRevisionChanged(prev, next) {
  if (!next || !next.hash) return false;
  if (prev?.prevHash === next.hash) return false;
  if (prev?.prevHash) return true;
  // No stored fingerprint yet: compare the provider revision timestamp instead.
  if (prev?.prevUpdatedAt && next.updatedAt) return prev.prevUpdatedAt !== next.updatedAt;
  return true;
}

/** Day key `YYYY-MM-DD` in local time (heatmap buckets are local calendar days). */
export function localDayKey(date) {
  const d = date instanceof Date ? date : new Date(date);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}
