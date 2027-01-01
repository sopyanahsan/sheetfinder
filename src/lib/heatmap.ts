// Pure helpers behind the Activity Heatmap (no React / DOM): month grid building, intensity
// levels from update counts, totals and Indonesian labels. The heatmap component only renders
// these values — it never computes what counts as activity (that lives in shared/file-content.js
// on the server: an update is valid only when a file is opened AND its content hash changed).
import type { ActivityDay } from './types';
import { MONTHS_LONG, WEEKDAYS_SHORT, dateKey } from './calendar';

export interface HeatCell {
  /** Local YYYY-MM-DD key. */
  key: string;
  day: number;
  inMonth: boolean;
  isToday: boolean;
  isFuture: boolean;
  count: number;
  /** 0 = no valid update that day, 1–4 = brighter with more updates. */
  level: 0 | 1 | 2 | 3 | 4;
}

export interface HeatMonth {
  year: number;
  month: number;
  /** "Januari 2027" */
  title: string;
  /** 5 or 6 Monday-first rows of 7 cells; every day of the month is included. */
  weeks: HeatCell[][];
  total: number;
  activeDays: number;
}

const pad2 = (n: number): string => String(n).padStart(2, '0');

/** Map of day key → valid content-update count. */
export function activityMapOf(days: ActivityDay[]): Map<string, number> {
  const map = new Map<string, number>();
  for (const d of days) {
    if (!d?.date || !Number.isFinite(d.count) || d.count <= 0) continue;
    map.set(d.date, (map.get(d.date) ?? 0) + Math.floor(d.count));
  }
  return map;
}

/**
 * Intensity level for a day's count. 0 → level 0 (empty); positive counts spread across 1–4 so
 * more valid updates on the same date always produce a lighter/brighter cell. The relative scale
 * uses the month's busy days, with absolute floors so a single update still reads as level 1 and
 * very busy days reach level 4.
 */
export function heatLevel(count: number, maxInMonth = 0): 0 | 1 | 2 | 3 | 4 {
  if (count <= 0) return 0;
  const cap = Math.max(maxInMonth, count, 1);
  const ratio = count / cap;
  const byRatio = ratio >= 0.86 ? 4 : ratio >= 0.62 ? 3 : ratio >= 0.34 ? 2 : 1;
  // Absolute floors keep the contrast even in a quiet month (1 → 1, 3 → 3, 6+ → 4).
  const byCount = count >= 6 ? 4 : count >= 3 ? 3 : count >= 2 ? 2 : 1;
  return Math.max(byRatio, byCount) as 0 | 1 | 2 | 3 | 4;
}

/** Builds the month grid for the heatmap: every calendar day of that month, Monday-first. */
export function buildHeatMonth(year: number, month: number, counts: Map<string, number>, todayKey: string): HeatMonth {
  const first = new Date(year, month, 1);
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const offset = (first.getDay() + 6) % 7; // Monday = 0
  const raw: HeatCell[] = [];
  let maxInMonth = 0;
  for (let i = 0; i < offset; i += 1) {
    const d = new Date(year, month, 1 - (offset - i));
    raw.push({
      key: dateKey(d),
      day: d.getDate(),
      inMonth: false,
      isToday: false,
      isFuture: false,
      count: 0,
      level: 0,
    });
  }
  for (let day = 1; day <= daysInMonth; day += 1) {
    const d = new Date(year, month, day);
    const key = dateKey(d);
    const count = counts.get(key) ?? 0;
    maxInMonth = Math.max(maxInMonth, count);
    raw.push({
      key,
      day,
      inMonth: true,
      isToday: key === todayKey,
      isFuture: key > todayKey,
      count,
      level: 0,
    });
  }
  // Pad the last week to a full 7-cell row (adjacent-month days shown dimmed, count 0).
  while (raw.length % 7 !== 0) {
    const last = new Date(year, month, daysInMonth + (raw.length % 7));
    raw.push({
      key: dateKey(last),
      day: last.getDate(),
      inMonth: false,
      isToday: false,
      isFuture: false,
      count: 0,
      level: 0,
    });
  }
  for (const cell of raw) {
    if (cell.inMonth && cell.count > 0) cell.level = heatLevel(cell.count, maxInMonth);
  }
  const weeks: HeatCell[][] = [];
  for (let i = 0; i < raw.length; i += 7) weeks.push(raw.slice(i, i + 7));
  const inMonthCells = raw.filter((c) => c.inMonth);
  return {
    year,
    month,
    title: `${MONTHS_LONG[month]} ${year}`,
    weeks,
    total: inMonthCells.reduce((a, c) => a + c.count, 0),
    activeDays: inMonthCells.filter((c) => c.count > 0).length,
  };
}

/** "4 Januari 2027" from a YYYY-MM-DD key (UTC-safe, no Date parsing drift). */
export function heatDateLabel(key: string): string {
  const [y, m, d] = key.split('-').map(Number);
  if (!y || !m || !d) return key;
  return `${d} ${MONTHS_LONG[m - 1]} ${y}`;
}

/** Tooltip/aria text for one day cell. */
export function heatCellLabel(cell: HeatCell): string {
  const label = heatDateLabel(cell.key);
  if (!cell.inMonth) return label;
  if (cell.count <= 0) return `${label}: tidak ada update isi file`;
  return `${label}: ${cell.count} update isi file`;
}

/** Weekday headers (Sen–Min) used above the heatmap grid. */
export const HEAT_WEEKDAYS = WEEKDAYS_SHORT;

/** Shift a (year, month) pair by whole months. */
export function shiftMonth(year: number, month: number, delta: number): { year: number; month: number } {
  const d = new Date(year, month + delta, 1);
  return { year: d.getFullYear(), month: d.getMonth() };
}

/** "Jan 2027" short title for the legend/header. */
export function shortMonthTitle(year: number, month: number): string {
  return `${MONTHS_LONG[month].slice(0, 3)} ${year}`;
}

export { pad2 };
