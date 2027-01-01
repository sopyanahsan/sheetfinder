import { describe, expect, it } from 'vitest';
import {
  activeFilterCount,
  applyDropdowns,
  applySearch,
  applyTab,
  buildJobStyles,
  compareFrequent,
  compareLastOpened,
  completenessOf,
  criteriaOf,
  fitTags,
  kpisFor,
  matchesQuery,
  readinessOf,
  sanitizeFilters,
  selectRows,
  shortLocation,
  sortItems,
  summarize,
  tabCountsOf,
  viewDataset,
} from '../src/lib/selectors';
import { avgLabel, formatDate, formatDateLong, jobInitials, relTime } from '../src/lib/format';
import type { FilterState, SpreadsheetItem, TabId, ViewId } from '../src/lib/types';
import { EMPTY_FILTERS, FIXTURE, NOW } from './fixtures';

const filters = (over: Partial<FilterState> = {}): FilterState => ({ ...EMPTY_FILTERS, ...over });
const byId = (id: number): SpreadsheetItem => FIXTURE.find((it) => it.id === id)!;

function select(over: Partial<{ view: ViewId; tab: TabId; filters: FilterState; sort: 'last_opened' | 'name' | 'job' | 'created'; items: SpreadsheetItem[] }> = {}) {
  return selectRows({
    items: over.items ?? FIXTURE,
    view: over.view ?? 'all',
    tab: over.tab ?? 'all',
    filters: over.filters ?? EMPTY_FILTERS,
    sort: over.sort ?? 'last_opened',
  });
}

describe('completeness & criteria (FR-02)', () => {
  it('evaluates the five criteria in order', () => {
    const c3 = criteriaOf(byId(3)); // no tags
    expect(c3.map((s) => [s.key, s.state])).toEqual([
      ['name', 'done'], ['job', 'done'], ['location', 'done'], ['tag', 'todo'], ['todos', 'done'],
    ]);
    expect(completenessOf(byId(3))).toMatchObject({ done: 4, hasError: false, hint: 'Lengkapi: Tag.', countText: '4/5 lengkap', countColor: '#FFD24D' });

    // Missing local file → location step is an error (red), not merely todo.
    const c10 = completenessOf(byId(10));
    expect(c10).toMatchObject({ done: 4, hasError: true, hint: 'Lengkapi: Lokasi.', countColor: '#FF8A94' });
    expect(c10.steps.find((s) => s.key === 'location')?.state).toBe('error');

    const c11 = completenessOf(byId(11));
    expect(c11.done).toBe(3);
    expect(c11.hint).toBe('Lengkapi: Lokasi, Todolist.');

    const full = completenessOf(byId(1));
    expect(full).toMatchObject({ done: 5, hint: 'Semua kriteria terpenuhi', countColor: '#B4FF29' });

    // A link is valid even when the URL is weird, as long as it parses as http(s).
    const link = { ...byId(2), locationStatus: 'unchecked' as const, todos: [] };
    expect(completenessOf(link).hasError).toBe(false);
    expect(completenessOf({ ...link, locationPath: 'ftp://docs.google.com/x' }).hint).toBe('Lengkapi: Lokasi, Todolist.');
  });
});

