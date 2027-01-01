// Design fixture for SheetFinder: the same 11 sample entries the seed script will use,
// plus the selector logic described in the PRD (FR-02, FR-03, FR-05) so every number
// on the frames is computed rather than typed by hand.

export const DATA = [
  {
    id: 1, name: 'Rekap Penjualan Q4', job: 'Laporan Penjualan Q4', kind: 'local', ext: 'XLSX', status: 'ok',
    priority: 'urgent',
    location: 'C:\\Users\\lenovo\\Documents\\Kerja\\Penjualan\\rekap-penjualan-q4.xlsx',
    tags: ['penjualan', 'q4', 'final'], notes: 'Versi final yang dipakai saat meeting mingguan.',
    openCount: 7, rank: 2, lastLabel: '2 jam lalu', created: '1 Des 2026', updated: '20 Des 2026',
  },
  {
    id: 2, name: 'Anggaran Operasional 2027', job: 'Anggaran 2027', kind: 'link', ext: 'GS', status: 'link',
    priority: 'penting',
    location: 'https://docs.google.com/spreadsheets/d/1aBcDeFgHiJkLmNoPqRsTuVwXyZ2027/edit',
    tags: ['anggaran', '2027'], notes: 'Dibagikan ke tim finance lewat Google Sheets.',
    openCount: 5, rank: 26, lastLabel: 'Kemarin', created: '5 Nov 2026', updated: '27 Des 2026',
  },
  {
    id: 3, name: 'Rekap Biaya Perjalanan', job: 'Reimbursement', kind: 'local', ext: 'XLSX', status: 'ok',
    location: 'C:\\Users\\lenovo\\Documents\\Kerja\\Keuangan\\rekap-biaya-perjalanan.xlsx',
    tags: [], notes: 'Rekap tiket dan hotel perjalanan dinas bulan ini.',
    openCount: 2, rank: 72, lastLabel: '3 hari lalu', created: '18 Nov 2026', updated: '26 Des 2026',
  },
  {
    id: 4, name: 'Rencana Capex 2027', job: 'Anggaran 2027', kind: 'link', ext: 'GS', status: 'link',
    priority: 'penting',
    location: 'https://docs.google.com/spreadsheets/d/1CapexPlan2027XyZ9876543210AbCdEfGhIjKlMnOpQr/edit',
    tags: ['capex', '2027'], notes: '',
    openCount: 1, rank: 96, lastLabel: '4 hari lalu', created: '10 Nov 2026', updated: '20 Nov 2026',
  },
  {
    id: 5, name: 'Target vs Realisasi', job: 'Laporan Penjualan Q4', kind: 'local', ext: 'XLSX', status: 'ok',
    location: 'C:\\Users\\lenovo\\Documents\\Kerja\\Penjualan\\target-vs-realisasi.xlsx',
    tags: ['penjualan', 'target'], notes: 'Perbandingan target dan realisasi per cabang.',
    openCount: 3, rank: 120, lastLabel: '5 hari lalu', created: '8 Nov 2026', updated: '15 Des 2026',
  },
  {
    id: 6, name: 'Checklist Onboarding', job: 'Administrasi HR', kind: 'link', ext: 'GS', status: 'link',
    location: 'https://docs.google.com/spreadsheets/d/1OnboardingHrChecklist2026AbCdEfGhIjKlMnOp/edit',
    tags: ['hr', 'onboarding'], notes: 'Checklist karyawan baru, dipakai tim HR dan IT.',
    openCount: 2, rank: 168, lastLabel: '1 minggu lalu', created: '12 Nov 2026', updated: '12 Des 2026',
  },
  {
    id: 7, name: 'Absensi Karyawan Desember', job: 'Administrasi HR', kind: 'local', ext: 'XLSX', status: 'ok',
    location: 'C:\\Users\\lenovo\\Documents\\Kerja\\HR\\absensi-karyawan-desember.xlsx',
    tags: ['hr', 'absensi', 'desember'], notes: 'Rekap absensi bulanan untuk payroll dan lembur.',
    openCount: 4, rank: 336, lastLabel: '2 minggu lalu', created: '1 Des 2026', updated: '15 Des 2026',
  },
  {
    id: 8, name: 'Produksi Bulanan', job: 'Produksi & HPP', kind: 'link', ext: 'LINK', status: 'link',
    location: 'https://onedrive.live.com/x/Produksi/produksi-bulanan.xlsx',
    tags: ['produksi', 'bulanan'], notes: 'Laporan produksi bulanan dari tim pabrik.',
    openCount: 1, rank: 504, lastLabel: '3 minggu lalu', created: '20 Nov 2026', updated: '8 Des 2026',
  },
  {
    id: 9, name: 'Stok Opname Oktober', job: 'Manajemen Stok', kind: 'local', ext: 'XLSX', status: 'ok',
    location: 'C:\\Users\\lenovo\\Documents\\Kerja\\Gudang\\stok-opname-oktober.xlsx',
    tags: ['stok', 'opname'], notes: 'Hasil stock opname gudang utama.',
    openCount: 1, rank: 720, lastLabel: '1 bulan lalu', created: '2 Nov 2026', updated: '5 Nov 2026',
  },
  {
    id: 10, name: 'Rekap Lembur November', job: 'Administrasi HR', kind: 'local', ext: 'XLSX', status: 'missing',
    priority: 'nanti',
    location: 'C:\\Users\\lenovo\\Documents\\Kerja\\HR\\rekap-lembur-november.xlsx',
    tags: ['hr', 'lembur', 'november'], notes: 'Rekap lembur untuk payroll November.',
    openCount: 0, rank: null, lastLabel: 'Belum pernah dibuka', created: '3 Nov 2026', updated: '1 Des 2026',
  },
  {
    id: 11, name: 'Stok Gudang 2025', job: 'Manajemen Stok', kind: 'local', ext: 'XLSX', status: 'missing',
    priority: 'nanti',
    location: 'D:\\Arsip\\Stok\\stok-gudang-2025.xlsx',
    tags: ['stok', 'arsip'], notes: '',
    openCount: 0, rank: null, lastLabel: 'Belum pernah dibuka', created: '2 Nov 2026', updated: '2 Nov 2026',
  },
];

