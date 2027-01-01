import type { SpreadsheetItem } from '../src/lib/types';

/** Fixed "now" for deterministic relative labels: 29 Des 2026 10:00 UTC. */
export const NOW = Date.UTC(2026, 11, 29, 10, 0, 0);

const hoursAgo = (h: number): string => new Date(NOW - h * 3600 * 1000).toISOString();
const at = (iso: string): string => `${iso}T04:30:00.000Z`;

interface SeedRow {
  id: number;
  name: string;
  job: string;
  sourceType: 'local' | 'link';
  locationPath: string;
  tags: string[];
  notes: string;
  locationStatus: SpreadsheetItem['locationStatus'];
  fileExt: string;
  openCount: number;
  rank: number | null;
  created: string;
  updated: string;
  completeness: number;
}

const ROWS: SeedRow[] = [
  {
    id: 1, name: 'Rekap Penjualan Q4', job: 'Laporan Penjualan Q4', sourceType: 'local',
    locationPath: 'C:\\Users\\lenovo\\Documents\\Kerja\\Penjualan\\rekap-penjualan-q4.xlsx',
    tags: ['penjualan', 'q4', 'final'], notes: 'Versi final yang dipakai saat meeting mingguan.',
    locationStatus: 'ok', fileExt: 'xlsx', openCount: 7, rank: 2, created: at('2026-12-01'), updated: at('2026-12-20'), completeness: 5,
  },
  {
    id: 2, name: 'Anggaran Operasional 2027', job: 'Anggaran 2027', sourceType: 'link',
    locationPath: 'https://docs.google.com/spreadsheets/d/1aBcDeFgHiJkLmNoPqRsTuVwXyZ2027/edit',
    tags: ['anggaran', '2027'], notes: 'Dibagikan ke tim finance lewat Google Sheets.',
    locationStatus: 'link', fileExt: 'gs', openCount: 5, rank: 26, created: at('2026-11-05'), updated: at('2026-12-27'), completeness: 5,
  },
  {
    id: 3, name: 'Rekap Biaya Perjalanan', job: 'Reimbursement', sourceType: 'local',
    locationPath: 'C:\\Users\\lenovo\\Documents\\Kerja\\Keuangan\\rekap-biaya-perjalanan.xlsx',
    tags: [], notes: 'Rekap tiket dan hotel perjalanan dinas bulan ini.',
    locationStatus: 'ok', fileExt: 'xlsx', openCount: 2, rank: 72, created: at('2026-11-18'), updated: at('2026-12-26'), completeness: 4,
  },
  {
    id: 4, name: 'Rencana Capex 2027', job: 'Anggaran 2027', sourceType: 'link',
    locationPath: 'https://docs.google.com/spreadsheets/d/1CapexPlan2027XyZ9876543210AbCdEfGhIjKlMnOpQr/edit',
    tags: ['capex', '2027'], notes: '',
    locationStatus: 'link', fileExt: 'gs', openCount: 1, rank: 96, created: at('2026-11-10'), updated: at('2026-11-20'), completeness: 4,
  },
  {
    id: 5, name: 'Target vs Realisasi', job: 'Laporan Penjualan Q4', sourceType: 'local',
    locationPath: 'C:\\Users\\lenovo\\Documents\\Kerja\\Penjualan\\target-vs-realisasi.xlsx',
    tags: ['penjualan', 'target'], notes: 'Perbandingan target dan realisasi per cabang.',
    locationStatus: 'ok', fileExt: 'xlsx', openCount: 3, rank: 120, created: at('2026-11-08'), updated: at('2026-12-15'), completeness: 5,
  },
  {
    id: 6, name: 'Checklist Onboarding', job: 'Administrasi HR', sourceType: 'link',
    locationPath: 'https://docs.google.com/spreadsheets/d/1OnboardingHrChecklist2026AbCdEfGhIjKlMnOp/edit',
    tags: ['hr', 'onboarding'], notes: 'Checklist karyawan baru, dipakai tim HR dan IT.',
    locationStatus: 'link', fileExt: 'gs', openCount: 2, rank: 168, created: at('2026-11-12'), updated: at('2026-12-12'), completeness: 5,
  },
  {
    id: 7, name: 'Absensi Karyawan Desember', job: 'Administrasi HR', sourceType: 'local',
    locationPath: 'C:\\Users\\lenovo\\Documents\\Kerja\\HR\\absensi-karyawan-desember.xlsx',
    tags: ['hr', 'absensi', 'desember'], notes: 'Rekap absensi bulanan untuk payroll dan lembur.',
    locationStatus: 'ok', fileExt: 'xlsx', openCount: 4, rank: 336, created: at('2026-12-01'), updated: at('2026-12-15'), completeness: 5,
  },
  {
    id: 8, name: 'Produksi Bulanan', job: 'Produksi & HPP', sourceType: 'link',
    locationPath: 'https://onedrive.live.com/x/Produksi/produksi-bulanan.xlsx',
    tags: ['produksi', 'bulanan'], notes: 'Laporan produksi bulanan dari tim pabrik.',
    locationStatus: 'link', fileExt: 'link', openCount: 1, rank: 504, created: at('2026-11-20'), updated: at('2026-12-08'), completeness: 5,
  },
  {
    id: 9, name: 'Stok Opname Oktober', job: 'Manajemen Stok', sourceType: 'local',
    locationPath: 'C:\\Users\\lenovo\\Documents\\Kerja\\Gudang\\stok-opname-oktober.xlsx',
    tags: ['stok', 'opname'], notes: 'Hasil stock opname gudang utama.',
    locationStatus: 'ok', fileExt: 'xlsx', openCount: 1, rank: 720, created: at('2026-11-02'), updated: at('2026-11-05'), completeness: 5,
  },
  {
    id: 10, name: 'Rekap Lembur November', job: 'Administrasi HR', sourceType: 'local',
    locationPath: 'C:\\Users\\lenovo\\Documents\\Kerja\\HR\\rekap-lembur-november.xlsx',
    tags: ['hr', 'lembur', 'november'], notes: 'Rekap lembur untuk payroll November.',
    locationStatus: 'missing', fileExt: 'xlsx', openCount: 0, rank: null, created: at('2026-11-03'), updated: at('2026-12-01'), completeness: 4,
  },
  {
    id: 11, name: 'Stok Gudang 2025', job: 'Manajemen Stok', sourceType: 'local',
    locationPath: 'D:\\Arsip\\Stok\\stok-gudang-2025.xlsx',
    tags: ['stok', 'arsip'], notes: '',
    locationStatus: 'missing', fileExt: 'xlsx', openCount: 0, rank: null, created: at('2026-11-02'), updated: at('2026-11-02'), completeness: 3,
  },
];

/** The canonical 11-entry fixture with timestamps anchored to NOW (ranks = hours ago). */
export const FIXTURE: SpreadsheetItem[] = ROWS.map((r) => ({
  id: r.id,
  name: r.name,
  job: r.job,
  sourceType: r.sourceType,
  locationPath: r.locationPath,
  driveFileId: null,
  tags: r.tags,
  todos: r.notes ? [{ id: `legacy-${r.id}`, text: r.notes, done: r.id === 1 }] : [],
  priority: r.id === 1 ? 'urgent' : r.id === 2 || r.id === 4 ? 'penting' : r.id === 10 || r.id === 11 ? 'nanti' : 'biasa',
  locationStatus: r.locationStatus,
  archivedPath: null,
  fileExt: r.fileExt,
  completeness: r.completeness,
  openCount: r.openCount,
  lastOpenedAt: r.rank == null ? null : hoursAgo(r.rank),
  lastVerifiedAt: r.sourceType === 'local' ? hoursAgo(0) : null,
  createdAt: r.created,
  updatedAt: r.updated,
}));

export const EMPTY_FILTERS = { query: '', job: '', status: '' as const, tag: '' };
