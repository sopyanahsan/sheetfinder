import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../src/App';
import { FIXTURE } from './fixtures';
import type { SpreadsheetItem } from '../src/lib/types';

interface StoredJob {
  id: number;
  name: string;
  createdAt: string;
}

// Stateful in-memory backend so the whole App can be exercised without a server.
const backend = vi.hoisted(() => ({
  items: [] as SpreadsheetItem[],
  jobs: [] as StoredJob[],
  failList: false,
  failInit: false,
  initCalls: 0,
  nextInitId: null as string | null,
  lastWorkspace: '' as string,
  activity: [] as Array<{ date: string; count: number }>,
  nextId: 100,
  nextJobId: 1,
  calls: {
    create: [] as unknown[],
    update: [] as unknown[],
    remove: [] as number[],
    verify: 0,
    jobs: [] as unknown[],
  },
}));

const listResponse = () => {
  const items = backend.items;
  const healthy = items.filter((it) => it.locationStatus === 'ok' || it.locationStatus === 'link').length;
  const missing = items.filter((it) => it.locationStatus === 'missing').length;
  const unchecked = items.filter((it) => it.locationStatus === 'unchecked').length;
  return {
    items,
    meta: {
      total: items.length,
      local: items.filter((it) => it.sourceType === 'local').length,
      link: items.filter((it) => it.sourceType === 'link').length,
      healthy,
      missing,
      unchecked,
      jobs: [...new Set(items.map((it) => it.job))].sort((a, b) => a.localeCompare(b, 'id')),
      tags: [...new Set(items.flatMap((it) => it.tags))].sort(),
      lastVerifiedAt: null,
    },
  };
};

async function pickFilter(user: ReturnType<typeof userEvent.setup>, label: string, optionName: string) {
  await user.click(screen.getByRole('combobox', { name: label }));
  const list = screen.getByRole('listbox', { name: label });
  await user.click(within(list).getByRole('option', { name: optionName }));
}

vi.mock('../src/lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/lib/api')>();
  const nowIso = () => new Date().toISOString();
  const jobCount = (name: string) => backend.items.filter((it) => it.job.toLowerCase() === name.toLowerCase()).length;
  const withCount = (job: StoredJob) => ({ ...job, count: jobCount(job.name) });
  const ensureJob = (name: string) => {
    const existing = backend.jobs.find((j) => j.name.toLowerCase() === name.toLowerCase());
    if (existing) return existing.name;
    backend.jobs.push({ id: backend.nextJobId++, name, createdAt: nowIso() });
    return name;
  };
  const validateJobName = (raw: unknown) => {
    const name = typeof raw === 'string' ? raw.trim() : '';
    if (!name) throw new actual.ApiError('VALIDATION_ERROR', 'Nama pekerjaan wajib diisi.', 422, { name: 'Nama pekerjaan wajib diisi.' });
    if (name.length > 80) throw new actual.ApiError('VALIDATION_ERROR', 'Nama pekerjaan maksimal 80 karakter.', 422, { name: 'Nama pekerjaan maksimal 80 karakter.' });
    return name;
  };
  const failListResponse = () => {
    if (backend.failList) throw new actual.ApiError('NETWORK_ERROR', 'Tidak dapat terhubung ke server.', 0);
  };
  return {
    ...actual,
    initWorkspace: vi.fn(async () => {
      if (backend.failInit) throw new actual.ApiError('NETWORK_ERROR', 'Tidak dapat terhubung ke server.', 0);
      const workspaceId = backend.nextInitId || '00000000-0000-4000-8000-000000000001';
      backend.initCalls += 1;
      backend.nextInitId = null;
      backend.lastWorkspace = workspaceId;
      return { workspaceId, createdAt: nowIso() };
    }),
    fetchSpreadsheets: vi.fn(async () => {
      failListResponse();
      return listResponse();
    }),
    fetchJobs: vi.fn(async () => {
      failListResponse();
      const jobs = backend.jobs
        .map(withCount)
        .sort((a, b) => a.name.localeCompare(b.name, 'id', { sensitivity: 'base' }));
      return { jobs };
    }),
    fetchActivity: vi.fn(async () => ({ from: '2026-01-01', to: '2026-12-31', today: '2026-12-29', days: backend.activity })),
    createJob: vi.fn(async (raw: string) => {
      const name = validateJobName(raw);
      const existing = backend.jobs.find((j) => j.name.toLowerCase() === name.toLowerCase());
      if (existing) {
        throw new actual.ApiError('DUPLICATE_JOB', `Pekerjaan “${existing.name}” sudah ada.`, 409, { existing: existing.name });
      }
      const job: StoredJob = { id: backend.nextJobId++, name, createdAt: nowIso() };
      backend.jobs.push(job);
      backend.calls.jobs.push(['create', name]);
      return withCount(job);
    }),
    renameJob: vi.fn(async (id: number, raw: string) => {
      const name = validateJobName(raw);
      const job = backend.jobs.find((j) => j.id === id);
      if (!job) throw new actual.ApiError('NOT_FOUND', 'Pekerjaan tidak ditemukan.', 404);
      const clash = backend.jobs.find((j) => j.id !== id && j.name.toLowerCase() === name.toLowerCase());
      if (clash) {
        throw new actual.ApiError('DUPLICATE_JOB', `Pekerjaan “${clash.name}” sudah ada.`, 409, { existing: clash.name });
      }
      const oldName = job.name;
      job.name = name;
      let updated = 0;
      backend.items = backend.items.map((it) => {
        if (it.job.toLowerCase() !== oldName.toLowerCase()) return it;
        updated += 1;
        return { ...it, job: name };
      });
      backend.calls.jobs.push(['rename', id, name]);
      return { job: withCount(job), updated };
    }),
    deleteJob: vi.fn(async (id: number, moveTo?: string) => {
      const job = backend.jobs.find((j) => j.id === id);
      if (!job) throw new actual.ApiError('NOT_FOUND', 'Pekerjaan tidak ditemukan.', 404);
      const count = jobCount(job.name);
      let moved = 0;
      if (count > 0) {
        if (!moveTo) throw new actual.ApiError('JOB_IN_USE', `Pekerjaan “${job.name}” masih dipakai ${count} spreadsheet.`, 409, { count });
        const target = backend.jobs.find((j) => j.id !== id && j.name.toLowerCase() === moveTo.toLowerCase());
        if (!target) throw new actual.ApiError('MOVE_TARGET_NOT_FOUND', 'Pekerjaan tujuan tidak ditemukan.', 404);
        backend.items = backend.items.map((it) => {
          if (it.job.toLowerCase() !== job.name.toLowerCase()) return it;
          moved += 1;
          return { ...it, job: target.name };
        });
      }
      backend.jobs = backend.jobs.filter((j) => j.id !== id);
      backend.calls.jobs.push(['delete', id, moveTo ?? null]);
      return { ok: true as const, moved };
    }),
    createSpreadsheet: vi.fn(async (input: Record<string, unknown>) => {
      backend.calls.create.push(input);
      const jobName = ensureJob(String(input.job));
      const now = new Date().toISOString();
      const isLink = (input.sourceType ?? input.location_type) === 'link';
      const created: SpreadsheetItem = {
        id: backend.nextId++,
        name: String(input.name),
        job: jobName,
        sourceType: isLink ? 'link' : 'local',
        locationPath: String(input.locationPath ?? input.location),
        driveFileId: null,
        tags: (input.tags as string[]) ?? [],
        todos: (input.todos as SpreadsheetItem['todos']) ?? [],
        priority: (input.priority as SpreadsheetItem['priority']) ?? 'biasa',
        fileExt: isLink ? 'link' : 'xlsx',
        locationStatus: isLink ? 'link' : 'ok',
        completeness: 5,
        openCount: 0,
        lastOpenedAt: null,
        lastVerifiedAt: isLink ? null : now,
        createdAt: now,
        updatedAt: now,
      };
      backend.items = [created, ...backend.items];
      return created;
    }),
    updateSpreadsheet: vi.fn(async (id: number, input: Record<string, unknown>) => {
      backend.calls.update.push([id, input]);
      const prev = backend.items.find((it) => it.id === id)!;
      const updated: SpreadsheetItem = {
        ...prev,
        name: String(input.name),
        job: ensureJob(String(input.job)),
        sourceType: (input.sourceType ?? input.location_type) as SpreadsheetItem['sourceType'],
        locationPath: String(input.locationPath ?? input.location),
        tags: (input.tags as string[]) ?? [],
        todos: (input.todos as SpreadsheetItem['todos']) ?? prev.todos,
        priority: (input.priority as SpreadsheetItem['priority']) ?? prev.priority,
        updatedAt: new Date().toISOString(),
      };
      backend.items = backend.items.map((it) => (it.id === id ? updated : it));
      return updated;
    }),
    deleteSpreadsheet: vi.fn(async (id: number) => {
      backend.calls.remove.push(id);
      backend.items = backend.items.filter((it) => it.id !== id);
    }),
    openSpreadsheet: vi.fn(async (id: number) => {
      const prev = backend.items.find((it) => it.id === id)!;
      const updated: SpreadsheetItem = { ...prev, openCount: prev.openCount + 1, lastOpenedAt: new Date().toISOString() };
      backend.items = backend.items.map((it) => (it.id === id ? updated : it));
      return { ok: true as const, url: prev.sourceType === 'link' ? prev.locationPath : undefined, item: updated };
    }),
    verifyLocations: vi.fn(async () => {
      backend.calls.verify += 1;
      const res = listResponse();
      return { ok: true, healthy: res.meta.healthy, missing: res.meta.missing, unchecked: res.meta.unchecked, changed: 0, lastVerifiedAt: new Date().toISOString(), items: backend.items };
    }),
    importBackup: vi.fn(async () => ({ added: 1, skipped: 1, invalid: 0, items: backend.items })),
  };
});