const JOB_PALETTE = ['#B4FF29', '#7CC4FF', '#C58BFF', '#FFD24D', '#5EEAD4', '#FF9BC2'];
const ALL_JOBS = [...new Set(DATA.map((d) => d.job))].sort((a, b) => a.localeCompare(b, 'id'));
export const JOB_STYLE = Object.fromEntries(ALL_JOBS.map((j, i) => [j, {
  color: JOB_PALETTE[i % JOB_PALETTE.length],
  initials: jobInitials(j),
}]));

function jobInitials(job) {
  const words = job.split(/\s+/).filter((w) => /[A-Za-z0-9]/.test(w));
  if (words.length >= 2) return (words[0][0] + words[1][0]).toUpperCase();
  return job.slice(0, 2).toUpperCase();
}

// ---- criteria / completeness (FR-02, FR-05) ----
export const CRITERIA_LABELS = ['Nama', 'Pekerjaan', 'Lokasi', 'Tag', 'Catatan'];

export function criteria(e) {
  const locationOk = e.kind === 'link' ? /^https?:\/\//i.test(e.location) : e.status === 'ok';
  return [
    { label: 'Nama', state: e.name.trim() ? 'done' : 'todo' },
    { label: 'Pekerjaan', state: e.job.trim() ? 'done' : 'todo' },
    { label: 'Lokasi', state: locationOk ? 'done' : (e.kind === 'local' && e.status === 'missing' ? 'error' : 'todo') },
    { label: 'Tag', state: e.tags.length ? 'done' : 'todo' },
    { label: 'Catatan', state: e.notes.trim() ? 'done' : 'todo' },
  ];
}

export function completeness(e) {
  const steps = criteria(e).map((c) => c.state);
  const done = steps.filter((s) => s === 'done').length;
  const missing = criteria(e).filter((c) => c.state !== 'done').map((c) => c.label);
  const hasError = steps.includes('error');
  let hint = 'Semua kriteria terpenuhi';
  if (done < 5) hint = 'Lengkapi: ' + missing.join(', ') + '.';
  return {
    steps, done, hint, hasError,
    count: `${done}/5 lengkap`,
    countColor: done === 5 ? '#B4FF29' : hasError ? '#FF8A94' : '#FFD24D',
    hintColor: done === 5 ? '#8A93A0' : hasError ? '#FF8A94' : '#FFD24D',
  };
}

// ---- views & sorting (FR-01, FR-03) ----
export function sortDefault(list) {
  return [...list].sort((a, b) => {
    if (a.rank == null && b.rank == null) return a.name.localeCompare(b.name, 'id');
    if (a.rank == null) return 1;
    if (b.rank == null) return -1;
    if (a.rank !== b.rank) return a.rank - b.rank;
    return a.name.localeCompare(b.name, 'id');
  });
}

export function viewData(viewId, data = DATA) {
  switch (viewId) {
    case 'local': return sortDefault(data.filter((d) => d.kind === 'local'));
    case 'link': return sortDefault(data.filter((d) => d.kind === 'link'));
    case 'attention': return sortDefault(data.filter((d) => d.kind === 'local' && d.status === 'missing'));
    case 'frequent': return data
      .filter((d) => d.openCount > 0)
      .sort((a, b) => (b.openCount - a.openCount) || ((a.rank ?? 1e9) - (b.rank ?? 1e9)))
      .slice(0, 10);
    case 'all':
    default: return sortDefault(data);
  }
}

export function searchData(list, query) {
  const words = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  if (!words.length) return list;
  return list.filter((e) => {
    const hay = [e.name, e.job, e.tags.join(' '), e.notes, e.location].join(' ').toLowerCase();
    return words.every((w) => hay.includes(w));
  });
}

