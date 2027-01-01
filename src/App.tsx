import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { TriangleAlert } from 'lucide-react';
import {
  ApiError,
  deleteSpreadsheet,
  fetchActivity,
  fetchJobs,
  fetchSpreadsheets,
  importBackup,
  openSpreadsheet,
  verifyLocations,
  type ListResponse,
} from './lib/api';
import { prepareContentHash } from './lib/contentHash';
import { DEFAULT_LAYOUT, STORAGE_KEYS, TOAST_DURATION, defaultTabFor, viewTitle } from './lib/constants';
import { copyText, exportBackupDownload, exportCsvDownload, normalizeBackupItem, parseBackupText } from './lib/download';
import { buildWorkspaceLink } from './lib/link';
import { useWorkspace } from './lib/hooks';
import { buildJobStyles, sanitizeFilters, selectRows, summarize } from './lib/selectors';
import type {
  ActivityDay,
  DrawerSection,
  FilterState,
  Job,
  LayoutMode,
  Meta,
  SortId,
  SpreadsheetItem,
  TabId,
  ToastKind,
  ToastMessage,
  ViewId,
} from './lib/types';
import { TopBar } from './components/TopBar';
import { PageHeader } from './components/PageHeader';
import { KpiCard } from './components/KpiCard';
import { ActivityHeatmap } from './components/ActivityHeatmap';
import { CalendarClockCard } from './components/CalendarClockCard';
import Loader from './components/kokonutui/loader';
import DotField from './components/kokonutui/dot-field';
import { FilterBar } from './components/FilterBar';
import { ListPanel } from './components/ListPanel';
import { Toast } from './components/Toast';
import { SpreadsheetModal } from './components/SpreadsheetModal';
import { TodoDetailModal } from './components/TodoDetailModal';
import { ConfirmDeleteModal } from './components/ConfirmDeleteModal';
import { ImportConfirmModal, type PendingImport } from './components/ImportConfirmModal';
import { JobsModal } from './components/JobsModal';
import { Drawer } from './components/Drawer';
import { ConfirmResetModal } from './components/ConfirmResetModal';
import { ConfirmResetHoldModal } from './components/ConfirmResetHoldModal';

const EMPTY_FILTERS: FilterState = { query: '', job: '', status: '', tag: '' };
const FALLBACK_GRID_COLS = 4;

function readLayout(): LayoutMode {
  try {
    return window.localStorage.getItem(STORAGE_KEYS.layout) === 'list' ? 'list' : DEFAULT_LAYOUT;
  } catch {
    return DEFAULT_LAYOUT;
  }
}

/** Number of cards the centered flex-wrap grid fits per row (fallback 4 when it cannot be measured). */
function gridColumnCount(): number {
  if (typeof window === 'undefined' || typeof document === 'undefined') return FALLBACK_GRID_COLS;
  const el = document.querySelector<HTMLElement>('.cards');
  if (!el) return FALLBACK_GRID_COLS;
  const width = el.clientWidth;
  const firstCard = el.querySelector<HTMLElement>('.card');
  const cardWidth = firstCard ? firstCard.getBoundingClientRect().width : 0;
  if (!width || !cardWidth) return FALLBACK_GRID_COLS;
  const rawGap = window.getComputedStyle(el).columnGap;
  const parsedGap = Number.parseFloat(rawGap);
  const gap = Number.isFinite(parsedGap) ? parsedGap : 0;
  return Math.max(1, Math.floor((width + gap) / (cardWidth + gap)));
}

async function readFileText(file: File): Promise<string> {
  if (typeof file.text === 'function') return file.text();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(reader.error ?? new Error('read failed'));
    reader.readAsText(file);
  });
}

