// Formatting helpers (Indonesian locale). All labels are derived from real timestamps.

const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const MONTHS_LONG = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function parse(iso: string | null | undefined): Date | null {
  if (!iso) return null;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** "29 Des 2026" */
export function formatDate(iso: string | null | undefined): string {
  const d = parse(iso);
  if (!d) return '—';
  return `${d.getDate()} ${MONTHS_SHORT[d.getMonth()]} ${d.getFullYear()}`;
}

/** "29 Desember 2026" */
export function formatDateLong(iso: string | null | undefined): string {
  const d = parse(iso);
  if (!d) return '—';
  return `${d.getDate()} ${MONTHS_LONG[d.getMonth()]} ${d.getFullYear()}`;
}

/** "29 Des 2026, 10.12" (local time) */
export function formatDateTime(iso: string | null | undefined): string {
  const d = parse(iso);
  if (!d) return '—';
  return `${formatDate(iso)}, ${pad2(d.getHours())}.${pad2(d.getMinutes())}`;
}

/** Local calendar date as YYYY-MM-DD (used for export file names). */
export function localDateStamp(date: Date = new Date()): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

/**
 * Indonesian relative time, matching the design fixture:
 * < 1 min "Baru saja" · < 1 h "N menit lalu" · < 24 h "N jam lalu" · < 48 h "Kemarin" ·
 * < 7 days "N hari lalu" · < 28 days "N minggu lalu" · otherwise "N bulan lalu" / "N tahun lalu".
 */
export function relTime(iso: string | null | undefined, now: number = Date.now()): string {
  const d = parse(iso);
  if (!d) return 'Belum pernah dibuka';
  const diffMs = Math.max(0, now - d.getTime());
  const minutes = Math.floor(diffMs / 60000);
  if (minutes < 1) return 'Baru saja';
  if (minutes < 60) return `${minutes} menit lalu`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} jam lalu`;
  if (hours < 48) return 'Kemarin';
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days} hari lalu`;
  if (days < 28) return `${Math.floor(days / 7)} minggu lalu`;
  if (days < 60) return '1 bulan lalu';
  if (days < 365) return `${Math.floor(days / 30)} bulan lalu`;
  return `${Math.max(1, Math.floor(days / 365))} tahun lalu`;
}

export function lastOpenedLabel(item: { lastOpenedAt: string | null }, now: number = Date.now()): string {
  if (!item.lastOpenedAt) return 'Belum pernah dibuka';
  return relTime(item.lastOpenedAt, now);
}

/** Initials for a job name: first letters of the first two words (or first two characters). */
export function jobInitials(job: string): string {
  const words = String(job ?? '').trim().split(/\s+/).filter((w) => /[A-Za-z0-9]/.test(w));
  if (words.length >= 2) return (words[0][0] + words[1][0]).toUpperCase();
  return String(job ?? '').trim().slice(0, 2).toUpperCase() || '—';
}

/** Average opens label: "2,9×" (comma decimal), integers without decimals, "0×" when empty. */
export function avgLabel(sum: number, n: number): string {
  if (!n) return '0×';
  const v = sum / n;
  const rounded = Math.round(v * 10) / 10;
  const s = Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1).replace('.', ',');
  return `${s}×`;
}

/** Rough pixel width estimate used for chips and badges (kept as one helper for consistency). */
export function estimateTextWidth(text: string, fontSize: number, factor = 0.56): number {
  return Math.ceil([...text].length * fontSize * factor);
}

export function statusBadgeWidth(label: string, fontSize: number, withDot = true): number {
  return estimateTextWidth(label, fontSize, 0.56) + (withDot ? 10 : 0) + 20;
}
