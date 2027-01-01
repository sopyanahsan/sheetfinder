// Pure selectors: filtering, sorting, tab counts, per-view KPI strip and readiness summary.
// Every number shown in the UI comes from these functions so the tests can pin them down.
import type { CriteriaStep, FilterState, LocationStatus, SortId, SpreadsheetItem, TabId, ViewId } from './types';
import { JOB_PALETTE, STATUS } from './constants';
import { avgLabel, jobInitials } from './format';
import { detectLinkKind, isCloudLink } from './link';

/** Cloud-storage families used by the Cloud view KPIs (only storage kinds reach this view). */
export function cloudFamilyOf(url: string): 'google' | 'other' | null {
  const kind = detectLinkKind(url);
  if (kind === 'gdrive') return 'google';
  if (kind === 'onedrive' || kind === 'sharepoint' || kind === 'dropbox') return 'other';
  return null;
}

export const CRITERIA_LABELS: Record<CriteriaStep['key'], string> = {
  name: 'Nama',
  job: 'Pekerjaan',
  location: 'Lokasi',
  tag: 'Tag',
  todos: 'Todolist',
};

export function isValidHttpUrl(value: string): boolean {
  try {
    const u = new URL(value);
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}

/** The five completeness criteria (PRD FR-02): Nama, Pekerjaan, Lokasi, Tag, Todolist. */
export function criteriaOf(item: SpreadsheetItem): CriteriaStep[] {
  const locationOk = item.sourceType === 'link'
    ? isValidHttpUrl(item.locationPath)
    : item.locationStatus === 'ok';
  const locationState: CriteriaStep['state'] = locationOk
    ? 'done'
    : item.sourceType === 'local' && item.locationStatus === 'missing'
      ? 'error'
      : 'todo';
  return [
    { key: 'name', label: 'Nama', state: item.name.trim() ? 'done' : 'todo' },
    { key: 'job', label: 'Pekerjaan', state: item.job.trim() ? 'done' : 'todo' },
    { key: 'location', label: 'Lokasi', state: locationState },
    { key: 'tag', label: 'Tag', state: item.tags.length ? 'done' : 'todo' },
    { key: 'todos', label: 'Todolist', state: item.todos.length ? 'done' : 'todo' },
  ];
}

export interface CompletenessInfo {
  steps: CriteriaStep[];
  done: number;
  hasError: boolean;
  hint: string;
  countText: string;
  countColor: string;
  hintColor: string;
}

export function completenessOf(item: SpreadsheetItem): CompletenessInfo {
  const steps = criteriaOf(item);
  const done = steps.filter((s) => s.state === 'done').length;
  const missing = steps.filter((s) => s.state !== 'done').map((s) => s.label);
  const hasError = steps.some((s) => s.state === 'error');
  const hint = done < 5 ? `Lengkapi: ${missing.join(', ')}.` : 'Semua kriteria terpenuhi';
  return {
    steps,
    done,
    hasError,
    hint,
    countText: `${done}/5 lengkap`,
    countColor: done === 5 ? '#B4FF29' : hasError ? '#FF8A94' : '#FFD24D',
    hintColor: done === 5 ? '#8A93A0' : hasError ? '#FF8A94' : '#FFD24D',
  };
}

/** Short, display-safe location for preview cards/rows. Full value stays on the item. */
export function shortLocation(item: Pick<SpreadsheetItem, 'sourceType' | 'locationPath'>): string {
  const location = item.locationPath;
  if (item.sourceType === 'local') {
    const stripped = location.replace(/^[A-Za-z]:\\Users\\[^\\]+\\Documents\\Kerja\\/i, '…\\');
    return stripped;
  }
  const gs = location.match(/^https?:\/\/docs\.google\.com\/spreadsheets\/d\/([^/]+)/i);
  if (gs) {
    const id = gs[1];
    return `docs.google.com/spreadsheets/d/${id.slice(0, 6)}…${id.slice(-4)}/edit`;
  }
  const noProto = location.replace(/^https?:\/\//i, '');
  if (noProto.length > 46) {
    const parts = noProto.split('/');
    return `${parts[0]}/…/${parts[parts.length - 1]}`;
  }
  return noProto;
}

export interface JobStyle {
  color: string;
  initials: string;
}

/** Stable job → color/initials map across the whole collection (sorted A–Z like the design). */
export function buildJobStyles(items: Pick<SpreadsheetItem, 'job'>[]): Record<string, JobStyle> {
  const jobs = [...new Set(items.map((it) => it.job))].sort((a, b) => a.localeCompare(b, 'id'));
  const out: Record<string, JobStyle> = {};
  jobs.forEach((job, i) => {
    out[job] = { color: JOB_PALETTE[i % JOB_PALETTE.length], initials: jobInitials(job) };
  });
  return out;
}

// ---------------------------------------------------------------- sorting
const time = (iso: string | null): number => (iso ? Date.parse(iso) || 0 : 0);

const nameAsc = (a: SpreadsheetItem, b: SpreadsheetItem): number =>
  a.name.localeCompare(b.name, 'id', { sensitivity: 'base' }) || a.id - b.id;

/** Terakhir dibuka: newest first, never-opened last, ties by name A–Z. */
export function compareLastOpened(a: SpreadsheetItem, b: SpreadsheetItem): number {
  const ta = a.lastOpenedAt ? time(a.lastOpenedAt) : -Infinity;
  const tb = b.lastOpenedAt ? time(b.lastOpenedAt) : -Infinity;
  if (ta !== tb) return tb > ta ? 1 : -1;
  return nameAsc(a, b);
}

/** Sering Dibuka: openCount desc, then most recently opened, then name. */
export function compareFrequent(a: SpreadsheetItem, b: SpreadsheetItem): number {
  if (a.openCount !== b.openCount) return b.openCount - a.openCount;
  return compareLastOpened(a, b);
}

export function sortDefault(items: SpreadsheetItem[]): SpreadsheetItem[] {
  return [...items].sort(compareLastOpened);
}

export function sortItems(items: SpreadsheetItem[], sort: SortId, view: ViewId): SpreadsheetItem[] {
  if (view === 'frequent') return [...items].sort(compareFrequent);
  switch (sort) {
    case 'name':
      return [...items].sort(nameAsc);
    case 'job':
      return [...items].sort((a, b) => a.job.localeCompare(b.job, 'id', { sensitivity: 'base' }) || nameAsc(a, b));
    case 'created':
      return [...items].sort((a, b) => (time(b.createdAt) - time(a.createdAt)) || nameAsc(a, b));
    case 'last_opened':
    default:
      return sortDefault(items);
  }
}

// ---------------------------------------------------------------- views & filters
/** View dataset before search/dropdown/notch filters (PRD view definitions). */
export function viewDataset(items: SpreadsheetItem[], view: ViewId): SpreadsheetItem[] {
  switch (view) {
    case 'link':
      return items.filter((it) => it.sourceType === 'link');
    case 'cloud':
      return items.filter((it) => it.sourceType === 'link' && isCloudLink(it.locationPath));
    case 'frequent':
      return items
        .filter((it) => it.openCount > 0)
        .sort(compareFrequent)
        .slice(0, 10);
    case 'all':
    default:
      return [...items];
  }
}

export function queryWords(query: string): string[] {
  return query.toLowerCase().trim().split(/\s+/).filter(Boolean);
}

/** AND search over name, job, tags, todo texts and full location (case-insensitive). */
export function matchesQuery(item: SpreadsheetItem, query: string): boolean {
  const words = queryWords(query);
  if (!words.length) return true;
  const hay = [item.name, item.job, item.tags.join(' '), item.todos.map((t) => t.text).join(' '), item.locationPath].join(' ').toLowerCase();
  return words.every((w) => hay.includes(w));
}

export function applySearch(items: SpreadsheetItem[], query: string): SpreadsheetItem[] {
  const words = queryWords(query);
  if (!words.length) return items;
  return items.filter((it) => matchesQuery(it, query));
}

export function applyDropdowns(items: SpreadsheetItem[], filters: Pick<FilterState, 'job' | 'status' | 'tag'>): SpreadsheetItem[] {
  return items.filter((it) => {
    if (filters.job && it.job !== filters.job) return false;
    if (filters.status && it.locationStatus !== filters.status) return false;
    if (filters.tag && !it.tags.includes(filters.tag)) return false;
    return true;
  });
}

export interface TabCounts {
  all: number;
  urgent: number;
  penting: number;
  biasa: number;
  nanti: number;
}

/** Priority filter counts from the dataset after view + search + dropdowns, before the notch filter. */
export function tabCountsOf(items: SpreadsheetItem[]): TabCounts {
  const counts: TabCounts = { all: items.length, urgent: 0, penting: 0, biasa: 0, nanti: 0 };
  for (const it of items) {
    const priority = it.priority ?? 'biasa';
    if (priority === 'urgent' || priority === 'penting' || priority === 'biasa' || priority === 'nanti') {
      counts[priority] += 1;
    }
  }
  return counts;
}

export function applyTab(items: SpreadsheetItem[], tab: TabId): SpreadsheetItem[] {
  if (tab === 'all') return items;
  return items.filter((it) => (it.priority ?? 'biasa') === tab);
}

export function activeFilterCount(filters: FilterState): number {
  return (filters.query.trim() ? 1 : 0) + (filters.job ? 1 : 0) + (filters.status ? 1 : 0) + (filters.tag ? 1 : 0);
}

export type EmptyKind = 'database' | 'view' | 'filter' | null;

export interface SelectionInput {
  items: SpreadsheetItem[];
  view: ViewId;
  tab: TabId;
  filters: FilterState;
  sort: SortId;
}

export interface SelectionResult {
  viewItems: SpreadsheetItem[];
  base: SpreadsheetItem[];
  tabCounts: TabCounts;
  rows: SpreadsheetItem[];
  activeFilters: number;
  isEmpty: boolean;
  emptyKind: EmptyKind;
}

export function selectRows({ items, view, tab, filters, sort }: SelectionInput): SelectionResult {
  const viewItems = viewDataset(items, view);
  const base = applyDropdowns(applySearch(viewItems, filters.query), filters);
  const tabCounts = tabCountsOf(base);
  const afterTab = applyTab(base, tab);
  const rows = sortItems(afterTab, sort, view);
  const activeFilters = activeFilterCount(filters);
  const isEmpty = rows.length === 0;
  let emptyKind: EmptyKind = null;
  if (isEmpty) {
    if (items.length === 0) emptyKind = 'database';
    else if (base.length === 0 && activeFilters === 0) emptyKind = 'view';
    else emptyKind = 'filter';
  }
  return { viewItems, base, tabCounts, rows, activeFilters, isEmpty, emptyKind };
}

/** Resolves the "active tag" / "active job" filters that no longer exist in the data. */
export function sanitizeFilters(
  filters: FilterState,
  items: SpreadsheetItem[],
  metaJobs: string[],
): { filters: FilterState; changed: boolean } {
  const jobs = new Set([...metaJobs, ...items.map((it) => it.job)]);
  const tags = new Set(items.flatMap((it) => it.tags));
  let changed = false;
  const next = { ...filters };
  if (next.job && !jobs.has(next.job)) {
    next.job = '';
    changed = true;
  }
  if (next.tag && !tags.has(next.tag)) {
    next.tag = '';
    changed = true;
  }
  return { filters: next, changed };
}

// ---------------------------------------------------------------- KPI + readiness summary
export interface KpiItem {
  label: string;
  value: number | string;
  color?: string;
  /** Job context shown under the value (the dominant job of the entries this KPI counts). */
  job?: string;
}

export interface JobBar {
  label: string;
  count: number;
  pct: number;
}

export interface JobChip extends JobStyle {
  job: string;
}

export interface ReadinessBadge {
  label: string;
  color: string;
}

export interface Summary {
  n: number;
  jobs: [string, number][];
  bars: JobBar[];
  chips: JobChip[];
  otherJobs: number;
  pct: number;
  ringColor: string;
  badge: ReadinessBadge;
  healthy: number;
  missing: number;
  unchecked: number;
  mini: { local: number; link: number; missing: number };
  tabs: TabCounts;
  kpis: KpiItem[];
  openSum: number;
}

export const READINESS_THRESHOLDS = { healthy: 80, attention: 50 } as const;

export function readinessOf(doneTotal: number, n: number): { pct: number; ringColor: string; badge: ReadinessBadge } {
  const pct = n ? Math.round((doneTotal / (5 * n)) * 100) : 0;
  const ringColor = pct >= 80 ? '#B4FF29' : pct >= 50 ? '#FFD24D' : '#FF4D5E';
  let badge: ReadinessBadge;
  if (!n) badge = { label: 'Belum ada data', color: '#9CA3AF' };
  else if (pct >= 80) badge = { label: 'Sehat', color: '#B4FF29' };
  else if (pct >= 50) badge = { label: 'Perlu perhatian', color: '#FFD24D' };
  else badge = { label: 'Kritis', color: '#FF4D5E' };
  return { pct, ringColor, badge };
}

export function kpisFor(view: ViewId, list: SpreadsheetItem[], _info: { healthy: number; missing: number; unchecked: number }): KpiItem[] {
  const n = list.length;
  const count = (fn: (it: SpreadsheetItem) => boolean): number => list.reduce((a, it) => a + (fn(it) ? 1 : 0), 0);
  const openSum = list.reduce((a, it) => a + it.openCount, 0);
  switch (view) {
    case 'link':
      return [
        { label: 'Total Link', value: n },
        { label: 'Google Sheets', value: count((it) => it.sourceType === 'link' && detectLinkKind(it.locationPath) === 'gs') },
        { label: 'Link Lainnya', value: count((it) => it.sourceType === 'link' && detectLinkKind(it.locationPath) !== 'gs') },
      ];
    case 'cloud': {
      const google = count((it) => it.sourceType === 'link' && cloudFamilyOf(it.locationPath) === 'google');
      return [
        { label: 'Total Cloud', value: n },
        { label: 'Google Drive', value: google },
        { label: 'Cloud Lainnya', value: n - google },
      ];
    }
    case 'frequent':
      return [
        { label: 'Ditampilkan (maks 10)', value: n },
        { label: 'Total Dibuka', value: openSum },
        { label: 'Rata-rata Dibuka', value: avgLabel(openSum, n) },
      ];
    case 'all':
    default:
      // Second card is labelled "File Cloud" (was "File Lokal"): same number and job context,
      // counting the catalogued file entries (everything that is not an online link).
      return [
        { label: 'Total Spreadsheet', value: n },
        { label: 'File Cloud', value: count((it) => it.sourceType === 'local') },
        { label: 'Link Online', value: count((it) => it.sourceType === 'link') },
      ];
  }
}

/**
 * Summary for the KPI card + readiness card, always computed from the filtered dataset
 * (view + search + dropdown filters + active notch tab).
 */
export function summarize(view: ViewId, dataset: SpreadsheetItem[], jobStyles: Record<string, JobStyle> = {}): Summary {
  const n = dataset.length;
  const health = { healthy: 0, missing: 0, unchecked: 0 };
  let local = 0;
  let link = 0;
  let openSum = 0;
  let doneTotal = 0;
  const jobMap = new Map<string, number>();
  for (const it of dataset) {
    if (it.locationStatus === 'ok' || it.locationStatus === 'link') health.healthy += 1;
    else if (it.locationStatus === 'missing') health.missing += 1;
    else health.unchecked += 1;
    if (it.sourceType === 'local') local += 1;
    else link += 1;
    openSum += it.openCount;
    doneTotal += completenessOf(it).done;
    jobMap.set(it.job, (jobMap.get(it.job) ?? 0) + 1);
  }

  // Jobs: count desc, name A–Z.
  const jobs = [...jobMap.entries()].sort((a, b) => (b[1] - a[1]) || a[0].localeCompare(b[0], 'id'));
  const maxJob = jobs.length ? jobs[0][1] : 0;
  const bars: JobBar[] = [0, 1, 2].map((i) => {
    const entry = jobs[i];
    if (!entry) return { label: '—', count: 0, pct: 0 };
    return { label: entry[0], count: entry[1], pct: Math.round((entry[1] / maxJob) * 100) };
  });
  const chips: JobChip[] = jobs.slice(0, 4).map(([job]) => ({
    job,
    ...(jobStyles[job] ?? { color: JOB_PALETTE[0], initials: jobInitials(job) }),
  }));
  const otherJobs = Math.max(0, jobs.length - chips.length);
  const readiness = readinessOf(doneTotal, n);
  const tabs = tabCountsOf(dataset);
  // Job context per KPI (the most common job among the entries that KPI counts), so the helper
  // text under each stacked card always describes the number next to it.
  const dominantJob = (list: SpreadsheetItem[]): string | undefined => {
    const counts = new Map<string, number>();
    for (const it of list) counts.set(it.job, (counts.get(it.job) ?? 0) + 1);
    const top = [...counts.entries()].sort((a, b) => (b[1] - a[1]) || a[0].localeCompare(b[0], 'id'))[0];
    return top?.[0];
  };
  const kpiMatches: Array<(it: SpreadsheetItem) => boolean> = view === 'link'
    ? [
        (it) => it.sourceType === 'link',
        (it) => it.sourceType === 'link' && detectLinkKind(it.locationPath) === 'gs',
        (it) => it.sourceType === 'link' && detectLinkKind(it.locationPath) !== 'gs',
      ]
    : view === 'cloud'
      ? [
          () => true,
          (it) => it.sourceType === 'link' && cloudFamilyOf(it.locationPath) === 'google',
          (it) => it.sourceType === 'link' && cloudFamilyOf(it.locationPath) !== 'google',
        ]
      : view === 'frequent'
        ? [() => true, (it) => it.openCount > 0, () => true]
        : [
            () => true,
            (it) => it.sourceType === 'local',
            (it) => it.sourceType === 'link',
          ];
  const kpis = kpisFor(view, dataset, health).map((k, i) => {
    const job = dominantJob(dataset.filter(kpiMatches[i] ?? (() => true)));
    return job ? { ...k, job } : k;
  });

  return {
    n,
    jobs,
    bars,
    chips,
    otherJobs,
    pct: readiness.pct,
    ringColor: readiness.ringColor,
    badge: readiness.badge,
    healthy: health.healthy,
    missing: health.missing,
    unchecked: health.unchecked,
    mini: { local, link, missing: health.missing },
    tabs,
    kpis,
    openSum,
  };
}

export function statusLabel(status: LocationStatus): string {
  return STATUS[status]?.label ?? status;
}

/**
 * Greedy tag fitting so chips never run into the completeness pips area: shows as many of the
 * first `maxChips` tags as fit in `maxWidth` (always at least one, clamped) and reports `more`
 * for the "+N" tail. When more than one tag exists, room for "+N" is reserved up front.
 */
export function fitTags(
  tags: string[],
  opts: { maxChips: number; widthOf: (tag: string) => number; maxWidth: number; gap?: number; reserveMore?: number },
): { shown: { tag: string; width: number }[]; more: number } {
  const { maxChips, widthOf, maxWidth, gap = 4, reserveMore = 22 } = opts;
  const shown: { tag: string; width: number }[] = [];
  if (!tags.length) return { shown, more: 0 };
  const avail = Math.max(24, maxWidth - (tags.length > 1 ? reserveMore + gap : 0));
  let used = 0;
  const limit = Math.min(tags.length, maxChips);
  for (let i = 0; i < limit; i++) {
    const tag = tags[i];
    const raw = widthOf(tag);
    const needed = (shown.length ? gap : 0) + raw;
    if (shown.length > 0 && used + needed > avail) break;
    const width = shown.length === 0 ? Math.min(raw, avail) : raw;
    shown.push({ tag, width });
    used += (shown.length > 1 ? gap : 0) + width;
  }
  return { shown, more: tags.length - shown.length };
}