const origClipboard = navigator.clipboard;
const origExec = document.execCommand;
const origOpen = window.open;
const writeText = vi.fn(async (_text: string) => undefined);

beforeEach(() => {
  backend.items = FIXTURE.map((it) => ({ ...it, tags: [...it.tags] }));
  backend.nextJobId = 1;
  backend.jobs = [...new Set(FIXTURE.map((it) => it.job))]
    .sort((a, b) => a.localeCompare(b, 'id', { sensitivity: 'base' }))
    .map((name) => ({ id: backend.nextJobId++, name, createdAt: '2026-01-01T00:00:00.000Z' }));
  backend.failList = false;
  backend.failInit = false;
  backend.initCalls = 0;
  backend.nextInitId = null;
  backend.lastWorkspace = '';
  backend.activity = [];
  backend.nextId = 100;
  backend.calls = { create: [], update: [], remove: [], verify: 0, jobs: [] };
  window.localStorage.clear();
  window.history.replaceState(null, '', '/');
  vi.clearAllMocks();
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
  Object.defineProperty(document, 'execCommand', { value: vi.fn().mockReturnValue(true), configurable: true });
  window.open = vi.fn(() => ({ opener: null, focus: vi.fn() })) as unknown as typeof window.open;
});

afterEach(() => {
  Object.defineProperty(navigator, 'clipboard', { value: origClipboard, configurable: true });
  Object.defineProperty(document, 'execCommand', { value: origExec, configurable: true });
  window.open = origOpen;
});

async function renderApp() {
  // A returning visitor: the workspace id is already stored, so GET /api/spreadsheets runs immediately.
  window.localStorage.setItem('sheetfinder.workspace.v1', JSON.stringify({ id: '00000000-0000-4000-8000-000000000001' }));
  const utils = render(<App />);
  await waitFor(() => expect(screen.getByRole('region', { name: 'Ringkasan KPI' })).toBeInTheDocument());
  // The stats row holds three stacked KPI tiles, the activity heatmap and the calendar card.
  await waitFor(() => expect(document.querySelectorAll('.kpi-tile').length).toBe(3));
  // The very first successful load auto-selects the top row in an effect.
  await waitFor(() => expect(document.querySelectorAll('.card.is-selected, .row.is-selected')).toHaveLength(1));
  return utils;
}

const kpiValues = () => [...document.querySelectorAll('.kpi-value')].map((el) => ({
  label: el.getAttribute('data-kpi'),
  value: el.querySelector('[role="img"]')?.getAttribute('aria-label'),
}));

