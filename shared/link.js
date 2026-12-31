// The single source of truth for link/Drive/OneDrive validation, workspace-link helpers and
// small HTTP/date helpers. Both the API (server/validate.js, server/app.js) and the React app
// (src/lib/validation.ts, components) import it, so client and server always agree.
//
// Plain ESM JavaScript (no TypeScript syntax) on purpose: the exact same file is bundled by Vite
// for the browser, imported by Node in local dev/scripts/tests, and loaded by Vercel's serverless
// Node runtime without needing a transpile or type-stripping step. Types live in shared/link.d.ts.

/** @typedef {'local' | 'link'} SourceType */

/** Hosts that count as "link Google Drive / Google Sheets" (mirrors computeFileExt). */
const GOOGLE_DRIVE_HOSTS = new Set(['docs.google.com', 'drive.google.com', 'sheets.google.com']);

/** @param {unknown} value */
export function isValidHttpUrl(value) {
  if (typeof value !== 'string' || /\s/.test(value)) return false;
  try {
    const u = new URL(value);
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}

/** @param {string | null} value */
function urlSafe(value) {
  if (!value) return null;
  const v = value.trim();
  return /^[A-Za-z0-9_-]{10,}$/.test(v) ? v : null;
}

/**
 * Extracts the Google Drive / Google Sheets file id from a sharing URL:
 *   https://docs.google.com/spreadsheets/d/<ID>/edit#gid=0
 *   https://docs.google.com/document/d/<ID>/edit
 *   https://docs.google.com/presentation/d/<ID>/edit
 *   https://drive.google.com/file/d/<ID>/view?usp=sharing
 *   https://drive.google.com/open?id=<ID>  ·  .../uc?id=<ID>  ·  .../drive/folders/<ID>
 * Returns null for anything else (local paths, OneDrive, other sites) or invalid input.
 * @param {unknown} url
 * @returns {string | null}
 */
export function extractDriveFileId(url) {
  if (typeof url !== 'string') return null;
  let u;
  try {
    u = new URL(url.trim());
  } catch {
    return null;
  }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
  const host = u.hostname.toLowerCase().replace(/^www\./, '');
  if (!GOOGLE_DRIVE_HOSTS.has(host)) return null;

  const fromQuery = urlSafe(u.searchParams.get('id'));
  if (fromQuery) return fromQuery;
  const match = /\/(?:d|folders)\/([A-Za-z0-9_-]{10,})/.exec(u.pathname);
  return match ? match[1] : null;
}

/**
 * True when a link URL points at Google Drive / Google Sheets (not just any http(s) URL).
 * @param {unknown} url
 */
export function isGoogleDriveLink(url) {
  if (!isValidHttpUrl(url)) return false;
  const host = new URL(String(url).trim()).hostname.toLowerCase().replace(/^www\./, '');
  return GOOGLE_DRIVE_HOSTS.has(host);
}

/**
 * True when a link URL points at OneDrive / SharePoint (personal, business, or share links).
 * @param {unknown} url
 */
export function isOneDriveLink(url) {
  if (!isValidHttpUrl(url)) return false;
  const host = new URL(String(url).trim()).hostname.toLowerCase();
  if (host === '1drv.ms' || host.endsWith('.1drv.ms')) return true;
  if (host === 'onedrive.live.com' || host.endsWith('.onedrive.live.com')) return true;
  if (host === 'onedrive.com' || host.endsWith('.onedrive.com')) return true;
  if (host.endsWith('.sharepoint.com') && host !== 'sharepoint.com') return true;
  return false;
}

/**
 * Validates the location for a given source type. Returns an Indonesian error message or null.
 * Links must be http(s); Google Drive/Sheets and OneDrive/SharePoint URLs must look like a real
 * file/share link; local paths must be absolute Windows paths (or UNC shares).
 */
const CONTROL_CHARS = /[\u0000-\u001F]/;
const LOCAL_PATH = /^(?:[A-Za-z]:[\\/]|\\\\[^\\]+\\[^\\]+)/;

export const DRIVE_URL_HINT = 'Link Google Drive tidak dikenali. Gunakan URL docs.google.com/spreadsheets/d/… atau drive.google.com/file/d/….';
export const ONEDRIVE_URL_HINT = 'Link OneDrive tidak dikenali. Gunakan tautan berbagi file dari 1drv.ms, onedrive.live.com, atau SharePoint.';

/**
 * @param {SourceType} sourceType
 * @param {string} location
 * @returns {string | null}
 */
export function locationError(sourceType, location) {
  if (sourceType === 'local') {
    if (CONTROL_CHARS.test(location)) return 'Path mengandung karakter yang tidak didukung.';
    if (!LOCAL_PATH.test(location)) {
      return 'Path lokal harus absolut, contoh C:\\Folder\\file.xlsx atau \\\\server\\share\\file.xlsx.';
    }
    return null;
  }
  if (!isValidHttpUrl(location)) return 'URL harus diawali http:// atau https:// dan valid.';
  const u = new URL(location.trim());
  const host = u.hostname.toLowerCase().replace(/^www\./, '');
  const pathname = u.pathname.replace(/\/+$/, '');

  // Google Drive / Google Sheets / Docs: must carry a recognizable file id.
  if (host === 'docs.google.com') {
    const kind = /^\/(spreadsheets|document|presentation|forms|drive)\b/i.exec(pathname);
    if (!kind) return DRIVE_URL_HINT;
    if (extractDriveFileId(location)) return null;
    // Forms links use /forms/d/e/<id>/viewform (not a Drive file id) — accept any /forms/d/… URL.
    if (kind[1].toLowerCase() === 'forms' && /^\/forms\/d\//i.test(pathname)) return null;
    // "Add shortcut to Drive" links: /drive/folders/<id> and /drive/u/<n>/folders/<id>.
    if (/^\/drive\/(?:u\/\d+\/)?folders\/[A-Za-z0-9_-]{10,}/i.test(pathname)) return null;
    return DRIVE_URL_HINT;
  }
  if (host === 'sheets.google.com' || host === 'drive.google.com') {
    // /file/d/<ID>, /open?id=<ID>, /uc?id=<ID>, /spreadsheets/d/<ID>, /folders/<ID> all carry an id.
    if (extractDriveFileId(location)) return null;
    return DRIVE_URL_HINT;
  }

  // OneDrive / SharePoint: 1drv.ms short links need a path; personal/business hosts need a path.
  if (host === '1drv.ms' || host.endsWith('.1drv.ms')) {
    if (pathname.length < 2) return ONEDRIVE_URL_HINT;
    return null;
  }
  if (
    host === 'onedrive.live.com' || host.endsWith('.onedrive.live.com')
    || host === 'onedrive.com' || host.endsWith('.onedrive.com')
    || (host.endsWith('.sharepoint.com') && host !== 'sharepoint.com')
  ) {
    // Real share links always include a path or at least a query parameter (id / redeem / resid / …).
    if (pathname.length < 2 && !u.search) return ONEDRIVE_URL_HINT;
    return null;
  }
  return null;
}

/**
 * Recognizes the cloud service behind a spreadsheet link so the UI can show the right brand icon
 * and filter cloud links. Pure URL inspection — no network calls.
 * @param {unknown} url
 * @returns {import('./link.d.ts').LinkKind}
 */
export function detectLinkKind(url) {
  if (!isValidHttpUrl(url)) return 'link';
  const u = new URL(String(url).trim());
  const host = u.hostname.toLowerCase().replace(/^www\./, '');
  const path = u.pathname.toLowerCase();
  if (host === 'docs.google.com') {
    if (path.startsWith('/spreadsheets')) return 'gs';
    if (path.startsWith('/document')) return 'gdoc';
    if (path.startsWith('/presentation')) return 'gslides';
    if (path.startsWith('/forms')) return 'gforms';
    if (path.startsWith('/drive')) return 'gdrive';
    return 'link';
  }
  if (host === 'sheets.google.com') return 'gs';
  if (host === 'drive.google.com') return 'gdrive';
  if (host === 'forms.gle') return 'gforms';
  if (host === 'cognitoforms.com' || host.endsWith('.cognitoforms.com')) return 'cognitoforms';
  if (host === 'forms.office.com' || host === 'forms.microsoft.com' || host === 'forms.cloud.microsoft') return 'msforms';
  if (host === 'jotform.com' || host.endsWith('.jotform.com')) return 'jotform';
  if (host === 'typeform.com' || host.endsWith('.typeform.com')) return 'typeform';
  if (host === 'airtable.com' || host.endsWith('.airtable.com')) return 'airtable';
  if (
    host === 'notion.so' || host.endsWith('.notion.so')
    || host === 'notion.site' || host.endsWith('.notion.site')
  ) return 'notion';
  if (host === 'miro.com' || host.endsWith('.miro.com')) return 'miro';
  if (host === 'canva.com' || host.endsWith('.canva.com') || host === 'canva.link') return 'canva';
  if (
    host === '1drv.ms' || host.endsWith('.1drv.ms')
    || host === 'onedrive.live.com' || host.endsWith('.onedrive.live.com')
    || host === 'onedrive.com' || host.endsWith('.onedrive.com')
  ) return 'onedrive';
  if (host.endsWith('.sharepoint.com') && host !== 'sharepoint.com') return 'sharepoint';
  if (host === 'dropbox.com' || host.endsWith('.dropbox.com')) return 'dropbox';
  return 'link';
}

/** Kinds that count as cloud storage links (tab Cloud): Drive files/folders, OneDrive, SharePoint, Dropbox. */
const CLOUD_LINK_KINDS = new Set(['gdrive', 'onedrive', 'sharepoint', 'dropbox']);

/** @type {Record<import('./link.d.ts').LinkKind, string>} */
export const LINK_KIND_LABELS = {
  gs: 'Google Sheets',
  gdrive: 'Google Drive',
  gdoc: 'Google Docs',
  gslides: 'Google Slides',
  gforms: 'Google Forms',
  cognitoforms: 'Cognito Forms',
  msforms: 'Microsoft Forms',
  jotform: 'Jotform',
  typeform: 'Typeform',
  airtable: 'Airtable',
  notion: 'Notion',
  miro: 'Miro',
  canva: 'Canva',
  onedrive: 'OneDrive',
  sharepoint: 'SharePoint',
  dropbox: 'Dropbox',
  link: 'Link',
};

/**
 * Human label for a detected link kind.
 * @param {import('./link.d.ts').LinkKind} kind
 * @returns {string}
 */
export function linkKindLabel(kind) {
  return LINK_KIND_LABELS[kind] ?? LINK_KIND_LABELS.link;
}

/**
 * True when the URL points to a cloud storage file/folder (Google Drive, OneDrive, SharePoint,
 * Dropbox) — the tab "Cloud". Google Sheets/Docs/Slides/Forms, other form builders and generic
 * links are not cloud storage links (they still appear in Semua and Link).
 * @param {unknown} url
 */
export function isCloudLink(url) {
  return CLOUD_LINK_KINDS.has(detectLinkKind(url));
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Strict UUID format check (any version/variant, canonical 8-4-4-4-12 hyphenated form).
 * @param {unknown} value
 * @returns {value is string}
 */
export function isValidUuid(value) {
  return typeof value === 'string' && UUID_RE.test(value);
}

/**
 * Canonical lowercase form of a valid UUID, or null.
 * @param {unknown} value
 * @returns {string | null}
 */
export function normalizeUuid(value) {
  return isValidUuid(value) ? value.toLowerCase() : null;
}

// ---------------------------------------------------------------- workspace share link

/**
 * Base URL used to build the public "Salin Link Workspace" link. Vite inlines VITE_* at build
 * time; in Node (tests / local server) the same names can be passed via `env`.
 * @param {Record<string, string | undefined>} [env]
 * @returns {string}
 */
export function resolvePublicAppUrl(env = {}) {
  // Read `import.meta.env` through one binding so Vite can statically inline VITE_* at build time
  // (and tests can stub it at runtime); in Node the object is simply undefined.
  const viteEnv = import.meta.env;
  const raw = env.VITE_APP_URL || viteEnv?.VITE_APP_URL || env.VITE_PUBLIC_URL || viteEnv?.VITE_PUBLIC_URL || '';
  return String(raw).trim().replace(/\/+$/, '');
}

/**
 * Public deep link for a workspace: `<app>/?w=<uuid>` (falls back to the current origin).
 * @param {string} workspaceId
 * @param {string} [baseUrl]
 * @returns {string}
 */
export function buildWorkspaceLink(workspaceId, baseUrl) {
  const base = (baseUrl ?? resolvePublicAppUrl()).replace(/\/+$/, '')
    || (typeof window !== 'undefined' ? window.location.origin : '');
  return `${base}/?w=${encodeURIComponent(workspaceId)}`;
}

/**
 * `?w=<uuid>` from a search string (or full URL); null when absent or not a valid UUID.
 * @param {string} search
 * @returns {string | null}
 */
export function parseWorkspaceFromSearch(search) {
  let query = search || '';
  if (/^https?:\/\//i.test(query)) {
    try {
      query = new URL(query).search;
    } catch {
      return null;
    }
  }
  const params = new URLSearchParams(query.startsWith('?') ? query.slice(1) : query);
  return normalizeUuid(params.get('w'));
}

// ---------------------------------------------------------------- HTTP helpers (Express + Vercel)

/**
 * Minimal response adapter for serverless runtimes where Express' `req`/`res` aren't provided
 * (Vercel Node functions receive `(req, res)` with the same `status().json()`/`send()` surface,
 * so this also runs unchanged inside Vercel).
 * @param {any} res
 * @param {number} status
 * @param {string} code
 * @param {string} message
 * @param {unknown} [details]
 */
export function apiError(res, status, code, message, details) {
  return res.status(status).json({ error: { code, message, ...(details !== undefined ? { details } : {}) } });
}

/**
 * Date as YYYY-MM-DD in the local timezone (used for backup filenames).
 * @param {Date} [date]
 * @returns {string}
 */
export function localDateStamp(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}
