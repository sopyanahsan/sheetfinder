// Typed fetch client for the SheetFinder API (Supabase-backed, workspace-scoped).
//
// * Base URL: `VITE_API_URL` (e.g. https://api.example.com or /api) with `/api` as fallback.
// * Every workspace-scoped call sends `X-Workspace-Id` from localStorage (src/lib/workspace.ts).
// * JSON uses camelCase (SpreadsheetItem, Job, Meta). The modal's form state still maps
//   snake_case DraftInput → camelCase SpreadsheetInput here, in one place.
import type {
  ApiErrorBody, DraftInput, Job, JobRenameResult, Meta, SpreadsheetInput, SpreadsheetItem, WorkspaceInfo,
} from './types';
import { getWorkspaceId } from './workspace';

export class ApiError extends Error {
  code: string;
  status: number;
  details: Record<string, unknown>;
  item?: SpreadsheetItem;

  constructor(code: string, message: string, status: number, details: Record<string, unknown> = {}, item?: SpreadsheetItem) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.status = status;
    this.details = details;
    this.item = item;
  }
}

/** API root without a trailing slash: `VITE_API_URL` or `/api`. */
export function apiBase(): string {
  const raw = String(import.meta.env?.VITE_API_URL ?? '').trim();
  if (!raw) return '/api';
  return raw.replace(/\/+$/, '');
}

/** Builds a full URL for an API path like `/spreadsheets`. */
export function apiUrl(path: string): string {
  const p = path.startsWith('/') ? path : `/${path}`;
  return `${apiBase()}${p}`;
}

/** Converts the modal's DraftInput into the camelCase API body. */
export function toSpreadsheetInput(input: DraftInput): SpreadsheetInput {
  return {
    name: input.name,
    job: input.job,
    sourceType: input.location_type,
    locationPath: input.location,
    tags: input.tags,
    todos: input.todos,
    priority: input.priority,
    ...(input.allow_duplicate ? { allowDuplicate: true } : {}),
    ...(input.allow_missing ? { allowMissing: true } : {}),
  };
}

interface RequestOptions extends RequestInit {
  /** Send X-Workspace-Id (default true for workspace routes). */
  workspace?: boolean;
  /** Explicit workspace id (used by init checks); defaults to the stored one. */
  workspaceId?: string | null;
}