describe('App — initial load and views', () => {
  it('shows the Kokonut loader while the workspace is being prepared, then enters the catalog', async () => {
    render(<App />);
    // First paint is the full-screen workspace splash (title + subtitle + four rings).
    expect(screen.getByText('Menyiapkan workspace...')).toHaveClass('sf-loader-title');
    expect(screen.getByText('Mohon tunggu, kami menyiapkan semuanya untuk Anda.')).toHaveClass('sf-loader-subtitle');
    expect(document.querySelectorAll('.sf-loader-ring')).toHaveLength(4);
    expect(document.querySelector('.sf-loader')).toHaveClass('is-lg');
    expect(document.querySelector('.app-shell')).toBeNull();

    await waitFor(() => expect(document.querySelectorAll('.card')).toHaveLength(11));
    expect(screen.queryByText('Menyiapkan workspace...')).toBeNull();
    expect(document.querySelector('.sf-loader')).toBeNull();
    expect(document.querySelector('.app-shell')).not.toBeNull();
  });

  it('renders the Activity Heatmap (Heat Calendar) with weekly cells and valid-update buckets', async () => {
    // 15 Jan 2026 is a Thursday: 2 valid-update days in the last grid column.
    backend.activity = [
      { date: '2026-01-12', count: 1 },
      { date: '2026-01-15', count: 3 },
    ];
    await renderApp();
    const heat = screen.getByRole('region', { name: 'Heatmap aktivitas' });
    // jsdom has no layout, so the panel keeps the component default of 16 week columns.
    expect(heat).toHaveAttribute('data-weeks', '16');
    expect(heat).toHaveAttribute('data-end', '2026-01-15');
    expect(heat).toHaveAttribute('data-total', '4');
    // 16 weeks x 7 days = 112 cells minus the 3 future days (Fri/Sat/Sun after Thu 15 Jan).
    const cells = [...heat.querySelectorAll<HTMLButtonElement>('[data-heat-cell]')];
    expect(cells).toHaveLength(109);
    // Heatmap squares carry no date/number text (dates live in the tooltip/aria-label).
    expect(cells.every((c) => c.textContent === '')).toBe(true);
    // Last column (w=15): Monday has 1 update, Thursday (d=3) has 3 updates.
    expect(heat.querySelector('[data-heat-cell="15-0"]')?.getAttribute('aria-label')).toMatch(/1 update/);
    expect(heat.querySelector('[data-heat-cell="15-3"]')?.getAttribute('aria-label')).toMatch(/3 update/);
    expect(heat.querySelector('[data-heat-cell="15-2"]')?.getAttribute('aria-label')).toMatch(/0 update/);
    expect(heat.textContent).toContain('4 update isi file');
  });

  it('loads the catalog, shows per-view KPIs and the calendar widget, and selects the top card once', async () => {
    await renderApp();
    expect(screen.getByRole('heading', { name: 'Semua Spreadsheet', level: 1 })).toBeInTheDocument();
    await waitFor(() => expect(document.querySelectorAll('article.card')).toHaveLength(11));
    expect(document.querySelectorAll('article.kpi-tile')).toHaveLength(3);
    expect(kpiValues()).toEqual([
      { label: 'Total Spreadsheet', value: '11' },
      { label: 'File Cloud', value: '7' },
      { label: 'Link Online', value: '4' },
    ]);
    // Middle panel: the Heat Calendar weekly activity heatmap renders without dates inside cells.
    const heatmap = screen.getByRole('region', { name: 'Heatmap aktivitas' });
    expect(heatmap.querySelectorAll('[data-heat-cell]').length).toBeGreaterThan(90);
    expect([...heatmap.querySelectorAll('[data-heat-cell]')].every((c) => c.textContent === '')).toBe(true);

    // The old readiness + Jam Kerja cards are gone; only the calendar & clock card remains beside KPI.
    expect(screen.queryByText('Kesiapan Koleksi')).toBeNull();
    expect(screen.queryByRole('region', { name: 'Jam Kerja' })).toBeNull();
    expect(screen.queryByText('Jam Kerja')).toBeNull();
    expect(document.querySelector('.work-card')).toBeNull();

    const calendarCard = screen.getByRole('region', { name: 'Kalender dan jam' });
    expect(within(calendarCard).getByText('Waktu lokal')).toBeInTheDocument();
    expect(calendarCard.querySelector('.calendar-trigger')).toHaveAttribute('aria-expanded', 'false');
    expect(calendarCard.querySelector('.calendar-widget')).toBeNull();
    expect(calendarCard.querySelector('.calendar-weekday')).toHaveTextContent(/^[A-Z][a-z]+$/);
    expect(calendarCard.querySelector('.calendar-full-date')).toHaveTextContent(/^\d{1,2} [A-Z][a-z]+ \d{4}$/);
    expect(calendarCard.querySelector('time')?.textContent).toMatch(/^\d{2}:\d{2}:\d{2}$/);
    expect(calendarCard.querySelector('.calendar-full-date')?.textContent).toMatch(/^\d{1,2} [A-Z][a-z]+ \d{4}$/);

    const nav = screen.getByRole('navigation', { name: 'Tampilan utama' });
    expect(within(nav).getAllByRole('button').map((b) => b.textContent?.trim())).toEqual(['Semua', 'Link', 'Cloud', 'Sering Dibuka']);
    expect(screen.queryByRole('button', { name: 'Lokal' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Perlu Dicek' })).toBeNull();

    expect(screen.getByRole('group', { name: 'Filter prioritas file' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Filter prioritas Urgent (1)' })).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByRole('button', { name: 'Filter prioritas Penting (2)' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Filter prioritas B aja (6)' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Filter prioritas Ntar lagi (2)' })).toBeInTheDocument();
    expect(document.querySelectorAll('.card.is-selected')).toHaveLength(1);
    expect(document.querySelector('.card.is-selected')).toHaveAttribute('data-id', '1');
    expect(screen.getByText('11 item')).toBeInTheDocument();
  });

  it('switches between Semua, Link, Cloud and Sering Dibuka with per-view KPI labels', async () => {
    const user = userEvent.setup();
    await renderApp();

    await user.click(screen.getByRole('button', { name: 'Link' }));
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Link Online', level: 1 })).toBeInTheDocument());
    expect(document.querySelectorAll('article.card')).toHaveLength(4);
    expect(kpiValues()).toEqual([
      { label: 'Total Link', value: '4' },
      { label: 'Google Sheets', value: '3' },
      { label: 'Link Lainnya', value: '1' },
    ]);
    expect(document.querySelectorAll('.card.is-selected')).toHaveLength(0);
    expect(screen.getByRole('button', { name: 'Link' })).toHaveAttribute('aria-current', 'page');

    await user.click(screen.getByRole('button', { name: 'Cloud' }));
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Cloud Drive', level: 1 })).toBeInTheDocument());
    // Only cloud storage links: fixture has a single OneDrive link; Google Sheets links are excluded.
    expect(document.querySelectorAll('article.card')).toHaveLength(1);
    expect(document.querySelector('.card .card-name')?.textContent).toBe('Produksi Bulanan');
    expect(screen.getByLabelText('Tipe OneDrive')).toBeInTheDocument();
    expect(kpiValues()).toEqual([
      { label: 'Total Cloud', value: '1' },
      { label: 'Google Drive', value: '0' },
      { label: 'Cloud Lainnya', value: '1' },
    ]);
    expect(screen.getByRole('button', { name: 'Cloud' })).toHaveAttribute('aria-current', 'page');

    await user.click(screen.getByRole('button', { name: 'Sering Dibuka' }));
    await waitFor(() => expect(kpiValues()[0]).toEqual({ label: 'Ditampilkan (maks 10)', value: '9' }));
    expect(kpiValues()[1]).toEqual({ label: 'Total Dibuka', value: '26' });
    expect(kpiValues()[2]).toEqual({ label: 'Rata-rata Dibuka', value: '2,9×' });
    expect(document.querySelectorAll('article.card')).toHaveLength(9);
    // In Sering Dibuka the sort is locked: the trigger says so and every menu option is disabled.
    expect(screen.getByRole('button', { name: /Sering Dibuka, terkunci/ })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Sering Dibuka, terkunci/ }));
    expect(screen.getByRole('menu', { name: 'Urutkan daftar' })).toBeInTheDocument();
    expect(screen.getByText('Sering Dibuka diurutkan otomatis: jumlah dibuka terbanyak lebih dulu.')).toBeInTheDocument();
    for (const opt of screen.getAllByRole('menuitemradio')) {
      expect(opt).toBeDisabled();
      expect(opt).toHaveAttribute('aria-checked', 'false');
    }
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('menu')).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Semua' }));
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Semua Spreadsheet', level: 1 })).toBeInTheDocument());
    expect(document.querySelectorAll('article.card')).toHaveLength(11);
  });

  it('toggles Grid/List and remembers the layout in localStorage', async () => {
    const user = userEvent.setup();
    const { unmount } = await renderApp();
    expect(document.querySelectorAll('.cards .card')).toHaveLength(11);
    await user.click(screen.getByRole('button', { name: 'Tampilan list' }));
    expect(document.querySelectorAll('.rows .row')).toHaveLength(11);
    expect(window.localStorage.getItem('sheetfinder.layout')).toBe('list');
    expect(screen.getByRole('button', { name: 'Tampilan list' })).toHaveAttribute('aria-pressed', 'true');
    unmount();

    await renderApp();
    expect(document.querySelectorAll('.rows .row')).toHaveLength(11);
    expect(document.querySelectorAll('.card')).toHaveLength(0);
  });
});

describe('App — filters, tabs and empty state', () => {
  it('debounces search, updates notch counts and resets from the empty state', async () => {
    const user = userEvent.setup();
    await renderApp();
    const search = screen.getByLabelText('Cari spreadsheet');
    await user.type(search, 'hr');
    // Wait for the 150 ms debounce.
    await waitFor(() => expect(screen.getByRole('button', { name: 'Filter prioritas B aja (2)' })).toBeInTheDocument());
    expect(screen.getByRole('button', { name: 'Filter prioritas Ntar lagi (1)' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Filter prioritas Urgent (0)' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Filter prioritas Penting (0)' })).toBeInTheDocument();
    expect(document.querySelectorAll('.card')).toHaveLength(3);
    expect(screen.getByLabelText('1 filter aktif')).toHaveTextContent('1');

    await user.click(screen.getByRole('button', { name: /Filter prioritas Ntar lagi/ }));
    expect(document.querySelectorAll('.card')).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Filter prioritas Ntar lagi (1)' })).toHaveAttribute('aria-pressed', 'true');

    await user.clear(search);
    await user.type(search, 'zzz-tidak-ada');
    expect(await screen.findByText('Tidak ada spreadsheet yang cocok')).toBeInTheDocument();
    expect(document.querySelectorAll('article.card')).toHaveLength(0);
    expect(screen.getByRole('button', { name: 'Ekspor CSV' })).toBeDisabled();

    await user.click(within(document.querySelector('.empty') as HTMLElement).getByRole('button', { name: 'Reset filter' }));
    await waitFor(() => expect(document.querySelectorAll('.card')).toHaveLength(11));
    expect(search).toHaveValue('');
    expect(screen.getByLabelText('0 filter aktif')).toBeInTheDocument();
  });

  it('filters with dropdowns and job chips, and counts active filters', async () => {
    const user = userEvent.setup();
    await renderApp();
    await pickFilter(user, 'Filter status', 'File hilang');
    expect(document.querySelectorAll('.card')).toHaveLength(2);
    expect(screen.getByRole('combobox', { name: 'Filter status' })).toHaveTextContent('File hilang');
    expect(screen.getByLabelText('1 filter aktif')).toBeInTheDocument();
    // Both missing entries are Ntar lagi in the fixture, so B aja is empty under this status filter.
    expect(screen.getByRole('button', { name: 'Filter prioritas B aja (0)' })).toBeInTheDocument();

    // Empty state shows when the priority badge filter hides all rows.
    await user.click(screen.getByRole('button', { name: /Filter prioritas B aja/ }));
    expect(await screen.findByText('Tidak ada spreadsheet yang cocok')).toBeInTheDocument();

    // Clicking the active badge again clears the priority filter.
    await user.click(screen.getByRole('button', { name: /Filter prioritas B aja/ }));
    await waitFor(() => expect(document.querySelectorAll('.card')).toHaveLength(2));
    await pickFilter(user, 'Filter status', 'Semua status');
    await pickFilter(user, 'Filter pekerjaan', 'Manajemen Stok');
    expect(screen.getByRole('combobox', { name: 'Filter pekerjaan' })).toHaveTextContent('Manajemen Stok');
    expect(document.querySelectorAll('.card')).toHaveLength(2);
    // Job chip toggles the same filter off.
    await user.click(screen.getByRole('button', { name: /^Filter pekerjaan Manajemen Stok/ }));
    expect(document.querySelectorAll('.card')).toHaveLength(11);
    expect(screen.getByLabelText('0 filter aktif')).toBeInTheDocument();
  });
});

describe('App — entry actions and mutation flows', () => {
  it('copies the location to the clipboard and shows a toast', async () => {
    const user = userEvent.setup();
    // userEvent.setup() installs its own clipboard stub; point navigator.clipboard back at our spy.
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    await renderApp();
    const card = document.querySelector('.card[data-id="2"]') as HTMLElement;
    await user.click(within(card).getByRole('button', { name: 'Salin lokasi' }));
    await waitFor(() => expect(screen.getByText('Lokasi disalin')).toBeInTheDocument());
    expect(writeText).toHaveBeenCalledWith(FIXTURE.find((it) => it.id === 2)!.locationPath);
    // Card 1 stays selected; copying on card 2 does not change the selection.
    expect(card).not.toHaveClass('is-selected');
    expect(document.querySelector('.card.is-selected')).toHaveAttribute('data-id', '1');
  });

  it('opens a local entry via the API, updates the stats and shows the opening toast', async () => {
    const user = userEvent.setup();
    await renderApp();
    const card = document.querySelector('.card[data-id="1"]') as HTMLElement;
    await user.click(within(card).getByRole('button', { name: 'Buka Rekap Penjualan Q4' }));
    expect(await screen.findByText('Membuka Rekap Penjualan Q4…')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByText('8×', { exact: false })).toBeInTheDocument());
    expect(document.querySelector('.card[data-id="1"] .card-stat')?.textContent).toMatch(/Baru saja · 8×/);
  });

  it('adds a new spreadsheet through the modal, selects it and shows a toast', async () => {
    const user = userEvent.setup();
    await renderApp();
    await user.click(screen.getByRole('button', { name: 'Tambah spreadsheet' }));
    const dialog = await screen.findByRole('dialog', { name: 'Tambah Spreadsheet' });
    await user.type(within(dialog).getByLabelText('Nama spreadsheet'), 'Laporan Baru Q1');
    await user.type(within(dialog).getByLabelText('Pekerjaan / proyek'), 'Anggaran 2027');
    await user.type(within(dialog).getByLabelText('Link spreadsheet'), 'https://example.com/sheet-q1');
    await user.type(within(dialog).getByLabelText('Tag'), 'q1{Enter}');
    await user.click(within(dialog).getByRole('button', { name: 'Simpan Spreadsheet' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(await screen.findByText('“Laporan Baru Q1” ditambahkan ke katalog')).toBeInTheDocument();
    expect(backend.calls.create[0]).toMatchObject({
      name: 'Laporan Baru Q1', job: 'Anggaran 2027', location_type: 'link',
      location: 'https://example.com/sheet-q1', tags: ['q1'], todos: [],
    });
    await waitFor(() => expect(document.querySelectorAll('.card')).toHaveLength(12));
    expect(document.querySelector('.card.is-selected .card-name')?.textContent).toBe('Laporan Baru Q1');
    await waitFor(() => expect(kpiValues()[0]).toEqual({ label: 'Total Spreadsheet', value: '12' }));
    expect(kpiValues()[0]).toEqual({ label: 'Total Spreadsheet', value: '12' });
    await waitFor(() => expect(kpiValues()[2]).toEqual({ label: 'Link Online', value: '5' }));
    // Unknown hosts get the generic link logo automatically.
    const selected = document.querySelector('.card.is-selected') as HTMLElement;
    expect(within(selected).getByLabelText('Tipe Link')).toHaveAttribute('data-link-kind', 'link');
  });

  it('opens the todolist popup when a card is clicked and saves edited todos via PATCH', async () => {
    const user = userEvent.setup();
    await renderApp();
    const card = document.querySelector('.card[data-id="2"]') as HTMLElement;
    await user.click(card);
    const dialog = await screen.findByRole('dialog', { name: 'Anggaran Operasional 2027' });
    expect(within(dialog).getByLabelText('Teks todo 1')).toHaveValue('Dibagikan ke tim finance lewat Google Sheets.');
    expect(within(dialog).getByLabelText('Tipe Google Sheets')).toBeInTheDocument();

    await user.click(within(dialog).getByLabelText('Tandai selesai: Dibagikan ke tim finance lewat Google Sheets.'));
    await user.type(within(dialog).getByLabelText('Tambah todo'), 'Cek rumus Q4{Enter}');
    await user.click(within(dialog).getByRole('button', { name: 'Simpan Perubahan' }));

    await waitFor(() => expect(backend.calls.update).toHaveLength(1));
    expect(backend.calls.update[0]).toMatchObject([2, {
      name: 'Anggaran Operasional 2027',
      job: 'Anggaran 2027',
      location_type: 'link',
      location: 'https://docs.google.com/spreadsheets/d/1aBcDeFgHiJkLmNoPqRsTuVwXyZ2027/edit',
      tags: ['anggaran', '2027'],
      priority: 'penting',
      todos: [
        { id: 'legacy-2', text: 'Dibagikan ke tim finance lewat Google Sheets.', done: true },
        { id: expect.any(String), text: 'Cek rumus Q4', done: false },
      ],
    }]);
    expect(await screen.findByText('Perubahan disimpan')).toBeInTheDocument();
    expect(screen.queryByRole('dialog', { name: 'Anggaran Operasional 2027' })).toBeNull();
    expect(document.querySelector('.card[data-id="2"] .pips-count')?.textContent).toBe('5/5');
  });

  it('relaxes an active filter when the saved entry would otherwise be hidden', async () => {
    const user = userEvent.setup();
    await renderApp();
    await pickFilter(user, 'Filter status', 'File hilang');
    expect(document.querySelectorAll('.card')).toHaveLength(2);

    await user.click(screen.getByRole('button', { name: 'Tambah spreadsheet' }));
    const dialog = await screen.findByRole('dialog', { name: 'Tambah Spreadsheet' });
    // The job filter is empty here, so only status hides the new entry (status link).
    await user.type(within(dialog).getByLabelText('Nama spreadsheet'), 'Link Tersembunyi');
    await user.type(within(dialog).getByLabelText('Pekerjaan / proyek'), 'Anggaran 2027');
    await user.type(within(dialog).getByLabelText('Link spreadsheet'), 'https://example.com/hidden');
    await user.click(within(dialog).getByRole('button', { name: 'Simpan Spreadsheet' }));

    await waitFor(() => expect(document.querySelectorAll('.card')).toHaveLength(12));
    expect(screen.getByLabelText('0 filter aktif')).toBeInTheDocument();
    expect(document.querySelector('.card.is-selected .card-name')?.textContent).toBe('Link Tersembunyi');
  });

  it('edits an entry from the Perbaiki button (focus on location) and saves via PUT', async () => {
    const user = userEvent.setup();
    await renderApp();
    const missingCard = document.querySelector('.card[data-id="10"]') as HTMLElement;
    await user.click(within(missingCard).getByRole('button', { name: /Perbaiki lokasi/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit Spreadsheet' });
    const loc = within(dialog).getByLabelText('Link spreadsheet');
    await waitFor(() => expect(loc).toHaveFocus());
    // Legacy local entries are converted to a public link when repaired.
    await user.clear(loc);
    await user.type(loc, 'https://example.com/rekap-lembur-baru');
    await user.click(within(dialog).getByRole('button', { name: 'Simpan Perubahan' }));

    expect(await screen.findByText('Perubahan disimpan')).toBeInTheDocument();
    expect(backend.calls.update[0]).toMatchObject([10, {
      name: 'Rekap Lembur November', location_type: 'link', location: 'https://example.com/rekap-lembur-baru',
    }]);
    // Backend mock keeps status missing; entry stays selected in place.
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(document.querySelector('.card.is-selected')).toHaveAttribute('data-id', '10');
  });

  it('deletes an entry after confirmation and announces it with a toast', async () => {
    const user = userEvent.setup();
    await renderApp();
    const card = document.querySelector('.card[data-id="2"]') as HTMLElement;
    await user.click(within(card).getByRole('button', { name: 'Hapus spreadsheet' }));
    const dialog = await screen.findByRole('alertdialog', { name: 'Hapus spreadsheet ini?' });
    expect(dialog).toHaveTextContent('Anggaran Operasional 2027');
    expect(dialog).toHaveTextContent('File asli di disk/link tidak tersentuh.');

    // Cancel keeps everything intact.
    await user.click(within(dialog).getByRole('button', { name: 'Batal' }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(document.querySelectorAll('.card')).toHaveLength(11);

    await user.click(within(document.querySelector('.card[data-id="2"]') as HTMLElement).getByRole('button', { name: 'Hapus spreadsheet' }));
    const dialog2 = await screen.findByRole('alertdialog');
    await user.click(within(dialog2).getByRole('button', { name: 'Hapus permanen' }));
    expect(await screen.findByText('Spreadsheet dihapus')).toBeInTheDocument();
    expect(backend.calls.remove).toEqual([2]);
    await waitFor(() => expect(document.querySelectorAll('.card')).toHaveLength(10));
    expect(document.querySelector('.card[data-id="2"]')).toBeNull();
    // Selection moves to the neighbouring row (id 3, which slid into position 2).
    expect(document.querySelector('.card.is-selected')).toHaveAttribute('data-id', '3');
  });

  it('verifies locations and reports the summary toast', async () => {
    const user = userEvent.setup();
    await renderApp();
    await user.click(screen.getByRole('button', { name: 'Verifikasi lokasi' }));
    expect(await screen.findByText('Verifikasi selesai · 9 lokasi sehat, 2 file hilang.')).toBeInTheDocument();
    expect(backend.calls.verify).toBe(1);
  });

  it('confirms in-app before discarding a dirty form and keeps the draft when the user goes back', async () => {
    const user = userEvent.setup();
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true);
    await renderApp();
    await user.click(screen.getByRole('button', { name: 'Tambah spreadsheet' }));
    const dialog = await screen.findByRole('dialog', { name: 'Tambah Spreadsheet' });
    await user.type(within(dialog).getByLabelText('Nama spreadsheet'), 'Draf Batal');
    await user.click(within(dialog).getByRole('button', { name: 'Batal' }));

    // No native browser dialog and no API call: the confirmation is part of the UI.
    const confirm = await screen.findByRole('alertdialog', { name: 'Tutup formulir?' });
    expect(confirm).toBeInTheDocument();
    expect(confirmSpy).not.toHaveBeenCalled();
    expect(backend.calls.create).toHaveLength(0);

    await user.click(within(confirm).getByRole('button', { name: 'Kembali mengedit' }));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(within(dialog).getByLabelText('Nama spreadsheet')).toHaveValue('Draf Batal');

    await user.click(within(dialog).getByRole('button', { name: 'Batal' }));
    const confirm2 = await screen.findByRole('alertdialog', { name: 'Tutup formulir?' });
    await user.click(within(confirm2).getByRole('button', { name: 'Buang perubahan' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Tambah Spreadsheet' })).toBeNull());
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(backend.calls.create).toHaveLength(0);
    expect(document.querySelectorAll('.card')).toHaveLength(11);
    expect(confirmSpy).not.toHaveBeenCalled();
    confirmSpy.mockRestore();
  });
});

describe('App — job / project management', () => {
  const openJobs = async (user: ReturnType<typeof userEvent.setup>) => {
    await user.click(screen.getByRole('button', { name: 'Kelola daftar pekerjaan' }));
    const dialog = await screen.findByRole('dialog', { name: 'Kelola Pekerjaan' });
    const list = within(dialog).getByRole('list', { name: 'Daftar pekerjaan' });
    return { dialog, list };
  };

  it('lists managed jobs with entry counts and adds a new job', async () => {
    const user = userEvent.setup();
    await renderApp();
    const { dialog, list } = await openJobs(user);

    expect(within(list).getAllByRole('listitem')).toHaveLength(6);
    expect(within(list).getByText('Anggaran 2027').closest('li')).toHaveTextContent('2 spreadsheet');
    expect(within(list).getByText('Administrasi HR').closest('li')).toHaveTextContent('3 spreadsheet');
    expect(within(dialog).getByText('6 pekerjaan · 6 dipakai')).toBeInTheDocument();

    // Empty and duplicate names are stopped in the dialog before calling the API.
    await user.click(within(dialog).getByRole('button', { name: 'Tambah' }));
    expect(within(dialog).getByRole('alert')).toHaveTextContent('Nama pekerjaan wajib diisi.');
    await user.type(within(dialog).getByLabelText('Tambah pekerjaan'), 'anggaran 2027');
    await user.click(within(dialog).getByRole('button', { name: 'Tambah' }));
    expect(within(dialog).getByRole('alert')).toHaveTextContent('Pekerjaan “Anggaran 2027” sudah ada.');
    expect(backend.calls.jobs).toHaveLength(0);

    await user.clear(within(dialog).getByLabelText('Tambah pekerjaan'));
    await user.type(within(dialog).getByLabelText('Tambah pekerjaan'), 'Proyek Baru');
    await user.click(within(dialog).getByRole('button', { name: 'Tambah' }));

    expect(await screen.findByText('Pekerjaan “Proyek Baru” ditambahkan')).toBeInTheDocument();
    await waitFor(() => expect(within(list).getByText('Proyek Baru')).toBeInTheDocument());
    expect(within(list).getByText('Belum dipakai')).toBeInTheDocument();
    expect(within(dialog).getByText('7 pekerjaan · 6 dipakai')).toBeInTheDocument();
    expect(within(dialog).getByLabelText('Tambah pekerjaan')).toHaveValue('');
    expect(backend.calls.jobs).toEqual([['create', 'Proyek Baru']]);

    // The job filter dropdown picks up the new job after reload.
    await user.click(screen.getByRole('combobox', { name: 'Filter pekerjaan' }));
    expect(within(screen.getByRole('listbox', { name: 'Filter pekerjaan' })).getByRole('option', { name: 'Proyek Baru' })).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('listbox')).toBeNull();
  });

  it('renames a job inline, updates its entries, and keeps an active filter pointing at it', async () => {
    const user = userEvent.setup();
    await renderApp();
    await pickFilter(user, 'Filter pekerjaan', 'Reimbursement');
    await waitFor(() => expect(document.querySelectorAll('.card')).toHaveLength(1));

    const { dialog, list } = await openJobs(user);
    await user.click(within(dialog).getByRole('button', { name: 'Ganti nama Reimbursement' }));
    const input = within(dialog).getByLabelText('Nama baru untuk Reimbursement');
    expect(input).toHaveValue('Reimbursement');

    // Escape cancels only the inline rename; the dialog stays open.
    await user.keyboard('{Escape}');
    expect(within(dialog).queryByLabelText('Nama baru untuk Reimbursement')).toBeNull();
    expect(screen.getByRole('dialog', { name: 'Kelola Pekerjaan' })).toBeInTheDocument();
    expect(backend.calls.jobs).toHaveLength(0);

    await user.click(within(dialog).getByRole('button', { name: 'Ganti nama Reimbursement' }));
    const input2 = within(dialog).getByLabelText('Nama baru untuk Reimbursement');
    await user.clear(input2);
    await user.type(input2, 'Reimbursement Q1');
    await user.click(within(dialog).getByRole('button', { name: 'Simpan nama Reimbursement' }));

    expect(
      await screen.findByText('Pekerjaan “Reimbursement” diganti nama menjadi “Reimbursement Q1” · 1 spreadsheet ikut diperbarui'),
    ).toBeInTheDocument();
    await waitFor(() => expect(within(list).getByText('Reimbursement Q1')).toBeInTheDocument());
    expect(within(list).queryByText('Reimbursement')).toBeNull();
    expect(backend.items.find((it) => it.id === 3)?.job).toBe('Reimbursement Q1');

    expect(screen.getByRole('combobox', { name: 'Filter pekerjaan' })).toHaveTextContent('Reimbursement Q1');
    expect(document.querySelector('.card[data-id="3"]')).toHaveAttribute('aria-label', expect.stringContaining('Reimbursement Q1'));

    // A duplicate rename is rejected inline.
    await user.click(within(dialog).getByRole('button', { name: 'Ganti nama Reimbursement Q1' }));
    const input3 = within(dialog).getByLabelText('Nama baru untuk Reimbursement Q1');
    await user.clear(input3);
    await user.type(input3, 'Manajemen Stok');
    await user.click(within(dialog).getByRole('button', { name: 'Simpan nama Reimbursement Q1' }));
    expect(within(dialog).getByRole('alert')).toHaveTextContent('Pekerjaan “Manajemen Stok” sudah ada.');
    await user.click(within(dialog).getByRole('button', { name: 'Batal ganti nama' }));
  });

  it('deletes an unused job only after the in-app confirmation and keeps it on cancel', async () => {
    const user = userEvent.setup();
    await renderApp();
    const { dialog, list } = await openJobs(user);

    await user.type(within(dialog).getByLabelText('Tambah pekerjaan'), 'Proyek Sementara');
    await user.click(within(dialog).getByRole('button', { name: 'Tambah' }));
    await waitFor(() => expect(within(list).getByText('Proyek Sementara')).toBeInTheDocument());

    await user.click(within(list).getByRole('button', { name: 'Hapus Proyek Sementara' }));
    const confirm = await screen.findByRole('alertdialog', { name: 'Hapus pekerjaan ini?' });
    expect(confirm).toHaveTextContent('tidak dipakai spreadsheet mana pun');
    expect(within(confirm).queryByLabelText('Pindahkan ke')).toBeNull();
    await user.click(within(confirm).getByRole('button', { name: 'Batal' }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(within(list).getByText('Proyek Sementara')).toBeInTheDocument();

    await user.click(within(list).getByRole('button', { name: 'Hapus Proyek Sementara' }));
    const confirm2 = await screen.findByRole('alertdialog', { name: 'Hapus pekerjaan ini?' });
    await user.click(within(confirm2).getByRole('button', { name: 'Hapus pekerjaan' }));
    expect(await screen.findByText('Pekerjaan “Proyek Sementara” dihapus')).toBeInTheDocument();
    await waitFor(() => expect(within(list).queryByText('Proyek Sementara')).toBeNull());
    expect(backend.calls.jobs).toEqual([['create', 'Proyek Sementara'], ['delete', 7, null]]);
  });

  it('deleting a job in use moves its spreadsheets to the chosen target and clears its filter', async () => {
    const user = userEvent.setup();
    await renderApp();
    await pickFilter(user, 'Filter pekerjaan', 'Manajemen Stok');
    await waitFor(() => expect(document.querySelectorAll('.card')).toHaveLength(2));

    const { list } = await openJobs(user);
    await user.click(within(list).getByRole('button', { name: 'Hapus Manajemen Stok' }));
    const confirm = await screen.findByRole('alertdialog', { name: 'Hapus pekerjaan ini?' });
    expect(confirm).toHaveTextContent('masih dipakai 2 spreadsheet');
    const target = within(confirm).getByLabelText('Pindahkan ke') as HTMLSelectElement;
    expect(target.value).toBe('Administrasi HR');
    expect([...target.options].map((o) => o.value)).not.toContain('Manajemen Stok');

    await user.selectOptions(target, 'Anggaran 2027');
    await user.click(within(confirm).getByRole('button', { name: 'Pindahkan & hapus' }));

    expect(
      await screen.findByText('Pekerjaan “Manajemen Stok” dihapus · 2 spreadsheet dipindahkan ke “Anggaran 2027”'),
    ).toBeInTheDocument();
    await waitFor(() => expect(within(list).queryByText('Manajemen Stok')).toBeNull());
    expect(backend.items.filter((it) => it.job === 'Anggaran 2027').map((it) => it.id).sort((a, b) => a - b)).toEqual([2, 4, 9, 11]);
    expect(screen.getByRole('combobox', { name: 'Filter pekerjaan' })).toHaveTextContent('Semua pekerjaan');
    await waitFor(() => expect(document.querySelectorAll('.card')).toHaveLength(11));
    expect(backend.calls.jobs.at(-1)).toEqual(['delete', expect.any(Number), 'Anggaran 2027']);
  });

  it('blocks deleting the only remaining job until another job exists', async () => {
    backend.items = backend.items.filter((it) => it.job === 'Reimbursement');
    backend.jobs = backend.jobs.filter((j) => j.name === 'Reimbursement');
    const user = userEvent.setup();
    await renderApp();
    const { dialog, list } = await openJobs(user);
    expect(within(dialog).getByText('1 pekerjaan · 1 dipakai')).toBeInTheDocument();

    await user.click(within(list).getByRole('button', { name: 'Hapus Reimbursement' }));
    const confirm = await screen.findByRole('alertdialog', { name: 'Hapus pekerjaan ini?' });
    expect(within(confirm).queryByLabelText('Pindahkan ke')).toBeNull();
    expect(confirm).toHaveTextContent('Belum ada pekerjaan lain');
    expect(within(confirm).getByRole('button', { name: 'Pindahkan & hapus' })).toBeDisabled();
    await user.click(within(confirm).getByRole('button', { name: 'Batal' }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(backend.calls.jobs).toHaveLength(0);
  });

  it('closes the jobs dialog with Escape when not renaming', async () => {
    const user = userEvent.setup();
    await renderApp();
    const { dialog } = await openJobs(user);
    expect(dialog).toBeInTheDocument();
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Kelola Pekerjaan' })).toBeNull());
  });
});

describe('App — keyboard shortcuts and overlays', () => {
  it('supports grid arrow navigation, Enter to open, Ctrl+F, "/" and "n"', async () => {
    const user = userEvent.setup();
    await renderApp();
    const selectedId = () => document.querySelector('.card.is-selected')?.getAttribute('data-id');
    expect(selectedId()).toBe('1');
    await user.keyboard('{ArrowRight}');
    expect(selectedId()).toBe('2');
    await user.keyboard('{ArrowDown}');
    expect(selectedId()).toBe('6');
    await user.keyboard('{ArrowLeft}');
    expect(selectedId()).toBe('5');
    await user.keyboard('{End}');
    expect(selectedId()).toBe('11');
    await user.keyboard('{Home}');
    expect(selectedId()).toBe('1');

    await user.keyboard('{Control>}f{/Control}');
    expect(screen.getByLabelText('Cari spreadsheet')).toHaveFocus();
    await user.keyboard('{Escape}');
    await user.click(document.body);
    await user.keyboard('n');
    expect(await screen.findByRole('dialog', { name: 'Tambah Spreadsheet' })).toBeInTheDocument();
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('opens the drawer with the brand/about button, switches tabs and closes with Escape', async () => {
    const user = userEvent.setup();
    await renderApp();
    await user.click(screen.getByRole('button', { name: /SheetFinder — buka Tentang/ }));
    const drawer = await screen.findByRole('dialog', { name: /Tentang|Aktivitas|Data/ });
    expect(drawer).toBeInTheDocument();
    const tabs = within(drawer).getAllByRole('tab');
    expect(tabs.length).toBe(3);
    await user.click(tabs[1]);
    expect(tabs[1]).toHaveAttribute('aria-selected', 'true');
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('shows the connection error state and recovers on retry', async () => {
    window.localStorage.setItem('sheetfinder.workspace.v1', JSON.stringify({ id: '00000000-0000-4000-8000-000000000001' }));
    backend.failList = true;
    render(<App />);
    expect(await screen.findByText('Tidak dapat terhubung ke server')).toBeInTheDocument();
    backend.failList = false;
    fireEvent.click(screen.getByRole('button', { name: 'Coba lagi' }));
    await waitFor(() => expect(document.querySelectorAll('.card')).toHaveLength(11));
  });
});

describe('App — workspace tanpa akun (Supabase)', () => {
  const WS = '00000000-0000-4000-8000-000000000001';
  const storedWorkspace = () => JSON.parse(window.localStorage.getItem('sheetfinder.workspace.v1') || 'null');

  it('first visit without a stored id calls POST /api/workspace/init once, stores the id and loads with it', async () => {
    expect(window.localStorage.getItem('sheetfinder.workspace.v1')).toBeNull();
    render(<App />);
    await waitFor(() => expect(document.querySelectorAll('.card')).toHaveLength(11));
    await waitFor(() => expect(backend.initCalls).toBe(1));
    expect(storedWorkspace()).toMatchObject({ id: WS });
    expect(typeof storedWorkspace().createdAt).toBe('string');
    expect(backend.lastWorkspace).toBe(WS);
    expect(screen.queryByText('Menyiapkan workspace...')).toBeNull();
  });

  it('a returning visitor reuses the stored id and never initializes a new workspace', async () => {
    window.localStorage.setItem('sheetfinder.workspace.v1', JSON.stringify({ id: WS, createdAt: '2026-01-01T00:00:00.000Z' }));
    render(<App />);
    await waitFor(() => expect(document.querySelectorAll('.card')).toHaveLength(11));
    expect(backend.initCalls).toBe(0);
    expect(storedWorkspace()).toMatchObject({ id: WS, createdAt: '2026-01-01T00:00:00.000Z' });
  });

  it('adopts ?w=<uuid> from a shared link, stores it, cleans the URL and shows the toast', async () => {
    const shared = '12345678-1234-4123-8123-123456789abc';
    window.history.pushState(null, '', `/?w=${shared}`);
    expect(window.location.search).toBe(`?w=${shared}`);
    render(<App />);
    await waitFor(() => expect(document.querySelectorAll('.card')).toHaveLength(11));
    expect(backend.initCalls).toBe(0);
    expect(storedWorkspace()).toMatchObject({ id: shared });
    expect(window.location.search).not.toContain('w=');
    expect(screen.getByText('Workspace dari link diterapkan')).toBeInTheDocument();
  });

  it('ignores an invalid ?w= value and falls back to the stored workspace', async () => {
    window.localStorage.setItem('sheetfinder.workspace.v1', JSON.stringify({ id: WS, createdAt: '2026-01-01T00:00:00.000Z' }));
    // In jsdom `window.history.replaceState` does not update `window.location.search`, so the
    // location is set directly instead of via history (the `?w=` param still has to be cleared).
    window.history.pushState(null, '', '/?w=bukan-uuid');
    expect(window.location.search).toBe('?w=bukan-uuid');
    render(<App />);
    await waitFor(() => expect(document.querySelectorAll('.card')).toHaveLength(11));
    expect(backend.initCalls).toBe(0);
    expect(storedWorkspace()).toMatchObject({ id: WS });
    expect(screen.queryByText('Workspace dari link diterapkan')).toBeNull();
  });

  it('shows the workspace init failure screen and retries when the server is back', async () => {
    backend.failInit = true;
    render(<App />);
    const dialog = await screen.findByRole('alertdialog', { name: 'Tidak dapat menyiapkan workspace' });
    expect(within(dialog).getByText('Tidak dapat terhubung ke server.')).toBeInTheDocument();
    expect(dialog).toHaveAccessibleDescription('Tidak dapat terhubung ke server.');
    expect(document.querySelectorAll('.card')).toHaveLength(0);
    expect(backend.initCalls).toBe(0);

    backend.failInit = false;
    fireEvent.click(within(dialog).getByRole('button', { name: 'Coba lagi' }));
    await waitFor(() => expect(document.querySelectorAll('.card')).toHaveLength(11));
    expect(backend.initCalls).toBe(1);
    expect(storedWorkspace()).toMatchObject({ id: WS });
  });

  it('Salin Link Workspace copies the shareable ?w= link and shows a success toast', async () => {
    const user = userEvent.setup();
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    await renderApp();
    expect(within(screen.getByRole('button', { name: 'Salin Link Workspace' })).getByText('Salin Link Workspace')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Salin Link Workspace' }));
    await waitFor(() => expect(screen.getByText(/Link workspace disalin/)).toBeInTheDocument());
    const copied = writeText.mock.calls[writeText.mock.calls.length - 1][0];
    expect(copied).toBe(`${window.location.origin}/?w=${WS}`);
  });

  it('Reset Workspace asks twice in-app: step 1 explains, cancel keeps the workspace, step 2 cancels without resetting', async () => {
    const user = userEvent.setup();
    await renderApp();
    backend.initCalls = 0;
    const openReset = async () => {
      await user.click(screen.getByRole('button', { name: 'Reset workspace' }));
      return screen.findByRole('alertdialog', { name: 'Reset workspace ini?' });
    };

    let dialog = await openReset();
    expect(within(dialog).getByText('Langkah 1 dari 2')).toBeInTheDocument();
    expect(within(dialog).getByText(WS)).toBeInTheDocument();
    expect(within(dialog).getByText(/Workspace di browser ini akan diganti dengan yang kosong/)).toBeInTheDocument();
    const nextBtn = within(dialog).getByRole('button', { name: 'Lanjutkan' });
    const phraseInput = within(dialog).getByLabelText('Ketik RESET WORKSPACE untuk konfirmasi');
    expect(phraseInput).toHaveFocus();
    expect(nextBtn).toBeDisabled();
    await user.type(phraseInput, 'reset workspace');
    expect(nextBtn).toBeDisabled();
    await user.clear(phraseInput);
    await user.type(phraseInput, 'RESET WORKSPACE');
    expect(nextBtn).toBeEnabled();
    expect(backend.initCalls).toBe(0);
    await user.click(within(dialog).getByRole('button', { name: 'Batal' }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(storedWorkspace()).toMatchObject({ id: WS });
    expect(backend.initCalls).toBe(0);
    expect(document.querySelectorAll('.card')).toHaveLength(11);

    dialog = await openReset();
    const phraseInput2 = within(dialog).getByLabelText('Ketik RESET WORKSPACE untuk konfirmasi');
    await user.type(phraseInput2, 'RESET WORKSPACE');
    await user.click(within(dialog).getByRole('button', { name: 'Lanjutkan' }));
    const holdDialog = await screen.findByRole('alertdialog', { name: 'Konfirmasi reset workspace' });
    expect(within(holdDialog).getByText('Langkah 2 dari 2')).toBeInTheDocument();
    expect(within(holdDialog).getByRole('button', { name: 'Tahan untuk reset workspace' })).toBeInTheDocument();
    // Continuing to step 2 must not reset anything until the hold button completes.
    expect(backend.initCalls).toBe(0);
    await user.click(within(holdDialog).getByRole('button', { name: 'Batal' }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(backend.initCalls).toBe(0);
    expect(storedWorkspace()).toMatchObject({ id: WS });
  });

  it('Reset Workspace only resets after holding the Kokonut hold button in step 2', async () => {
    await renderApp();
    backend.initCalls = 0;
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Reset workspace' }));
    const step1 = await screen.findByRole('alertdialog', { name: 'Reset workspace ini?' });
    await user.type(within(step1).getByLabelText('Ketik RESET WORKSPACE untuk konfirmasi'), 'RESET WORKSPACE');
    await user.click(within(step1).getByRole('button', { name: 'Lanjutkan' }));
    const step2 = await screen.findByRole('alertdialog', { name: 'Konfirmasi reset workspace' });
    const holdBtn = within(step2).getByRole('button', { name: 'Tahan untuk reset workspace' });

    fireEvent.keyDown(holdBtn, { key: ' ' });
    await waitFor(() => expect(backend.initCalls).toBe(1), { timeout: 3000 });
    fireEvent.keyUp(holdBtn, { key: ' ' });
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    await waitFor(() => expect(screen.getByText('Workspace baru dibuat')).toBeInTheDocument());
    expect(storedWorkspace()).toMatchObject({ id: WS });
  });

  it('Reset Workspace moves the browser to the new id returned by init and forgets the old one', async () => {
    const user = userEvent.setup();
    await renderApp();
    backend.initCalls = 0;
    const fresh = '99999999-9999-4999-8999-999999999999';
    backend.nextInitId = fresh;
    await user.click(screen.getByRole('button', { name: 'Reset workspace' }));
    const step1 = await screen.findByRole('alertdialog', { name: 'Reset workspace ini?' });
    await user.type(within(step1).getByLabelText('Ketik RESET WORKSPACE untuk konfirmasi'), 'RESET WORKSPACE');
    await user.click(within(step1).getByRole('button', { name: 'Lanjutkan' }));
    const step2 = await screen.findByRole('alertdialog', { name: 'Konfirmasi reset workspace' });
    const holdBtn = within(step2).getByRole('button', { name: 'Tahan untuk reset workspace' });
    fireEvent.keyDown(holdBtn, { key: ' ' });
    await waitFor(() => expect(storedWorkspace()).toMatchObject({ id: fresh }), { timeout: 3000 });
    fireEvent.keyUp(holdBtn, { key: ' ' });
    expect(storedWorkspace().id).not.toBe(WS);
    expect(backend.lastWorkspace).toBe(fresh);
  });
});
