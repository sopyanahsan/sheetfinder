// Pure working-hours helpers behind the "Jam Kerja" widget.
// Schedule: 09.00–18.00 (9 hours on site) = 8 hours of work + 1 hour break (12.00–13.00).

export const WORK_HOURS = {
  startMinute: 9 * 60,
  breakStartMinute: 12 * 60,
  breakEndMinute: 13 * 60,
  endMinute: 18 * 60,
  /** Effective working minutes (8 hours, excluding the 1-hour break). */
  workMinutes: 8 * 60,
} as const;

export const WORK_HOURS_LABEL = {
  start: '09.00',
  breakStart: '12.00',
  breakEnd: '13.00',
  end: '18.00',
} as const;

export const WORK_PHASE_LABEL = {
  before: 'Belum mulai',
  working: 'Jam kerja',
  break: 'Istirahat',
  after: 'Selesai',
} as const;

export type WorkPhase = keyof typeof WORK_PHASE_LABEL;

export interface WorkSegment {
  /** Starting hour of the one-hour cell (9 → 09.00–10.00). */
  hour: number;
  /** True for the 12.00–13.00 break cell. */
  isBreak: boolean;
  /** Elapsed fraction of this hour, 0..1. */
  fill: number;
}

export interface WorkStatus {
  phase: WorkPhase;
  /** HH:MM:SS in local time. */
  clock: string;
  /** HH:MM in local time. */
  clockShort: string;
  /** Effective minutes worked so far (0..480), excluding the break. */
  workedMinutes: number;
  /** Effective working minutes left (480..0). */
  remainingMinutes: number;
  /** 0..100 share of the 8-hour workday already done. */
  pct: number;
  /** Overtime minutes after 18.00 (0 while still within the schedule). */
  overtimeMinutes: number;
  badgeLabel: string;
  badgeColor: string;
  ringColor: string;
  /** Short text for the pill in the card footer. */
  summary: string;
  /** Longer sentence used as the tooltip / accessible description. */
  detail: string;
  /** Nine one-hour cells covering 09.00–18.00, break cell included. */
  segments: WorkSegment[];
}

const pad2 = (n: number): string => String(n).padStart(2, '0');

export function formatWorkDuration(minutes: number): string {
  const total = Math.max(0, Math.round(minutes));
  const h = Math.floor(total / 60);
  const m = total % 60;
  return h > 0 ? `${h}j ${pad2(m)}m` : `${m}m`;
}

/**
 * Working-hours status for a given instant, evaluated in the device's local timezone.
 * Every day uses the same schedule (no weekend/holiday calendar).
 */
export function workStatus(date: Date = new Date()): WorkStatus {
  const h = date.getHours();
  const m = date.getMinutes();
  const s = date.getSeconds();
  const minutesOfDay = h * 60 + m;
  const clock = `${pad2(h)}:${pad2(m)}:${pad2(s)}`;
  const clockShort = `${pad2(h)}:${pad2(m)}`;

  const { startMinute, breakStartMinute, breakEndMinute, endMinute, workMinutes } = WORK_HOURS;
  const beforeWork = breakStartMinute - startMinute; // 180 morning minutes
  const round = (n: number): number => Math.round(n);

  let phase: WorkPhase;
  let workedMinutes: number;
  let overtimeMinutes = 0;
  let summary: string;
  let detail: string;

  if (minutesOfDay < startMinute) {
    phase = 'before';
    workedMinutes = 0;
    summary = `Mulai ${WORK_HOURS_LABEL.start}`;
    detail = `Belum masuk kerja. Jam kerja dimulai pukul ${WORK_HOURS_LABEL.start} (${formatWorkDuration(startMinute - minutesOfDay)} lagi).`;
  } else if (minutesOfDay < breakStartMinute) {
    phase = 'working';
    workedMinutes = minutesOfDay - startMinute;
    const remaining = workMinutes - workedMinutes;
    summary = `Sisa ${formatWorkDuration(remaining)}`;
    detail = `Jam kerja ${WORK_HOURS_LABEL.start}–${WORK_HOURS_LABEL.end} · istirahat ${WORK_HOURS_LABEL.breakStart}–${WORK_HOURS_LABEL.breakEnd}. Sisa ${formatWorkDuration(remaining)} kerja efektif.`;
  } else if (minutesOfDay < breakEndMinute) {
    phase = 'break';
    workedMinutes = beforeWork;
    const left = breakEndMinute - minutesOfDay;
    summary = `Istirahat ${formatWorkDuration(left)}`;
    detail = `Istirahat siang ${WORK_HOURS_LABEL.breakStart}–${WORK_HOURS_LABEL.breakEnd} · selesai dalam ${formatWorkDuration(left)}.`;
  } else if (minutesOfDay < endMinute) {
    phase = 'working';
    workedMinutes = beforeWork + (minutesOfDay - breakEndMinute);
    const remaining = workMinutes - workedMinutes;
    summary = `Sisa ${formatWorkDuration(remaining)}`;
    detail = `Jam kerja ${WORK_HOURS_LABEL.start}–${WORK_HOURS_LABEL.end} · istirahat ${WORK_HOURS_LABEL.breakStart}–${WORK_HOURS_LABEL.breakEnd}. Sisa ${formatWorkDuration(remaining)} kerja efektif.`;
  } else {
    phase = 'after';
    workedMinutes = workMinutes;
    overtimeMinutes = minutesOfDay - endMinute;
    summary = 'Selesai';
    detail = `Jam kerja selesai pukul ${WORK_HOURS_LABEL.end}.${overtimeMinutes > 0 ? ` Lembur ${formatWorkDuration(overtimeMinutes)}.` : ''}`;
  }

  const remainingMinutes = Math.max(0, workMinutes - workedMinutes);
  // Smooth ring progress: include the seconds elapsed inside the current minute.
  const workedSeconds = workedMinutes * 60 + (phase === 'working' ? s : 0);
  const pct = Math.max(0, Math.min(100, round((workedSeconds / (workMinutes * 60)) * 100)));

  const badgeColor =
    phase === 'working' ? '#B4FF29' : phase === 'break' ? '#FFD24D' : '#9CA3AF';
  const ringColor =
    phase === 'working' ? '#B4FF29' : phase === 'break' ? '#FFD24D' : phase === 'after' ? '#B4FF29' : '#6B7280';

  const segments: WorkSegment[] = [];
  for (let hour = 9; hour < 18; hour++) {
    const hourStart = hour * 60;
    const elapsed = Math.max(0, Math.min(60, minutesOfDay + s / 60 - hourStart));
    segments.push({ hour, isBreak: hour === 12, fill: elapsed / 60 });
  }

  return {
    phase,
    clock,
    clockShort,
    workedMinutes,
    remainingMinutes,
    pct,
    overtimeMinutes,
    badgeLabel: WORK_PHASE_LABEL[phase],
    badgeColor,
    ringColor,
    summary,
    detail,
    segments,
  };
}