describe('view datasets, tabs and counts (FR-03)', () => {
  it('all view: 11 entries, priority counts 1/2/6/2, 91% readiness', () => {
    const sel = select();
    expect(sel.rows).toHaveLength(11);
    expect(sel.tabCounts).toEqual({ all: 11, urgent: 1, penting: 2, biasa: 6, nanti: 2 });
    const summary = summarize('all', sel.rows, buildJobStyles(FIXTURE));
    expect(summary).toMatchObject({ n: 11, pct: 91, healthy: 9, missing: 2, unchecked: 0, openSum: 26, otherJobs: 2 });
    expect(summary.mini).toEqual({ local: 7, link: 4, missing: 2 });
    expect(summary.badge).toEqual({ label: 'Sehat', color: '#B4FF29' });
    expect(summary.ringColor).toBe('#B4FF29');
    expect(summary.kpis).toEqual([
      { label: 'Total Spreadsheet', value: 11, job: 'Administrasi HR' },
      { label: 'File Cloud', value: 7, job: 'Administrasi HR' },
      { label: 'Link Online', value: 4, job: 'Anggaran 2027' },
    ]);
  });

  it('cloud view: only storage links (Drive/OneDrive), KPIs Total Cloud / Google Drive / Cloud Lainnya', () => {
    const sel = select({ view: 'cloud' });
    // Fixture: only id 8 (OneDrive) is a cloud storage link; Sheets links stay out of Cloud.
    expect(sel.rows.map((it) => it.id)).toEqual([8]);
    expect(sel.tabCounts).toEqual({ all: 1, urgent: 0, penting: 0, biasa: 1, nanti: 0 });
    const summary = summarize('cloud', sel.rows, buildJobStyles(FIXTURE));
    expect(summary).toMatchObject({ n: 1, pct: 100, badge: { label: 'Sehat' } });
    expect(summary.kpis).toEqual([
      { label: 'Total Cloud', value: 1, job: 'Produksi & HPP' },
      { label: 'Google Drive', value: 0 },
      { label: 'Cloud Lainnya', value: 1, job: 'Produksi & HPP' },
    ]);
  });

  it('link view: 4 entries, readiness 95%, KPIs Total Link / Google Sheets / Link Lainnya', () => {
    const sel = select({ view: 'link' });
    expect(sel.rows).toHaveLength(4);
    expect(sel.tabCounts).toEqual({ all: 4, urgent: 0, penting: 2, biasa: 2, nanti: 0 });
    const summary = summarize('link', sel.rows, buildJobStyles(FIXTURE));
    expect(summary).toMatchObject({ n: 4, pct: 95, badge: { label: 'Sehat' } });
    expect(summary.kpis).toEqual([
      { label: 'Total Link', value: 4, job: 'Anggaran 2027' },
      { label: 'Google Sheets', value: 3, job: 'Anggaran 2027' },
      { label: 'Link Lainnya', value: 1, job: 'Produksi & HPP' },
    ]);
  });

  it('frequent view: only opened entries, max 10, sorted by openCount then recency', () => {
    const sel = select({ view: 'frequent' });
    expect(sel.rows.map((it) => it.id)).toEqual([1, 2, 7, 5, 3, 6, 4, 8, 9]);
    expect(sel.rows.every((it) => it.openCount > 0)).toBe(true);
    expect(sel.tabCounts).toEqual({ all: 9, urgent: 1, penting: 2, biasa: 6, nanti: 0 });
    const summary = summarize('frequent', sel.rows, buildJobStyles(FIXTURE));
    expect(summary).toMatchObject({ n: 9, pct: 96, openSum: 26, badge: { label: 'Sehat' } });
    expect(summary.kpis).toEqual([
      { label: 'Ditampilkan (maks 10)', value: 9, job: 'Administrasi HR' },
      { label: 'Total Dibuka', value: 26, job: 'Administrasi HR' },
      { label: 'Rata-rata Dibuka', value: '2,9×', job: 'Administrasi HR' },
    ]);

    // Explicit sort selection never overrides the frequent ordering.
    expect(select({ view: 'frequent', sort: 'name' }).rows.map((it) => it.id)).toEqual([1, 2, 7, 5, 3, 6, 4, 8, 9]);

    // More than 10 opened entries → cut at 10 after sorting.
    const many: SpreadsheetItem[] = Array.from({ length: 13 }, (_, i) => ({
      ...byId(1), id: 100 + i, name: `Entry ${String(i).padStart(2, '0')}`, openCount: 20 - i, lastOpenedAt: byId(1).lastOpenedAt,
    }));
    expect(viewDataset(many, 'frequent')).toHaveLength(10);
    expect(viewDataset(many, 'frequent').map((it) => it.openCount)).toEqual([20, 19, 18, 17, 16, 15, 14, 13, 12, 11]);
  });

  it('link and cloud views differ: Cloud keeps only Drive/OneDrive/SharePoint/Dropbox storage links', () => {
    const withMore: SpreadsheetItem[] = [
      ...FIXTURE,
      { ...byId(2), id: 200, name: 'Link Umum', locationPath: 'https://example.com/sheet-publik', fileExt: 'link' },
      { ...byId(2), id: 201, name: 'Drive File', locationPath: 'https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWxYz012345/view', fileExt: 'link' },
      { ...byId(2), id: 202, name: 'Google Form', locationPath: 'https://forms.gle/AbCdEf123456', fileExt: 'link' },
      { ...byId(2), id: 203, name: 'Cognito Form', locationPath: 'https://www.cognitoforms.com/MyOrg/MyForm', fileExt: 'link' },
    ];
    // Link view keeps every link (Sheets, Drive, OneDrive, generic, forms).
    expect(viewDataset(withMore, 'link').map((it) => it.id).sort((a, b) => a - b)).toEqual([2, 4, 6, 8, 200, 201, 202, 203]);
    // Cloud view only has OneDrive (8) and Drive (201): Sheets 2/4/6, generic, forms are excluded.
    expect(viewDataset(withMore, 'cloud').map((it) => it.id).sort((a, b) => a - b)).toEqual([8, 201]);
    expect(viewDataset(FIXTURE, 'all')).toHaveLength(11);
    const cloudSummary = summarize('cloud', viewDataset(withMore, 'cloud'), buildJobStyles(FIXTURE));
    expect(cloudSummary.kpis).toEqual([
      { label: 'Total Cloud', value: 2, job: 'Anggaran 2027' },
      { label: 'Google Drive', value: 1, job: 'Anggaran 2027' },
      { label: 'Cloud Lainnya', value: 1, job: 'Produksi & HPP' },
    ]);
    const linkSummary = summarize('link', viewDataset(withMore, 'link'), buildJobStyles(FIXTURE));
    expect(linkSummary.kpis.map((k) => [k.label, k.value])).toEqual([
      ['Total Link', 8],
      ['Google Sheets', 3],
      ['Link Lainnya', 5],
    ]);
  });

  it('priority counts are computed after search and dropdowns, before the notch filter', () => {
    // Search "hr" -> 3 entries (2 biasa, 1 nanti) regardless of active priority filter.
    const f = filters({ query: 'hr' });
    const hrCounts = { all: 3, urgent: 0, penting: 0, biasa: 2, nanti: 1 };
    expect(select({ filters: f }).tabCounts).toEqual(hrCounts);
    expect(select({ filters: f, tab: 'biasa' }).rows.map((it) => it.id)).toEqual([6, 7]);
    expect(select({ filters: f, tab: 'nanti' }).rows.map((it) => it.id)).toEqual([10]);
    expect(select({ filters: f, tab: 'nanti' }).tabCounts).toEqual(hrCounts);

    const f2 = filters({ job: 'Administrasi HR', tag: 'hr' });
    expect(select({ filters: f2 }).tabCounts).toEqual(hrCounts);

    const f3 = filters({ status: 'missing' });
    expect(select({ filters: f3 }).rows.map((it) => it.id)).toEqual([10, 11]);
    expect(select({ filters: f3 }).tabCounts).toEqual({ all: 2, urgent: 0, penting: 0, biasa: 0, nanti: 2 });
    expect(select({ filters: f3, tab: 'biasa' }).rows).toEqual([]);
    // Even when the active priority filter hides everything, counts still describe the pre-filter dataset.
    expect(select({ filters: f3, tab: 'biasa' }).tabCounts).toEqual({ all: 2, urgent: 0, penting: 0, biasa: 0, nanti: 2 });
  });

  it('applies search to name, job, tags, todo texts and location with AND semantics', () => {
    expect(matchesQuery(byId(1), 'rekap q4')).toBe(true);
    expect(matchesQuery(byId(1), 'meeting')).toBe(true); // todo text
    expect(matchesQuery(byId(1), 'penjualan final')).toBe(true); // tag + name/job
    expect(matchesQuery(byId(1), 'docs.google.com')).toBe(false);
    expect(matchesQuery(byId(2), 'docs.google.com')).toBe(true); // location
    expect(matchesQuery(byId(2), 'anggaran 2027')).toBe(true);
    expect(matchesQuery(byId(2), 'anggaran 2028')).toBe(false);
    expect(matchesQuery(byId(2), '   ')).toBe(true);
    expect(applySearch(FIXTURE, 'STOK').map((it) => it.id)).toEqual([9, 11]);
  });

  it('filters by job, status and tag independently', () => {
    expect(applyDropdowns(FIXTURE, { job: 'Manajemen Stok', status: '', tag: '' }).map((it) => it.id)).toEqual([9, 11]);
    expect(applyDropdowns(FIXTURE, { job: '', status: 'missing', tag: '' }).map((it) => it.id)).toEqual([10, 11]);
    expect(applyDropdowns(FIXTURE, { job: '', status: 'link', tag: 'hr' }).map((it) => it.id)).toEqual([6]);
    expect(applyDropdowns(FIXTURE, { job: '', status: 'ok', tag: 'hr' }).map((it) => it.id)).toEqual([7]);
    expect(applyDropdowns(FIXTURE, { job: 'Anggaran 2027', status: 'link', tag: 'capex' }).map((it) => it.id)).toEqual([4]);
    expect(applyTab(FIXTURE, 'all')).toHaveLength(11);
    expect(applyTab(FIXTURE, 'urgent').map((it) => it.id)).toEqual([1]);
    expect(applyTab(FIXTURE, 'penting').map((it) => it.id)).toEqual([2, 4]);
    expect(applyTab(FIXTURE, 'biasa').map((it) => it.id)).toEqual([3, 5, 6, 7, 8, 9]);
    expect(applyTab(FIXTURE, 'nanti').map((it) => it.id)).toEqual([10, 11]);
  });

  it('counts only search, job, status and tag as active filters', () => {
    expect(activeFilterCount(EMPTY_FILTERS)).toBe(0);
    expect(activeFilterCount(filters({ query: '   ' }))).toBe(0);
    expect(activeFilterCount(filters({ query: 'rekap' }))).toBe(1);
    expect(activeFilterCount(filters({ query: 'rekap', job: 'Anggaran 2027' }))).toBe(2);
    expect(activeFilterCount(filters({ job: 'x', status: 'missing', tag: 'hr' }))).toBe(3);
    expect(activeFilterCount(filters({ query: 'x', job: 'x', status: 'missing', tag: 'hr' }))).toBe(4);
    // Priority filter and sort are deliberately not part of the count.
    expect(select({ tab: 'nanti', sort: 'name' }).activeFilters).toBe(0);
  });
});

