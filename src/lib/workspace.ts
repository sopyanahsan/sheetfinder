// Workspace identity for the "no account" flow.
//
// A workspace is just a UUID kept in localStorage (`sheetfinder.workspace.v1`) and sent as the
// `X-Workspace-Id` header on every API call. On the very first visit there is no id yet, so
// useWorkspace() calls POST /api/workspace/init to create one. A shared link (`/?w=<uuid>`)
// switches this browser to that workspace; "Reset Workspace" clears the stored id and starts
// over with a brand-new workspace.
import { isValidUuid, normalizeUuid, parseWorkspaceFromSearch, buildWorkspaceLink } from './link';

export { buildWorkspaceLink };
export const WORKSPACE_STORAGE_KEY = 'sheetfinder.workspace.v1';

export interface StoredWorkspace {
  id: string;
  createdAt: string;
}

function storage(): Storage | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

/** Valid workspace UUID currently stored on this device, or null. */
export function getWorkspaceId(): string | null {
  return readStoredWorkspace()?.id ?? null;
}

/** Parsed stored workspace (id + createdAt), or null when absent/corrupt. */
export function readStoredWorkspace(): StoredWorkspace | null {
  const raw = storage()?.getItem(WORKSPACE_STORAGE_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<StoredWorkspace>;
    const id = normalizeUuid(parsed?.id);
    if (!id) return null;
    return { id, createdAt: typeof parsed.createdAt === 'string' ? parsed.createdAt : '' };
  } catch {
    return null;
  }
}

/** Persists the workspace for this browser. Pass null to forget it. */
export function setWorkspaceId(workspace: string | StoredWorkspace | null, createdAt?: string): string | null {
  const store = storage();
  if (!store) return null;
  if (workspace === null) {
    store.removeItem(WORKSPACE_STORAGE_KEY);
    return null;
  }
  const id = normalizeUuid(typeof workspace === 'string' ? workspace : workspace.id);
  if (!id) {
    store.removeItem(WORKSPACE_STORAGE_KEY);
    return null;
  }
  const createdAtIso = typeof workspace === 'string' ? (createdAt ?? '') : (workspace.createdAt ?? '');
  try {
    store.setItem(WORKSPACE_STORAGE_KEY, JSON.stringify({ id, createdAt: createdAtIso }));
  } catch {
    /* storage full / blocked: the id still lives in memory for this page */
  }
  return id;
}

/** Forgets the current workspace; the next useWorkspace() run creates a fresh one. */
export function resetWorkspace(): void {
  setWorkspaceId(null);
}

/** Valid `?w=<uuid>` in the current URL (or the given search string), or null. */
export function readWorkspaceFromUrl(search?: string): string | null {
  const raw = search ?? (typeof window !== 'undefined' ? window.location.search : '');
  return parseWorkspaceFromSearch(raw);
}

/**
 * Removes `?w=` from the address bar after it has been consumed, so refreshing the page does
 * not re-apply an old link after the user deliberately switched/reset workspaces.
 */
export function clearWorkspaceFromUrl(): void {
  if (typeof window === 'undefined' || !window.history?.replaceState) return;
  const url = new URL(window.location.href);
  if (!url.searchParams.has('w')) return;
  url.searchParams.delete('w');
  window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`);
}

export function isValidWorkspaceId(value: unknown): value is string {
  return isValidUuid(value);
}