async function request<T>(path: string, init: RequestOptions = {}): Promise<T> {
  const { workspace = true, workspaceId, headers: extraHeaders, ...rest } = init;
  const wsId = workspace ? (workspaceId ?? getWorkspaceId()) : null;
  const headers: Record<string, string> = {
    ...(rest.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    ...(wsId ? { 'X-Workspace-Id': wsId } : {}),
    ...((extraHeaders as Record<string, string> | undefined) ?? {}),
  };

  let res: Response;
  try {
    res = await fetch(apiUrl(path), { ...rest, headers });
  } catch {
    throw new ApiError('NETWORK_ERROR', 'Tidak dapat terhubung ke server.', 0);
  }

  if (res.status === 204) return undefined as T;

  let body: unknown = null;
  const text = await res.text();
  if (text) {
    try {
      body = JSON.parse(text);
    } catch {
      body = null;
    }
  }

  if (!res.ok) {
    const errBody = (body ?? {}) as Partial<ApiErrorBody>;
    const err = errBody.error;
    throw new ApiError(
      err?.code ?? `HTTP_${res.status}`,
      err?.message ?? `Permintaan gagal (HTTP ${res.status}).`,
      res.status,
      err?.details ?? {},
      errBody.item,
    );
  }
  return body as T;
}

export interface ListResponse {
  items: SpreadsheetItem[];
  meta: Meta;
}

/** POST /api/workspace/init — creates a new workspace (no account, no header needed). */
export function initWorkspace(): Promise<WorkspaceInfo> {
  return request<WorkspaceInfo>('/workspace/init', { method: 'POST', workspace: false });
}

/** GET /api/spreadsheets */
export function fetchSpreadsheets(): Promise<ListResponse> {
  return request<ListResponse>('/spreadsheets');
}

/** POST /api/spreadsheets */
export function createSpreadsheet(input: DraftInput): Promise<SpreadsheetItem> {
  return request<SpreadsheetItem>('/spreadsheets', { method: 'POST', body: JSON.stringify(toSpreadsheetInput(input)) });
}

/** PATCH /api/spreadsheets/:id */
export function updateSpreadsheet(id: number, input: DraftInput): Promise<SpreadsheetItem> {
  return request<SpreadsheetItem>(`/spreadsheets/${id}`, { method: 'PATCH', body: JSON.stringify(toSpreadsheetInput(input)) });
}

/** DELETE /api/spreadsheets/:id */
export function deleteSpreadsheet(id: number): Promise<void> {
  return request<void>(`/spreadsheets/${id}`, { method: 'DELETE' });
}

export interface OpenResponse {
  ok: true;
  url?: string;
  path?: string;
  serverOpen?: boolean;
  item: SpreadsheetItem;
  /** True when this open was recorded as a valid content update (heatmap +1). */
  contentChanged?: boolean;
  activity?: { valid: boolean; hash: string | null; kind?: string | null };
}

/** Optional content fingerprint sent with an open (computed right before opening the file). */
export interface OpenContent {
  contentHash: string;
  contentKind: string;
}

/** POST /api/spreadsheets/:id/open */
export function openSpreadsheet(id: number, content?: OpenContent): Promise<OpenResponse> {
  return request<OpenResponse>(`/spreadsheets/${id}/open`, {
    method: 'POST',
    body: JSON.stringify(content ? { contentHash: content.contentHash, contentKind: content.contentKind } : {}),
  });
}

export interface ActivityResponse {
  from: string;
  to: string;
  today: string;
  days: Array<{ date: string; count: number }>;
}

/** GET /api/activity — per-day valid content updates (heatmap buckets). */
export function fetchActivity(from?: string, to?: string): Promise<ActivityResponse> {
  const query = from || to ? `?${new URLSearchParams({ ...(from ? { from } : {}), ...(to ? { to } : {}) }).toString()}` : '';
  return request<ActivityResponse>(`/activity${query}`);
}

/** POST /api/spreadsheets/:id/reveal (local server only) */
export function revealSpreadsheet(id: number): Promise<{ ok: true }> {
  return request<{ ok: true }>(`/spreadsheets/${id}/reveal`, { method: 'POST', body: '{}' });
}

export interface VerifyResponse {
  healthy: number;
  missing: number;
  unchecked: number;
  lastVerifiedAt: string | null;
  items: SpreadsheetItem[];
}

/** POST /api/verify */
export function verifyLocations(): Promise<VerifyResponse> {
  return request<VerifyResponse>('/verify', { method: 'POST', body: '{}' });
}

export interface ImportResponse {
  added: number;
  skipped: number;
  invalid: number;
  items: SpreadsheetItem[];
}

/** POST /api/import (merge only) */
export function importBackup(items: unknown[]): Promise<ImportResponse> {
  return request<ImportResponse>('/import', { method: 'POST', body: JSON.stringify({ mode: 'merge', items }) });
}

// ---------------------------------------------------------------- managed jobs / projects
export function fetchJobs(): Promise<{ jobs: Job[] }> {
  return request<{ jobs: Job[] }>('/jobs');
}

export function createJob(name: string): Promise<Job> {
  return request<Job>('/jobs', { method: 'POST', body: JSON.stringify({ name }) });
}

export function renameJob(id: number, name: string): Promise<JobRenameResult> {
  return request<JobRenameResult>(`/jobs/${id}`, { method: 'PUT', body: JSON.stringify({ name }) });
}

export function deleteJob(id: number, moveTo?: string): Promise<{ ok: true; moved: number }> {
  const query = moveTo ? `?moveTo=${encodeURIComponent(moveTo)}` : '';
  return request<{ ok: true; moved: number }>(`/jobs/${id}${query}`, { method: 'DELETE' });
}
