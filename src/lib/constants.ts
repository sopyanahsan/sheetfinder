import type { LayoutMode, LocationStatus, Priority, SortId, TabId, ToastKind, ViewId } from './types';

export const C = {
  lime: '#B4FF29',
  limeHover: '#C4FF54',
  dark: '#141718',
  card: '#1C2022',
  cardHover: '#24292C',
  inner: '#181B1C',
  light: '#F4F5F7',
  frameBorder: '#0B0D0F',
  bar: '#2A2F33',
  summary: '#212528',
  white: '#FFFFFF',
  muted: '#9CA3AF',
  soft: '#D1D5DB',
  dim: '#8A93A0',
  ink: '#111415',
  purple: '#C58BFF',
  amber: '#FFD24D',
  red: '#FF4D5E',
} as const;

export interface StatusStyle {
  label: string;
  color: string;
  bgDark: string;
  borderDark: string;
  textOnDark: string;
  liteBg: string;
  liteText: string;
  liteDot: string;
  liteBorder: string;
}

export const STATUS: Record<LocationStatus, StatusStyle> = {
  ok: {
    label: 'Terverifikasi', color: '#B4FF29', textOnDark: '#B4FF29', bgDark: '#B4FF291F', borderDark: '#B4FF2940',
    liteBg: '#EAF7D2', liteText: '#3E6B0E', liteDot: '#7DB81C', liteBorder: '#B4FF2973',
  },
  link: {
    label: 'Link', color: '#C58BFF', textOnDark: '#D3ADFF', bgDark: '#C58BFF1F', borderDark: '#C58BFF40',
    liteBg: '#F0E6FF', liteText: '#6B3FBF', liteDot: '#9B6BE0', liteBorder: '#C58BFF59',
  },
  missing: {
    label: 'File hilang', color: '#FF4D5E', textOnDark: '#FF8A94', bgDark: '#FF4D5E1F', borderDark: '#FF4D5E45',
    liteBg: '#FFE4E6', liteText: '#C0263A', liteDot: '#FF4D5E', liteBorder: '#FF4D5E4D',
  },
  unchecked: {
    label: 'Belum dicek', color: '#FFD24D', textOnDark: '#FFD24D', bgDark: '#FFD24D1F', borderDark: '#FFD24D40',
    liteBg: '#FFF3D1', liteText: '#946200', liteDot: '#E0A100', liteBorder: '#FFD24D66',
  },
};

export const EXT_STYLE: Record<string, { bg: string; text: string }> = {
  XLSX: { bg: '#DCFCE7', text: '#166534' },
  XLS: { bg: '#DCFCE7', text: '#166534' },
  XLSM: { bg: '#DCFCE7', text: '#166534' },
  XLSB: { bg: '#DCFCE7', text: '#166534' },
  CSV: { bg: '#DBEAFE', text: '#1D4ED8' },
  TSV: { bg: '#DBEAFE', text: '#1D4ED8' },
  ODS: { bg: '#DCFCE7', text: '#166534' },
  GS: { bg: '#D7F5E4', text: '#0B7A43' },
  LINK: { bg: '#EDE4FF', text: '#6D3FD1' },
};

export const EXT_FALLBACK = { bg: '#E5E7EB', text: '#374151' };

export function extStyle(ext: string): { bg: string; text: string } {
  return EXT_STYLE[String(ext).toUpperCase()] ?? EXT_FALLBACK;
}

export const PRIORITY_LEVELS: { id: Priority; label: string }[] = [
  { id: 'urgent', label: 'Urgent' },
  { id: 'penting', label: 'Penting' },
  { id: 'biasa', label: 'B aja' },
  { id: 'nanti', label: 'Ntar lagi' },
];

export const PRIORITY_LABEL: Record<Priority, string> = {
  urgent: 'Urgent',
  penting: 'Penting',
  biasa: 'B aja',
  nanti: 'Ntar lagi',
};

export const JOB_PALETTE = ['#B4FF29', '#7CC4FF', '#C58BFF', '#FFD24D', '#5EEAD4', '#FF9BC2'];

export const NAV_VIEWS: { id: ViewId; label: string; title: string; width: number }[] = [
  { id: 'all', label: 'Semua', title: 'Semua Spreadsheet', width: 80 },
  { id: 'link', label: 'Link', title: 'Link Online', width: 64 },
  { id: 'cloud', label: 'Cloud', title: 'Cloud Drive', width: 72 },
  { id: 'frequent', label: 'Sering Dibuka', title: 'Sering Dibuka', width: 116 },
];

export function viewTitle(view: ViewId): string {
  return NAV_VIEWS.find((v) => v.id === view)?.title ?? 'Semua Spreadsheet';
}

export const TABS: { id: TabId; label: string; width: number }[] = [
  { id: 'all', label: 'Semua', width: 84 },
  { id: 'verified', label: 'Terverifikasi', width: 118 },
  { id: 'missing', label: 'File Hilang', width: 104 },
];

/** Default notch tab per view (every top-level view opens on "Semua"). */
export function defaultTabFor(_view: ViewId): TabId {
  return 'all';
}

export const SORT_OPTIONS: { id: SortId; label: string }[] = [
  { id: 'last_opened', label: 'Terakhir dibuka' },
  { id: 'name', label: 'Nama A–Z' },
  { id: 'job', label: 'Pekerjaan A–Z' },
  { id: 'created', label: 'Terbaru ditambahkan' },
];

export const SORT_LABEL: Record<SortId, string> = {
  last_opened: 'Terakhir dibuka',
  name: 'Nama A–Z',
  job: 'Pekerjaan A–Z',
  created: 'Terbaru ditambahkan',
};

export const LIMITS = {
  name: 120,
  job: 80,
  location: 500,
  notes: 1000,
  todos: 50,
  todoText: 200,
  tags: 10,
  tag: 24,
} as const;

export const STORAGE_KEYS = {
  layout: 'sheetfinder.layout',
} as const;

export const TOAST_DURATION: Record<ToastKind, number> = {
  success: 3500,
  info: 3500,
  error: 6000,
};

export const DEFAULT_LAYOUT: LayoutMode = 'grid';
