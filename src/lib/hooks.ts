// Small DOM hooks shared by modals, the drawer and the app shell:
// focus trap, focus restore, escape handling, and the workspace bootstrap hook.
import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { initWorkspace } from './api';
import {
  clearWorkspaceFromUrl, getWorkspaceId, isValidWorkspaceId, readStoredWorkspace, readWorkspaceFromUrl, resetWorkspace, setWorkspaceId,
} from './workspace';

export type WorkspaceStatus = 'loading' | 'ready' | 'error';

export interface WorkspaceState {
  status: WorkspaceStatus;
  workspaceId: string | null;
  error: string | null;
  /** True when the workspace id came from a `?w=<uuid>` link on this page load. */
  adoptedFromLink: boolean;
  /** Creates a brand-new workspace and makes it the active one. */
  reset: () => Promise<void>;
  /** Retries after an init/network failure. */
  retry: () => Promise<void>;
}

/** One in-flight init per page so StrictMode double-effects never create two workspaces. */
let inflightInit: Promise<{ workspaceId: string; createdAt?: string }> | null = null;
function startInit() {
  if (!inflightInit) {
    inflightInit = initWorkspace().finally(() => { inflightInit = null; });
  }
  return inflightInit;
}

/**
 * Workspace bootstrap for the "no account" flow.
 *
 * 1. `?w=<uuid>` in the URL wins: the stored workspace switches to it (and the param is removed
 *    from the address bar so a later refresh does not undo a Reset).
 * 2. Otherwise the stored UUID in localStorage is reused, provided it is a valid UUID.
 * 3. Otherwise (first visit / after Reset) POST /api/workspace/init creates a new workspace.
 */
export function useWorkspace(): WorkspaceState {
  const [status, setStatus] = useState<WorkspaceStatus>('loading');
  const [workspaceId, setWorkspaceIdState] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [adoptedFromLink, setAdoptedFromLink] = useState(false);
  const aliveRef = useRef(true);

  const bootstrap = useCallback(async (fromLink: string | null) => {
    setStatus('loading');
    setError(null);
    try {
      if (fromLink) {
        const stored = readStoredWorkspace();
        if (stored?.id !== fromLink) setWorkspaceId(fromLink);
        clearWorkspaceFromUrl();
        if (!aliveRef.current) return;
        setWorkspaceIdState(fromLink);
        setAdoptedFromLink(true);
        setStatus('ready');
        return;
      }
      const existing = getWorkspaceId();
      if (existing) {
        if (!aliveRef.current) return;
        setWorkspaceIdState(existing);
        setAdoptedFromLink(false);
        setStatus('ready');
        return;
      }
      const info = await startInit();
      const id = isValidWorkspaceId(info?.workspaceId) ? setWorkspaceId(info.workspaceId, info.createdAt) : null;
      if (!id) throw new Error('Respons inisialisasi workspace tidak valid.');
      if (!aliveRef.current) return;
      setWorkspaceIdState(id);
      setAdoptedFromLink(false);
      setStatus('ready');
    } catch (err) {
      if (!aliveRef.current) return;
      const message = err instanceof Error && err.message ? err.message : 'Gagal menyiapkan workspace.';
      setError(message);
      setStatus('error');
    }
  }, []);

  useEffect(() => {
    aliveRef.current = true;
    // Only the first mount consumes `?w=`; later re-renders must not re-adopt an old link.
    const fromLink = readWorkspaceFromUrl();
    void bootstrap(fromLink);
    return () => { aliveRef.current = false; };
  }, [bootstrap]);

  const reset = useCallback(async () => {
    resetWorkspace();
    setAdoptedFromLink(false);
    await bootstrap(null);
  }, [bootstrap]);

  const retry = useCallback(async () => {
    await bootstrap(readWorkspaceFromUrl());
  }, [bootstrap]);

  return { status, workspaceId, error, adoptedFromLink, reset, retry };
}

export { clearWorkspaceFromUrl };

const FOCUSABLE = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

export function focusableIn(root: HTMLElement | null): HTMLElement[] {
  if (!root) return [];
  return [...root.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
    (el) => el.getAttribute('aria-hidden') !== 'true' && !el.hasAttribute('inert') && el.getClientRects().length > 0,
  );
}

/**
 * Keeps Tab/Shift+Tab inside `ref` while `active` is true, moves focus to `initialFocus`
 * (or the first focusable element) on activation, and restores focus on cleanup.
 */
export function useFocusTrap(
  ref: RefObject<HTMLElement | null>,
  active: boolean,
  initialFocus?: RefObject<HTMLElement | null>,
): void {
  const initialRef = useRef(initialFocus);
  initialRef.current = initialFocus;

  useEffect(() => {
    if (!active) return;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const root = ref.current;
    const raf = requestAnimationFrame(() => {
      const target = initialRef.current?.current ?? focusableIn(root)[0] ?? root;
      target?.focus({ preventScroll: true });
    });

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Tab') return;
      const container = ref.current;
      if (!container) return;
      const list = focusableIn(container);
      if (!list.length) {
        e.preventDefault();
        container.focus({ preventScroll: true });
        return;
      }
      const first = list[0];
      const last = list[list.length - 1];
      const activeEl = document.activeElement as HTMLElement | null;
      if (e.shiftKey) {
        if (activeEl === first || !container.contains(activeEl)) {
          e.preventDefault();
          last.focus();
        }
      } else if (activeEl === last || !container.contains(activeEl)) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKeyDown, true);
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener('keydown', onKeyDown, true);
      if (previous && document.contains(previous)) previous.focus({ preventScroll: true });
    };
  }, [active, ref]);
}

interface EscapeLayer {
  handler: () => void;
}

// Layers are stacked so the most recently opened one (e.g. a suggestion list inside a modal)
// consumes Escape first; the layer underneath only responds on the next press.
const escapeStack: EscapeLayer[] = [];

function onEscapeKey(e: KeyboardEvent): void {
  if (e.key !== 'Escape' || e.defaultPrevented) return;
  const top = escapeStack[escapeStack.length - 1];
  if (!top) return;
  e.preventDefault();
  e.stopPropagation();
  top.handler();
}

/**
 * Calls `onEscape` when Escape is pressed while `active` (capture phase, so it wins over app
 * shortcuts). When several layers are active, only the topmost one runs.
 */
export function useEscape(active: boolean, onEscape: () => void): void {
  const handler = useRef(onEscape);
  handler.current = onEscape;
  useEffect(() => {
    if (!active) return;
    const layer: EscapeLayer = { handler: () => handler.current() };
    escapeStack.push(layer);
    if (escapeStack.length === 1) document.addEventListener('keydown', onEscapeKey, true);
    return () => {
      const idx = escapeStack.indexOf(layer);
      if (idx >= 0) escapeStack.splice(idx, 1);
      if (escapeStack.length === 0) document.removeEventListener('keydown', onEscapeKey, true);
    };
  }, [active]);
}