export default function App() {
  const workspace = useWorkspace();
  const workspaceId = workspace.workspaceId;
  const workspaceReady = workspace.status === 'ready' && Boolean(workspaceId);
  const [items, setItems] = useState<SpreadsheetItem[]>([]);
  const [meta, setMeta] = useState<Meta | null>(null);
  const [jobList, setJobList] = useState<Job[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');

  const [view, setView] = useState<ViewId>('all');
  const [layout, setLayoutState] = useState<LayoutMode>(readLayout);
  const [sort, setSort] = useState<SortId>('last_opened');
  const [tab, setTab] = useState<TabId>('all');
  const [filters, setFilters] = useState<FilterState>(EMPTY_FILTERS);
  const [sortOpen, setSortOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [openingId, setOpeningId] = useState<number | null>(null);
  const [verifying, setVerifying] = useState(false);

  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [modal, setModal] = useState<{ mode: 'add' | 'edit'; item?: SpreadsheetItem; focusLocation?: boolean; key: number } | null>(null);
  const [detailId, setDetailId] = useState<number | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<SpreadsheetItem | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [jobsOpen, setJobsOpen] = useState(false);
  const [drawer, setDrawer] = useState<DrawerSection | null>(null);
  const [pendingImport, setPendingImport] = useState<PendingImport | null>(null);
  const [importBusy, setImportBusy] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const [resetHoldOpen, setResetHoldOpen] = useState(false);
  const [resetBusy, setResetBusy] = useState(false);
  const [activity, setActivity] = useState<ActivityDay[]>([]);
  const [now, setNow] = useState(() => Date.now());

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const toastIdRef = useRef(0);
  const modalKeyRef = useRef(0);
  const busyOpenRef = useRef(false);
  const exportingRef = useRef(false);
  const pendingSelectRef = useRef<number | null>(null);
  const initialSelectDoneRef = useRef(false);
  const filtersRef = useRef(filters);
  filtersRef.current = filters;

  const showToast = useCallback((kind: ToastKind, text: string) => {
    toastIdRef.current += 1;
    setToast({ id: toastIdRef.current, kind, text });
  }, []);

  // A workspace just adopted from a `?w=` share link.
  useEffect(() => {
    if (workspace.adoptedFromLink) showToast('info', 'Workspace dari link diterapkan');
  }, [workspace.adoptedFromLink, showToast]);

  // Toast auto-dismiss: 3.5 s for success/info, 6 s for errors.
  useEffect(() => {
    if (!toast) return;
    const id = toast.id;
    const timer = setTimeout(() => {
      setToast((prev) => (prev && prev.id === id ? null : prev));
    }, TOAST_DURATION[toast.kind]);
    return () => clearTimeout(timer);
  }, [toast]);

  // Relative time labels stay fresh without a re-render loop.
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);

  const reload = useCallback(async (opts: { initial?: boolean } = {}): Promise<ListResponse | null> => {
    try {
      const [res, jobsRes] = await Promise.all([fetchSpreadsheets(), fetchJobs()]);
      setItems(res.items);
      setMeta(res.meta);
      setJobList(jobsRes.jobs);
      setStatus('ready');
      const fixed = sanitizeFilters(filtersRef.current, res.items, res.meta.jobs);
      if (fixed.changed) setFilters(fixed.filters);
      pendingSelectRef.current = null;
      return res;
    } catch {
      pendingSelectRef.current = null;
      if (opts.initial) setStatus('error');
      else showToast('error', 'Gagal memuat ulang data dari server.');
      return null;
    }
  }, [showToast]);

  const reloadActivity = useCallback(async (): Promise<void> => {
    try {
      const res = await fetchActivity();
      setActivity(res.days);
    } catch {
      /* the heatmap keeps the last known buckets; the list stays usable */
    }
  }, []);

  // Load data only after a workspace id exists; a workspace switch (link / reset) reloads from
  // scratch and drops stale selection/modal state from the previous workspace.
  useEffect(() => {
    if (!workspaceReady) return;
    setStatus('loading');
    setItems([]);
    setMeta(null);
    setJobList([]);
    setSelectedId(null);
    setModal(null);
    setDetailId(null);
    setDeleteTarget(null);
    setPendingImport(null);
    setJobsOpen(false);
    setDrawer(null);
    setActivity([]);
    initialSelectDoneRef.current = false;
    pendingSelectRef.current = null;
    void reload({ initial: true });
    void reloadActivity();
  }, [workspaceReady, workspaceId, reload, reloadActivity]);

  // ---------------------------------------------------------------- derived data
  const jobStyles = useMemo(() => buildJobStyles(items), [items]);
  // Managed jobs (with counts) come from /api/jobs; filter/datalist options use their names.
  const managedJobs = useMemo(
    () => [...jobList].sort((a, b) => a.name.localeCompare(b.name, 'id', { sensitivity: 'base' })),
    [jobList],
  );
  const jobs = useMemo(() => {
    if (managedJobs.length) return managedJobs.map((j) => j.name);
    const set = new Set<string>([...(meta?.jobs ?? []), ...items.map((it) => it.job)]);
    return [...set].sort((a, b) => a.localeCompare(b, 'id', { sensitivity: 'base' }));
  }, [managedJobs, meta, items]);
  const tags = useMemo(() => {
    const set = new Set<string>([...(meta?.tags ?? []), ...items.flatMap((it) => it.tags)]);
    return [...set].sort((a, b) => a.localeCompare(b, 'id'));
  }, [meta, items]);

  const sel = useMemo(() => selectRows({ items, view, tab, filters, sort }), [items, view, tab, filters, sort]);
  const summary = useMemo(() => summarize(view, sel.rows, jobStyles), [view, sel.rows, jobStyles]);

  // Keep a valid selection whenever the visible rows change.
  useEffect(() => {
    if (status !== 'ready') return;
    setSelectedId((prev) => {
      const rows = sel.rows;
      if (pendingSelectRef.current != null) {
        if (rows.some((r) => r.id === pendingSelectRef.current)) {
          const next = pendingSelectRef.current;
          pendingSelectRef.current = null;
          return next;
        }
        return prev;
      }
      if (prev != null && rows.some((r) => r.id === prev)) return prev;
      // Only the very first load auto-selects the top entry; afterwards a hidden selection is
      // cleared (matching the design frames for view switches and empty searches).
      if (!initialSelectDoneRef.current) {
        initialSelectDoneRef.current = true;
        return rows[0]?.id ?? null;
      }
      return null;
    });
  }, [sel.rows, status]);

  // ---------------------------------------------------------------- navigation / filters
  const changeView = (next: ViewId) => {
    setView(next);
    setTab(defaultTabFor(next));
    setSelectedId(null);
    setSortOpen(false);
  };

  const changeLayout = (mode: LayoutMode) => {
    setLayoutState(mode);
    try {
      window.localStorage.setItem(STORAGE_KEYS.layout, mode);
    } catch {
      /* storage unavailable (private mode) — the toggle still works for this session */
    }
  };

  const resetAll = () => {
    setFilters(EMPTY_FILTERS);
    setTab(defaultTabFor(view));
    setSort('last_opened');
    setSortOpen(false);
  };

  const showAll = () => {
    setView('all');
    setTab('all');
    setSort('last_opened');
    setFilters(EMPTY_FILTERS);
    setSortOpen(false);
  };

  const defaultTab = defaultTabFor(view);
  const canReset = sel.activeFilters > 0 || tab !== defaultTab || (view !== 'frequent' && sort !== 'last_opened');

  const openAdd = useCallback(() => {
    setSortOpen(false);
    modalKeyRef.current += 1;
    setModal({ mode: 'add', key: modalKeyRef.current });
  }, []);

  const openEdit = useCallback((item: SpreadsheetItem, focusLocation = false) => {
    setSortOpen(false);
    modalKeyRef.current += 1;
    setModal({ mode: 'edit', item, focusLocation, key: modalKeyRef.current });
  }, []);

  const openFix = useCallback((item: SpreadsheetItem) => openEdit(item, true), [openEdit]);

  const openDetail = useCallback((item: SpreadsheetItem) => {
    setSortOpen(false);
    setSelectedId(item.id);
    setDetailId(item.id);
  }, []);

  const detailItem = detailId == null ? null : items.find((it) => it.id === detailId) ?? null;

  const handleTodoSaved = useCallback((saved: SpreadsheetItem) => {
    setDetailId(null);
    setItems((prev) => prev.map((it) => (it.id === saved.id ? saved : it)));
    showToast('success', 'Perubahan disimpan');
    void reload();
  }, [reload, showToast]);

  // ---------------------------------------------------------------- job management
  const openJobs = useCallback(() => {
    setSortOpen(false);
    setJobsOpen(true);
  }, []);

  const handleJobsChanged = useCallback(async (message: string, kind: ToastKind = 'success') => {
    showToast(kind, message);
    await reload();
  }, [reload, showToast]);

  const handleJobRenamed = useCallback((oldName: string, newName: string) => {
    if (filtersRef.current.job !== oldName) return;
    // Update the ref synchronously so the reload right after the rename keeps the filter.
    const next = { ...filtersRef.current, job: newName };
    filtersRef.current = next;
    setFilters(next);
  }, []);

  // ---------------------------------------------------------------- entry actions
  const handleOpen = useCallback(async (item: SpreadsheetItem) => {
    if (busyOpenRef.current) return;
    busyOpenRef.current = true;
    setSelectedId(item.id);
    try {
      // Fingerprint the file content BEFORE recording the open (the browser can read the bytes:
      // the public sheet export for links, or the local file when granted access). The server
      // compares it with the last stored revision: only a changed hash counts as a heatmap update.
      const readContent = async () => {
        const content = await prepareContentHash(item);
        return content ? { contentHash: content.contentHash, contentKind: content.contentKind } : undefined;
      };

      if (item.sourceType === 'link') {
        // Open the tab synchronously inside the click handler so pop-up blockers allow it; the
        // content fingerprint is only computed afterwards, before recording the open.
        let win: Window | null = null;
        try {
          win = window.open(item.locationPath, '_blank');
          if (win) {
            try { win.opener = null; } catch { /* cross-origin WindowProxy may reject */ }
          }
        } catch {
          win = null;
        }
        if (!win) {
          const copied = await copyText(item.locationPath);
          showToast(
            'info',
            copied
              ? 'Tab baru diblokir browser. Link sudah disalin — tempel di tab baru untuk membukanya.'
              : 'Tab baru diblokir browser. Izinkan pop-up untuk membuka link ini.',
          );
        }
        const res = await openSpreadsheet(item.id, await readContent());
        setItems((prev) => prev.map((it) => (it.id === res.item.id ? res.item : it)));
        await reload();
        if (res.activity?.valid) void reloadActivity();
        return;
      }

      setOpeningId(item.id);
      const res = await openSpreadsheet(item.id, await readContent());
      setItems((prev) => prev.map((it) => (it.id === res.item.id ? res.item : it)));
      showToast('success', `Membuka ${item.name}…`);
      await reload();
      if (res.activity?.valid) void reloadActivity();
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.code === 'FILE_NOT_FOUND') {
          const changed = err.item;
          if (changed) setItems((prev) => prev.map((it) => (it.id === changed.id ? changed : it)));
          showToast('error', 'File tidak ditemukan di lokasi ini. Status diubah menjadi File hilang.');
          await reload();
        } else if (err.code === 'OPEN_FAILED') {
          showToast('error', 'Tidak bisa membuka file: tidak ada aplikasi default untuk tipe ini. Salin path lalu buka manual.');
        } else if (err.code === 'NETWORK_ERROR') {
          showToast('error', 'Tidak dapat terhubung ke server.');
        } else {
          showToast('error', err.message);
        }
      } else {
        showToast('error', 'Gagal membuka spreadsheet. Coba lagi.');
      }
    } finally {
      setOpeningId(null);
      busyOpenRef.current = false;
    }
  }, [reload, reloadActivity, showToast]);

  const handleCopy = useCallback(async (item: SpreadsheetItem) => {
    const ok = await copyText(item.locationPath);
    if (ok) showToast('success', 'Lokasi disalin');
    else showToast('error', 'Gagal menyalin otomatis. Buka Edit untuk menyalin path secara manual.');
  }, [showToast]);

  const handleVerify = useCallback(async () => {
    if (verifying) return;
    setVerifying(true);
    try {
      const res = await verifyLocations();
      const parts = [`${res.healthy} lokasi sehat`, `${res.missing} file hilang`];
      if (res.unchecked > 0) parts.push(`${res.unchecked} belum dicek`);
      showToast('success', `Verifikasi selesai · ${parts.join(', ')}.`);
      await reload();
    } catch (err) {
      showToast('error', err instanceof ApiError && err.code === 'NETWORK_ERROR'
        ? 'Verifikasi gagal: server tidak merespons.'
        : 'Verifikasi gagal. Coba lagi.');
    } finally {
      setVerifying(false);
    }
  }, [reload, showToast, verifying]);

  const handleExportCsv = () => {
    if (!sel.rows.length) return;
    const filename = exportCsvDownload(sel.rows, view);
    showToast('success', `CSV diunduh · ${sel.rows.length} baris (${filename})`);
  };

  const handleExportJson = useCallback(async () => {
    if (exportingRef.current) return;
    exportingRef.current = true;
    try {
      const filename = await exportBackupDownload();
      showToast('success', `Backup JSON diunduh · ${filename}`);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Gagal mengekspor backup.');
    } finally {
      exportingRef.current = false;
    }
  }, [showToast]);

  const handleImportJson = () => {
    fileInputRef.current?.click();
  };

  const onFilePicked = async (file: File | undefined) => {
    if (!file) return;
    let text: string;
    try {
      text = await readFileText(file);
    } catch {
      showToast('error', 'File tidak bisa dibaca.');
      return;
    }
    const parsed = parseBackupText(text);
    if (!parsed.ok) {
      showToast('error', `${parsed.error} Pilih file hasil Ekspor JSON dari SheetFinder.`);
      return;
    }
    if (parsed.items.length === 0) {
      showToast('info', 'File backup tidak berisi entri untuk diimpor.');
      return;
    }
    setDrawer(null);
    setPendingImport({ filename: file.name, items: parsed.items, exportedAt: parsed.exportedAt });
  };

  const handleConfirmImport = async () => {
    if (!pendingImport || importBusy) return;
    setImportBusy(true);
    try {
      const res = await importBackup(pendingImport.items.map(normalizeBackupItem));
      setPendingImport(null);
      const parts = [`${res.added} ditambah`, `${res.skipped} dilewati`];
      if (res.invalid > 0) parts.push(`${res.invalid} tidak valid`);
      showToast(res.added > 0 ? 'success' : 'info', `Impor selesai · ${parts.join(', ')}.`);
      await reload();
    } catch (err) {
      showToast('error', err instanceof ApiError ? err.message : 'Impor gagal. Coba lagi.');
    } finally {
      setImportBusy(false);
    }
  };

  const handleSaved = (saved: SpreadsheetItem, mode: 'add' | 'edit') => {
    setModal(null);
    // Keep the saved entry visible: if the active view/tab/filters would hide it, relax them.
    const nextItems = items.some((it) => it.id === saved.id)
      ? items.map((it) => (it.id === saved.id ? saved : it))
      : [...items, saved];
    const probe = selectRows({ items: nextItems, view, tab, filters, sort });
    if (!probe.rows.some((r) => r.id === saved.id)) {
      setView('all');
      setTab('all');
      setSort('last_opened');
      setFilters(EMPTY_FILTERS);
      setSortOpen(false);
    }
    pendingSelectRef.current = saved.id;
    setSelectedId(saved.id);
    showToast('success', mode === 'add' ? `“${saved.name}” ditambahkan ke katalog` : 'Perubahan disimpan');
    void reload();
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || deleting) return;
    const target = deleteTarget;
    setDeleting(true);
    const idx = sel.rows.findIndex((r) => r.id === target.id);
    const neighbor = sel.rows[idx + 1]?.id ?? sel.rows[idx - 1]?.id ?? null;
    try {
      await deleteSpreadsheet(target.id);
      setDeleteTarget(null);
      setSelectedId(neighbor);
      showToast('success', 'Spreadsheet dihapus');
      await reload();
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) {
        setDeleteTarget(null);
        showToast('info', 'Entri ini sudah tidak ada di database.');
        await reload();
      } else {
        showToast('error', err instanceof ApiError ? err.message : 'Gagal menghapus. Coba lagi.');
      }
    } finally {
      setDeleting(false);
    }
  };

  // ---------------------------------------------------------------- workspace sharing / reset
  const handleCopyWorkspaceLink = useCallback(async () => {
    if (!workspaceId) return;
    const link = buildWorkspaceLink(workspaceId);
    const ok = await copyText(link);
    if (ok) showToast('success', 'Link workspace disalin — buka di perangkat lain untuk melihat data yang sama.');
    else showToast('error', 'Gagal menyalin link workspace. Coba lagi.');
  }, [showToast, workspaceId]);

  const handleConfirmReset = useCallback(async () => {
    if (resetBusy) return;
    setResetBusy(true);
    try {
      setResetOpen(false);
      setResetHoldOpen(false);
      await workspace.reset();
      showToast('success', 'Workspace baru dibuat');
    } catch (err) {
      showToast('error', err instanceof Error && err.message ? err.message : 'Gagal membuat workspace baru.');
    } finally {
      setResetBusy(false);
    }
  }, [resetBusy, showToast, workspace]);

  // ---------------------------------------------------------------- keyboard shortcuts
  const modalOpen = modal !== null || detailId !== null || deleteTarget !== null || pendingImport !== null || jobsOpen || resetOpen || resetHoldOpen;
  const keyHandlerRef = useRef<(e: KeyboardEvent) => void>(() => {});
  keyHandlerRef.current = (e: KeyboardEvent) => {
    if (e.defaultPrevented) return;
    const target = e.target as HTMLElement | null;
    const tagName = target?.tagName ?? '';
    const isForm = tagName === 'INPUT' || tagName === 'TEXTAREA' || tagName === 'SELECT' || target?.isContentEditable === true;

    if (e.key === 'Escape') {
      if (modalOpen) return;
      if (sortOpen) {
        setSortOpen(false);
        return;
      }
      if (drawer) {
        setDrawer(null);
        return;
      }
      return;
    }
    if (modalOpen || sortOpen) return;

    // Ctrl+F / Cmd+F works unless the drawer is covering the list.
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
      if (drawer) return;
      e.preventDefault();
      searchInputRef.current?.focus();
      searchInputRef.current?.select();
      return;
    }
    if (drawer || isForm || e.ctrlKey || e.metaKey || e.altKey) return;

    if (e.key === 'n' || e.key === 'N') {
      e.preventDefault();
      openAdd();
      return;
    }
    if (e.key === '?') {
      e.preventDefault();
      setDrawer('about');
      return;
    }
    if (e.key === '/') {
      e.preventDefault();
      searchInputRef.current?.focus();
      return;
    }

    const rows = sel.rows;
    if (!rows.length) return;
    const cols = layout === 'grid' ? gridColumnCount() : 1;
    const current = Math.max(0, rows.findIndex((r) => r.id === selectedId));
    let next = -1;
    if (e.key === 'ArrowRight' && layout === 'grid') next = Math.min(rows.length - 1, current + 1);
    else if (e.key === 'ArrowLeft' && layout === 'grid') next = Math.max(0, current - 1);
    else if (e.key === 'ArrowDown') next = Math.min(rows.length - 1, current + cols);
    else if (e.key === 'ArrowUp') next = Math.max(0, current - cols);
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = rows.length - 1;
    if (next >= 0) {
      e.preventDefault();
      setSelectedId(rows[next].id);
      return;
    }
    if (e.key === 'Enter') {
      if (target?.closest?.('button, a, [role="tab"], [role="menuitem"], [role="menuitemradio"]')) return;
      const item = rows.find((r) => r.id === selectedId) ?? rows[current];
      if (!item) return;
      e.preventDefault();
      openDetail(item);
    }
  };

  useEffect(() => {
    const listener = (e: KeyboardEvent) => keyHandlerRef.current(e);
    document.addEventListener('keydown', listener);
    return () => document.removeEventListener('keydown', listener);
  }, []);

  // ---------------------------------------------------------------- render
  const title = viewTitle(view);

  // Workspace gate: no API call is made before the workspace id exists (it is sent as X-Workspace-Id).
  if (workspace.status === 'error') {
    return (
      <div className="ws-screen">
        <div className="confirm-modal" role="alertdialog" aria-modal="true" aria-labelledby="ws-err-title" aria-describedby="ws-err-desc" tabIndex={-1}>
          <div className="confirm-icon is-warn" aria-hidden="true"><TriangleAlert size={20} strokeWidth={1.9} /></div>
          <h2 className="confirm-title" id="ws-err-title">Tidak dapat menyiapkan workspace</h2>
          <p className="confirm-text" id="ws-err-desc">{workspace.error ?? 'Server tidak merespons.'}</p>
          <div className="ws-screen-actions">
            <button type="button" className="btn-ghost" onClick={() => void workspace.retry()}>Coba lagi</button>
          </div>
        </div>
      </div>
    );
  }
  // Workspace splash: shown while the workspace is being prepared (init/first data load,
  // including workspace switches/resets) before entering the SheetFinder shell.
  if (!workspaceReady || (status === 'loading' && meta === null)) {
    return (
      <div className="ws-screen ws-loader-screen">
        <Loader
          size="lg"
          title="Menyiapkan workspace..."
          subtitle="Mohon tunggu, kami menyiapkan semuanya untuk Anda."
        />
      </div>
    );
  }

  return (
    <div className="app-shell">
      <DotField className="app-dot-field" spacing={20} seed={11} aria-hidden="true">
        {null}
      </DotField>
      <span className="glow glow-lime" aria-hidden="true" />
      <span className="glow glow-white" aria-hidden="true" />

      <TopBar
        view={view}
        verifying={verifying}
        onChangeView={changeView}
        onVerify={handleVerify}
        onExportJson={handleExportJson}
        onImportJson={handleImportJson}
        onOpenActivity={() => setDrawer('activity')}
        onOpenAbout={() => setDrawer('about')}
        onResetWorkspace={() => { setSortOpen(false); setResetHoldOpen(false); setResetOpen(true); }}
      />

      <PageHeader
        title={title}
        view={view}
        sort={sort}
        sortOpen={sortOpen}
        onToggleSort={() => setSortOpen((v) => !v)}
        onCloseSort={() => setSortOpen(false)}
        onSelectSort={(next) => {
          setSort(next);
          setSortOpen(false);
        }}
        onAdd={openAdd}
        onCopyWorkspaceLink={() => void handleCopyWorkspaceLink()}
      />

      <div className="summary-row">
        <KpiCard
          summary={summary}
          activeJob={filters.job}
          onJobChip={(job) => setFilters((prev) => ({ ...prev, job: prev.job === job ? '' : job }))}
        />

        <ActivityHeatmap days={activity} today={now} />

        <CalendarClockCard />
      </div>

      <FilterBar
        filters={filters}
        activeFilters={sel.activeFilters}
        jobs={jobs}
        tags={tags}
        searchInputRef={searchInputRef}
        onQueryChange={(query) => setFilters((prev) => ({ ...prev, query }))}
        onJobChange={(job) => setFilters((prev) => ({ ...prev, job }))}
        onStatusChange={(st) => setFilters((prev) => ({ ...prev, status: st }))}
        onTagChange={(tag) => setFilters((prev) => ({ ...prev, tag }))}
        onManageJobs={openJobs}
      />

      <ListPanel
        title={title}
        rows={sel.rows}
        view={view}
        tab={tab}
        tabCounts={sel.tabCounts}
        layout={layout}
        selectedId={selectedId}
        openingId={openingId}
        now={now}
        loading={status === 'loading'}
        error={status === 'error'}
        emptyKind={sel.emptyKind}
        canReset={canReset}
        verifying={verifying}
        onTab={setTab}
        onLayout={changeLayout}
        onExportCsv={handleExportCsv}
        onReset={resetAll}
        onRetry={() => {
          setStatus('loading');
          void reload({ initial: true });
        }}
        onShowAll={showAll}
        onVerify={handleVerify}
        onAdd={openAdd}
        onSelect={setSelectedId}
        onDetail={openDetail}
        onOpen={(item) => void handleOpen(item)}
        onFix={openFix}
        onCopy={(item) => void handleCopy(item)}
        onEdit={(item) => openEdit(item, false)}
        onDelete={(item) => {
          setSortOpen(false);
          setDeleteTarget(item);
        }}
      />

      {drawer && (
        <Drawer
          section={drawer}
          items={items}
          total={meta?.total ?? items.length}
          lastVerifiedAt={meta?.lastVerifiedAt}
          workspaceId={workspaceId}
          verifying={verifying}
          now={now}
          onSection={setDrawer}
          onClose={() => setDrawer(null)}
          onExportJson={() => void handleExportJson()}
          onImportJson={handleImportJson}
          onVerify={() => void handleVerify()}
        />
      )}

      {detailItem && (
        <TodoDetailModal
          key={detailItem.id}
          item={detailItem}
          onClose={() => setDetailId(null)}
          onSaved={handleTodoSaved}
          onOpenLink={(item) => void handleOpen(item)}
        />
      )}

      {modal && (
        <SpreadsheetModal
          key={modal.key}
          mode={modal.mode}
          item={modal.item}
          jobs={jobs}
          defaultJob={filters.job}
          focusLocation={modal.focusLocation}
          onClose={() => setModal(null)}
          onSaved={handleSaved}
        />
      )}

      {jobsOpen && (
        <JobsModal
          jobs={managedJobs}
          onClose={() => setJobsOpen(false)}
          onChanged={handleJobsChanged}
          onJobRenamed={handleJobRenamed}
        />
      )}

      {deleteTarget && (
        <ConfirmDeleteModal
          item={deleteTarget}
          deleting={deleting}
          onCancel={() => {
            if (!deleting) setDeleteTarget(null);
          }}
          onConfirm={() => void handleConfirmDelete()}
        />
      )}

      {pendingImport && (
        <ImportConfirmModal
          backup={pendingImport}
          busy={importBusy}
          onCancel={() => {
            if (!importBusy) setPendingImport(null);
          }}
          onConfirm={() => void handleConfirmImport()}
        />
      )}

      {resetOpen && (
        <ConfirmResetModal
          workspaceId={workspaceId}
          onCancel={() => setResetOpen(false)}
          onContinue={() => {
            setResetOpen(false);
            setResetHoldOpen(true);
          }}
        />
      )}

      {resetHoldOpen && (
        <ConfirmResetHoldModal
          workspaceId={workspaceId}
          busy={resetBusy}
          onCancel={() => { if (!resetBusy) setResetHoldOpen(false); }}
          onConfirm={() => void handleConfirmReset()}
        />
      )}

      <Toast toast={toast} onClose={() => setToast(null)} />

      <input
        ref={fileInputRef}
        type="file"
        accept=".json,application/json"
        className="file-input"
        aria-label="Pilih file backup JSON"
        tabIndex={-1}
        onClick={(e) => {
          (e.target as HTMLInputElement).value = '';
        }}
        onChange={(e) => {
          const file = e.target.files?.[0];
          void onFilePicked(file);
        }}
      />
    </div>
  );
}