// Short, display-safe location for preview cards/rows (full value stays in the DB and on copy/hover).
export function shortLocation(e) {
  if (e.kind === 'local') {
    return e.location.replace(/^[A-Za-z]:\\Users\\[^\\]+\\Documents\\Kerja\\/i, '…\\');
  }
  const gs = e.location.match(/^https?:\/\/docs\.google\.com\/spreadsheets\/d\/([^/]+)/i);
  if (gs) {
    const id = gs[1];
    return 'docs.google.com/spreadsheets/d/' + id.slice(0, 6) + '…' + id.slice(-4) + '/edit';
  }
  const noProto = e.location.replace(/^https?:\/\//i, '');
  if (noProto.length > 46) {
    const parts = noProto.split('/');
    return parts[0] + '/…/' + parts[parts.length - 1];
  }
  return noProto;
}

// ---- derived numbers (FR-02) ----
const avgLabel = (sum, n) => {
  if (!n) return '0×';
  const v = sum / n;
  const s = Number.isInteger(Math.round(v * 10) / 10) ? String(v) : v.toFixed(1).replace('.', ',');
  return `${s}×`;
};

export function summarize(viewId, list) {
  const n = list.length;
  const isLocal = (d) => d.kind === 'local';
  const healthy = list.filter((d) => d.status === 'ok' || d.status === 'link').length;
  const missing = list.filter((d) => d.status === 'missing').length;
  const unchecked = list.filter((d) => d.status === 'unchecked').length;
  const count = (fn) => list.filter(fn).length;

  // jobs: count desc, name asc
  const jobMap = new Map();
  for (const d of list) jobMap.set(d.job, (jobMap.get(d.job) || 0) + 1);
  const jobs = [...jobMap.entries()].sort((a, b) => (b[1] - a[1]) || a[0].localeCompare(b[0], 'id'));
  const maxJob = jobs.length ? jobs[0][1] : 0;
  const bars = [0, 1, 2].map((i) => {
    if (!jobs[i]) return { label: '—', count: 0, pct: 0 };
    const [label, c] = jobs[i];
    return { label, count: c, pct: Math.round((c / maxJob) * 100) };
  });
  const chips = jobs.slice(0, 4).map(([job]) => ({ job, ...JOB_STYLE[job] }));
  const otherJobs = jobs.length - chips.length;

  // readiness
  const doneTotal = list.reduce((a, e) => a + completeness(e).done, 0);
  const pct = n ? Math.round((doneTotal / (5 * n)) * 100) : 0;
  const ringColor = pct >= 80 ? '#B4FF29' : pct >= 50 ? '#FFD24D' : '#FF4D5E';
  const badge = !n ? { label: 'Belum ada data', color: '#9CA3AF' }
    : pct >= 80 ? { label: 'Sehat', color: '#B4FF29' }
      : pct >= 50 ? { label: 'Perlu perhatian', color: '#FFD24D' }
        : { label: 'Kritis', color: '#FF4D5E' };

  // KPI per view
  const openSum = list.reduce((a, d) => a + d.openCount, 0);
  let kpis;
  switch (viewId) {
    case 'local':
      kpis = [
        { label: 'Total Lokal', value: n },
        { label: 'Terverifikasi', value: count((d) => d.status === 'ok') },
        { label: 'File Hilang', value: missing, color: missing ? '#FF8A94' : undefined },
      ];
      break;
    case 'link':
      kpis = [
        { label: 'Total Link', value: n },
        { label: 'Google Sheets', value: count((d) => d.ext === 'GS') },
        { label: 'Link Lainnya', value: count((d) => d.ext === 'LINK') },
      ];
      break;
    case 'frequent':
      kpis = [
        { label: 'Ditampilkan (maks 10)', value: n },
        { label: 'Total Dibuka', value: openSum },
        { label: 'Rata-rata Dibuka', value: avgLabel(openSum, n) },
      ];
      break;
    case 'attention':
      kpis = [
        { label: 'File Hilang', value: missing, color: missing ? '#FF8A94' : undefined },
        { label: 'Pekerjaan Terdampak', value: new Set(list.map((d) => d.job)).size },
        { label: 'Total Spreadsheet', value: n },
      ];
      break;
    case 'all':
    default:
      kpis = [
        { label: 'Total Spreadsheet', value: n },
        { label: 'File Lokal', value: count(isLocal) },
        { label: 'Link Online', value: count((d) => !isLocal(d)) },
      ];
  }

  return {
    n, jobs, bars, chips, otherJobs, pct, ringColor, badge,
    healthy, missing, unchecked,
    mini: {
      local: count(isLocal),
      link: count((d) => !isLocal(d)),
      missing,
    },
    tabs: { all: n, verified: healthy, missing },
    kpis,
    openSum,
  };
}