describe('sorting (FR-05)', () => {
  it('default sort: last opened desc, never-opened last, then name A–Z', () => {
    expect(select().rows.map((it) => it.id)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
    expect(sortItems(FIXTURE, 'last_opened', 'all').map((it) => it.id)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);

    const a: SpreadsheetItem = { ...byId(1), id: 1, name: 'Beta', lastOpenedAt: null };
    const b: SpreadsheetItem = { ...byId(1), id: 2, name: 'Alpha', lastOpenedAt: null };
    const c: SpreadsheetItem = { ...byId(1), id: 3, name: 'Zeta', lastOpenedAt: byId(5).lastOpenedAt };
    expect([a, b, c].sort(compareLastOpened).map((it) => it.name)).toEqual(['Zeta', 'Alpha', 'Beta']);
  });

  it('name A–Z, job A–Z then name, and newest added first', () => {
    const byName = sortItems(FIXTURE, 'name', 'all').map((it) => it.name);
    expect(byName[0]).toBe('Absensi Karyawan Desember');
    expect(byName.at(-1)).toBe('Target vs Realisasi');
    expect(byName).toEqual([...byName].sort((x, y) => x.localeCompare(y, 'id', { sensitivity: 'base' })));

    const byJob = sortItems(FIXTURE, 'job', 'all');
    expect(byJob.slice(0, 3).map((it) => it.name)).toEqual(['Absensi Karyawan Desember', 'Checklist Onboarding', 'Rekap Lembur November']);
    expect(byJob.slice(3, 5).map((it) => it.name)).toEqual(['Anggaran Operasional 2027', 'Rencana Capex 2027']);
    expect(byJob.at(-1)!.job).toBe('Reimbursement');

    const newest = sortItems(FIXTURE, 'created', 'all');
    expect(newest.slice(0, 2).map((it) => it.name)).toEqual(['Absensi Karyawan Desember', 'Rekap Penjualan Q4']);
    expect(newest.at(-1)!.name).toBe('Stok Opname Oktober');
    // Any sort id passed while the frequent view is active still yields the frequent ordering
    // (viewDataset picks the opened entries first, sortItems then applies the frequent comparator).
    expect(sortItems(viewDataset(FIXTURE, 'frequent'), 'name', 'frequent').map((it) => it.id)).toEqual([1, 2, 7, 5, 3, 6, 4, 8, 9]);
    expect(sortItems(viewDataset(FIXTURE, 'frequent'), 'created', 'frequent').map((it) => it.id)).toEqual([1, 2, 7, 5, 3, 6, 4, 8, 9]);
  });

  it('frequent comparator: openCount desc, then last opened, then name', () => {
    const rows = [...FIXTURE].filter((it) => it.openCount > 0).sort(compareFrequent);
    expect(rows.map((it) => it.id)).toEqual([1, 2, 7, 5, 3, 6, 4, 8, 9]);
    const tieA = { ...byId(3), id: 1, name: 'Beta', openCount: 2 };
    const tieB = { ...byId(3), id: 2, name: 'Alpha', openCount: 2 };
    expect([tieB, tieA].sort(compareFrequent).map((it) => it.name)).toEqual(['Alpha', 'Beta']);
  });
});

describe('empty states', () => {
  it('distinguishes an empty database, an empty view and an empty filter result', () => {
    const noItems = select({ items: [] });
    expect(noItems.isEmpty).toBe(true);
    expect(noItems.emptyKind).toBe('database');

    const localOnly = FIXTURE.filter((it) => it.sourceType === 'local');
    expect(select({ items: localOnly, view: 'link' }).emptyKind).toBe('view');
    expect(select({ items: localOnly, view: 'cloud' }).emptyKind).toBe('view');
    const sheetsOnly = FIXTURE.filter((it) => it.id === 2 || it.id === 4 || it.id === 6);
    expect(select({ items: sheetsOnly, view: 'cloud' }).emptyKind).toBe('view');
    const genericOnly: SpreadsheetItem[] = [
      { ...byId(2), id: 200, locationPath: 'https://example.com/sheet-publik', fileExt: 'link' },
    ];
    expect(select({ items: genericOnly, view: 'cloud' }).emptyKind).toBe('view');
    expect(select({ items: genericOnly, view: 'link' }).rows).toHaveLength(1);

    const noFilterMatch = select({ filters: filters({ query: 'tidak-ada-yang-cocok' }) });
    expect(noFilterMatch.isEmpty).toBe(true);
    expect(noFilterMatch.emptyKind).toBe('filter');
    expect(noFilterMatch.rows).toEqual([]);
    expect(noFilterMatch.tabCounts).toEqual({ all: 0, urgent: 0, penting: 0, biasa: 0, nanti: 0 });
    expect(noFilterMatch.activeFilters).toBe(1);

    // Non-matching dropdown is a filter-empty state too.
    const jobMismatch = select({ filters: filters({ job: 'Anggaran 2027', tag: 'hr' }) });
    expect(jobMismatch.emptyKind).toBe('filter');

    // Active priority filter hides everything while base has data → filter state (with reset offered).
    const hiddenByTab = select({ filters: filters({ status: 'missing' }), tab: 'biasa' });
    expect(hiddenByTab.isEmpty).toBe(true);
    expect(hiddenByTab.emptyKind).toBe('filter');
  });

  it('sanitizes job/tag filters that no longer exist after a mutation', () => {
    const items = FIXTURE.filter((it) => it.id !== 10);
    const stale = filters({ job: 'Pekerjaan Hilang', tag: 'tidak-ada', query: 'x', status: 'ok' });
    const res = sanitizeFilters(stale, items, ['Administrasi HR']);
    expect(res.changed).toBe(true);
    expect(res.filters).toEqual({ query: 'x', job: '', status: 'ok', tag: '' });

    const stillThere = sanitizeFilters(filters({ job: 'Manajemen Stok', tag: 'arsip' }), items, []);
    expect(stillThere.changed).toBe(false);
    expect(stillThere.filters).toEqual({ query: '', job: 'Manajemen Stok', status: '', tag: 'arsip' });

    // Meta jobs remain valid even when the current items list has no matching entry (e.g. link view).
    const fromMeta = sanitizeFilters(filters({ job: 'Administrasi HR' }), items.filter((it) => it.sourceType === 'link'), ['Administrasi HR']);
    expect(fromMeta.changed).toBe(false);
  });
});

describe('readiness thresholds and summary details', () => {
  it('maps percentages to lime / amber / red at 80 and 50', () => {
    expect(readinessOf(40, 10)).toEqual({ pct: 80, ringColor: '#B4FF29', badge: { label: 'Sehat', color: '#B4FF29' } });
    expect(readinessOf(39, 10)).toEqual({ pct: 78, ringColor: '#FFD24D', badge: { label: 'Perlu perhatian', color: '#FFD24D' } });
    expect(readinessOf(25, 10)).toEqual({ pct: 50, ringColor: '#FFD24D', badge: { label: 'Perlu perhatian', color: '#FFD24D' } });
    expect(readinessOf(24, 10)).toEqual({ pct: 48, ringColor: '#FF4D5E', badge: { label: 'Kritis', color: '#FF4D5E' } });
    expect(readinessOf(0, 10)).toEqual({ pct: 0, ringColor: '#FF4D5E', badge: { label: 'Kritis', color: '#FF4D5E' } });
    expect(readinessOf(0, 0)).toEqual({ pct: 0, ringColor: '#FF4D5E', badge: { label: 'Belum ada data', color: '#9CA3AF' } });
    // round(Σ done / (5×N) × 100): 43/45 = 95.55 → 96, not truncated.
    expect(readinessOf(43, 9).pct).toBe(96);
    expect(readinessOf(34, 9).pct).toBe(76);
  });

  it('builds job bars, chips and stable job colors from the filtered dataset', () => {
    const styles = buildJobStyles(FIXTURE);
    expect(Object.keys(styles)).toEqual(['Administrasi HR', 'Anggaran 2027', 'Laporan Penjualan Q4', 'Manajemen Stok', 'Produksi & HPP', 'Reimbursement']);
    expect(styles['Administrasi HR']).toEqual({ color: '#B4FF29', initials: 'AH' });
    expect(styles['Anggaran 2027'].color).toBe('#7CC4FF');
    expect(styles['Manajemen Stok'].initials).toBe('MS');

    const summary = summarize('all', FIXTURE, styles);
    expect(summary.jobs).toEqual([
      ['Administrasi HR', 3],
      ['Anggaran 2027', 2],
      ['Laporan Penjualan Q4', 2],
      ['Manajemen Stok', 2],
      ['Produksi & HPP', 1],
      ['Reimbursement', 1],
    ]);
    expect(summary.bars).toEqual([
      { label: 'Administrasi HR', count: 3, pct: 100 },
      { label: 'Anggaran 2027', count: 2, pct: 67 },
      { label: 'Laporan Penjualan Q4', count: 2, pct: 67 },
    ]);
    expect(summary.chips.map((c) => c.job)).toEqual(['Administrasi HR', 'Anggaran 2027', 'Laporan Penjualan Q4', 'Manajemen Stok']);
    expect(summary.chips[3]).toEqual({ job: 'Manajemen Stok', color: '#FFD24D', initials: 'MS' });
    expect(summary.otherJobs).toBe(2);

    const empty = summarize('all', [], {});
    expect(empty).toMatchObject({ n: 0, pct: 0, otherJobs: 0, openSum: 0 });
    expect(empty.bars).toEqual([
      { label: '—', count: 0, pct: 0 }, { label: '—', count: 0, pct: 0 }, { label: '—', count: 0, pct: 0 },
    ]);
    expect(empty.badge.label).toBe('Belum ada data');
    expect(empty.kpis).toEqual([
      { label: 'Total Spreadsheet', value: 0 }, { label: 'File Cloud', value: 0 }, { label: 'Link Online', value: 0 },
    ]);
    expect(tabCountsOf([])).toEqual({ all: 0, urgent: 0, penting: 0, biasa: 0, nanti: 0 });
  });

  it('kpisFor handles unchecked local files explicitly and counts cloud families', () => {
    const withUnchecked: SpreadsheetItem[] = FIXTURE.map((it) => (it.id === 3 ? { ...it, locationStatus: 'unchecked' as const } : it));
    const summary = summarize('all', withUnchecked, buildJobStyles(FIXTURE));
    expect(summary).toMatchObject({ healthy: 8, missing: 2, unchecked: 1 });
    expect(tabCountsOf(withUnchecked)).toEqual({ all: 11, urgent: 1, penting: 2, biasa: 6, nanti: 2 });
    const links = withUnchecked.filter((it) => it.sourceType === 'link');
    expect(kpisFor('link', links, { healthy: 4, missing: 0, unchecked: 0 }))
      .toEqual([{ label: 'Total Link', value: 4 }, { label: 'Google Sheets', value: 3 }, { label: 'Link Lainnya', value: 1 }]);
    const cloudLinks = viewDataset(links, 'cloud');
    expect(cloudLinks).toHaveLength(1);
    expect(kpisFor('cloud', cloudLinks, { healthy: 1, missing: 0, unchecked: 0 }))
      .toEqual([{ label: 'Total Cloud', value: 1 }, { label: 'Google Drive', value: 0 }, { label: 'Cloud Lainnya', value: 1 }]);
  });
});

describe('display helpers', () => {
  it('shortens locations for previews', () => {
    expect(shortLocation(byId(1))).toBe('…\\Penjualan\\rekap-penjualan-q4.xlsx');
    expect(shortLocation(byId(10))).toBe('…\\HR\\rekap-lembur-november.xlsx');
    expect(shortLocation(byId(11))).toBe('D:\\Arsip\\Stok\\stok-gudang-2025.xlsx');
    expect(shortLocation(byId(2))).toBe('docs.google.com/spreadsheets/d/1aBcDe…2027/edit');
    expect(shortLocation(byId(8))).toBe('onedrive.live.com/…/produksi-bulanan.xlsx');
    expect(shortLocation({ sourceType: 'link', locationPath: 'https://example.com/sheet' })).toBe('example.com/sheet');
    // Other user folders are not stripped — only the known Documents\Kerja prefix is shortened.
    expect(shortLocation({ sourceType: 'local', locationPath: 'C:\\Users\\budi\\Documents\\Kerja\\x.xlsx' })).toBe('…\\x.xlsx');
    expect(shortLocation({ sourceType: 'local', locationPath: 'C:\\Users\\budi\\Documents\\Lain\\x.xlsx' })).toBe('C:\\Users\\budi\\Documents\\Lain\\x.xlsx');
  });

  it('formats relative times in Indonesian and falls back to "Belum pernah dibuka"', () => {
    expect(relTime(null, NOW)).toBe('Belum pernah dibuka');
    expect(relTime(new Date(NOW - 20_000).toISOString(), NOW)).toBe('Baru saja');
    expect(relTime(new Date(NOW - 5 * 60_000).toISOString(), NOW)).toBe('5 menit lalu');
    expect(relTime(byId(1).lastOpenedAt, NOW)).toBe('2 jam lalu');
    expect(relTime(byId(2).lastOpenedAt, NOW)).toBe('Kemarin');
    expect(relTime(byId(4).lastOpenedAt, NOW)).toBe('4 hari lalu');
    expect(relTime(byId(7).lastOpenedAt, NOW)).toBe('2 minggu lalu');
    expect(relTime(new Date(NOW - 40 * 86_400_000).toISOString(), NOW)).toBe('1 bulan lalu');
    expect(relTime(new Date(NOW - 100 * 86_400_000).toISOString(), NOW)).toBe('3 bulan lalu');
    expect(relTime(new Date(NOW - 800 * 86_400_000).toISOString(), NOW)).toBe('2 tahun lalu');
    // Future timestamps never show negative durations.
    expect(relTime(new Date(NOW + 60_000).toISOString(), NOW)).toBe('Baru saja');
  });

  it('formats averages, dates, initials and fixed Indonesian month names', () => {
    expect(avgLabel(26, 9)).toBe('2,9×');
    expect(avgLabel(26, 0)).toBe('0×');
    expect(avgLabel(10, 5)).toBe('2×');
    expect(avgLabel(8, 3)).toBe('2,7×');
    expect(avgLabel(29, 10)).toBe('2,9×');
    expect(formatDate(byId(1).createdAt)).toBe('1 Des 2026');
    expect(formatDateLong(byId(1).createdAt)).toBe('1 Desember 2026');
    expect(formatDate(null)).toBe('—');
    expect(jobInitials('Administrasi HR')).toBe('AH');
    expect(jobInitials('Anggaran 2027')).toBe('A2');
    expect(jobInitials('Reimbursement')).toBe('RE');
    expect(jobInitials('  ')).toBe('—');
  });

  it('fitTags shows only chips that fit and reports the overflow count', () => {
    const widthOf = (t: string) => t.length * 6 + 8;
    // 3 tags, 130px room: reserve 26px for "+N" → 104px available. penjualan (62) + q4 (24) fit,
    // final (+42 = 128) does not → "+1" tail.
    const r1 = fitTags(['penjualan', 'q4', 'final'], { maxChips: 3, widthOf, maxWidth: 130 });
    expect(r1.shown.map((s) => s.tag)).toEqual(['penjualan', 'q4']);
    expect(r1.more).toBe(1);

    const r2 = fitTags(['penjualan', 'q4', 'final'], { maxChips: 3, widthOf, maxWidth: 400 });
    expect(r2.shown.map((s) => s.tag)).toEqual(['penjualan', 'q4', 'final']);
    expect(r2.more).toBe(0);

    // Always shows at least one chip, clamped to available width.
    const r3 = fitTags(['tag-yang-sangat-panjang-sekali'], { maxChips: 3, widthOf, maxWidth: 60 });
    expect(r3.shown).toHaveLength(1);
    expect(r3.shown[0].width).toBeLessThanOrEqual(60);
    expect(r3.more).toBe(0);

    expect(fitTags([], { maxChips: 3, widthOf, maxWidth: 196 })).toEqual({ shown: [], more: 0 });

    const r4 = fitTags(['a', 'b', 'c', 'd', 'e'], { maxChips: 2, widthOf: () => 10, maxWidth: 196 });
    expect(r4.shown.map((s) => s.tag)).toEqual(['a', 'b']);
    expect(r4.more).toBe(3);
  });
});
