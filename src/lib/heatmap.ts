// Pure helpers behind the Activity panel (Heat Calendar from 21st.dev/@starc007).
//
// The grid is weekly (Monday-first columns, 7 day rows, oldest week first) and ends on an explicit
// UTC day so every timezone renders the same cells. The heatmap only renders what the server
// recorded: GET /api/activity already counted VALID content updates (opened AND content hash
// changed, see shared/file-content.js); this file just maps those per-day counts to 0..1
// intensities for the component (intensity = count / maxCount).
import type { ActivityDay } from './types';

/** Default number of week columns (matches the component demo's 16 weeks). */
export const HEAT_DEFAULT_WEEKS = 16;
export const HEAT_MIN_WEEKS = 8;
export const HEAT_MAX_WEEKS = 48;
/** Cell size and gap of the HeatCalendar grid, in px (used to pick a responsive week count). */
export const HEAT_CELL = 11;
export const HEAT_GAP = 1.5;
export const HEAT_PITCH = HEAT_CELL + HEAT_GAP;
/**
 * Number of valid updates in one day that renders the brightest cell (full lime).
 * 0 updates = darkest empty cell; fewer than 25 updates scale progressively dimmer
 * (intensity = count / 25); 25 or more saturate at full brightness.
 */
export const HEAT_FULL_BRIGHT_COUNT = 25;

export interface HeatCalendarModel {
  /** Number of week columns shown. */
  weeks: number;
  /** `values[week][day]` intensities 0..1, Monday-first (day 0 = Monday). */
  values: number[][];
  /** Raw valid-update counts in the same [week][day] shape. */
  counts: number[][];
  /** Fixed scale ceiling: 25 valid updates in a day = intensity 1 (brightest). */
  maxCount: number;
  /** Total valid content updates inside the visible grid. */
  total: number;
  /** Number of days with at least one valid update. */
  activeDays: number;
  /** First Monday of the grid, `YYYY-MM-DD` (UTC). */
  startKey: string;
  /** Last visible day, `YYYY-MM-DD` (UTC). */
  endKey: string;
}

export function utcDayKey(date: Date): string {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')}`;
}

/** Parses `YYYY-MM-DD` (or a Date/number) as UTC midnight; empty/invalid input falls back to now. */
export function utcDay(value: Date | number | string | null | undefined): Date {
  if (typeof value === 'string') {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(value.trim());
    if (m) return new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  }
  const d = value instanceof Date ? new Date(value.getTime()) : new Date(value ?? Date.now());
  if (Number.isNaN(d.getTime())) return utcDay(Date.now());
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

export function addUtcDays(date: Date, days: number): Date {
  const d = new Date(date.getTime());
  d.setUTCDate(d.getUTCDate() + days);
  return d;
}

/** Monday on or before `date` (UTC). */
export function mondayOfUtc(date: Date): Date {
  return addUtcDays(date, -((date.getUTCDay() + 6) % 7));
}

/** Map of UTC day key → valid content-update count (zero/negative buckets are ignored). */
export function activityMapOf(days: ActivityDay[]): Map<string, number> {
  const map = new Map<string, number>();
  for (const d of days ?? []) {
    if (!d?.date || !Number.isFinite(d.count) || d.count <= 0) continue;
    const key = d.date.slice(0, 10);
    map.set(key, (map.get(key) ?? 0) + Math.floor(d.count));
  }
  return map;
}

/**
 * Picks the number of week columns that fills a container of `width` px (8..26 weeks).
 * Falls back to 16 when the width is unknown (SSR / jsdom).
 */
export function weeksForWidth(width: number, fallback = HEAT_DEFAULT_WEEKS): number {
  if (!Number.isFinite(width) || width <= 0) return fallback;
  const fit = Math.floor((width + HEAT_GAP) / HEAT_PITCH);
  return Math.min(HEAT_MAX_WEEKS, Math.max(HEAT_MIN_WEEKS, fit));
}

/**
 * Builds the weekly grid for HeatCalendar: `weeks` Monday-first columns ending on the week of
 * `endDate`. Days after `endDate` (rest of the current week) get intensity 0 and are hidden by
 * the component itself. The intensity scale is ABSOLUTE: `HEAT_FULL_BRIGHT_COUNT` (25) valid
 * updates in a day = 1 (brightest lime); 0 = darkest empty cell; fewer than 25 updates scale
 * progressively (count / 25), more than 25 saturate at 1.
 */
export function buildHeatCalendar(
  days: ActivityDay[],
  endDate: Date | number | string | null | undefined,
  weeks = HEAT_DEFAULT_WEEKS,
): HeatCalendarModel {
  const end = utcDay(endDate);
  const weekCount = Math.min(60, Math.max(1, Math.floor(weeks) || HEAT_DEFAULT_WEEKS));
  const start = addUtcDays(mondayOfUtc(end), -(weekCount - 1) * 7);
  const map = activityMapOf(days);
  const counts: number[][] = [];
  const values: number[][] = [];
  let total = 0;
  let activeDays = 0;
  let cursor = start;
  for (let w = 0; w < weekCount; w += 1) {
    const cRow: number[] = [];
    const vRow: number[] = [];
    for (let d = 0; d < 7; d += 1) {
      const key = utcDayKey(cursor);
      const inRange = cursor.getTime() <= end.getTime();
      const count = inRange ? map.get(key) ?? 0 : 0;
      cRow.push(count);
      vRow.push(count > 0 ? Math.min(1, count / HEAT_FULL_BRIGHT_COUNT) : 0);
      if (inRange) {
        total += count;
        if (count > 0) activeDays += 1;
      }
      cursor = addUtcDays(cursor, 1);
    }
    counts.push(cRow);
    values.push(vRow);
  }
  return {
    weeks: weekCount,
    values,
    counts,
    maxCount: HEAT_FULL_BRIGHT_COUNT,
    total,
    activeDays,
    startKey: utcDayKey(start),
    endKey: utcDayKey(end),
  };
}

/** "1 Jan 2027" from a `YYYY-MM-DD` key (UTC, Indonesian month names). */
const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'] as const;
export function heatDayLabel(key: string): string {
  const [y, m, d] = key.split('-').map(Number);
  if (!y || !m || !d) return key;
  return `${d} ${MONTHS_SHORT[m - 1]} ${y}`;
}
