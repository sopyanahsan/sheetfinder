// Motion helpers ported from the live-activity-widgets skill (template/core.js).
// Everything here is a deterministic function of progress `p` (0..1) — no timers, no random,
// no Date — so the widgets can be driven by value changes only.

export const clamp = (x: number, a = 0, b = 1): number => Math.min(b, Math.max(a, x));
export const mix = (a: number, b: number, p: number): number => a + (b - a) * p;
export const expo = (p: number): number => (p <= 0 ? 0 : p >= 1 ? 1 : (1 - Math.pow(2, -10 * p)) / (1 - Math.pow(2, -10)));

const sprRaw = (p: number): number => 1 - Math.exp(-6.5 * p) * (Math.cos(9.86 * p) + (6.5 / 9.86) * Math.sin(9.86 * p));
export const spring = (p: number): number => (p <= 0 ? 0 : p >= 1 ? 1 : sprRaw(p) / sprRaw(1));

const softF = (q: number): number => 1 - Math.exp(-7 * q) * (1 + 7 * q);
export const soft = (p: number): number => (p <= 0 ? 0 : p >= 1 ? 1 : softF(p) / softF(1));

export const io = (p: number): number => {
  const x = clamp(p);
  return x < 0.5 ? 16 * x ** 5 : 1 - Math.pow(-2 * x + 2, 5) / 2;
};

export const ease3 = (p: number): number => {
  const x = clamp(p);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
};

export const md = (k: number, n: number): number => ((k % n) + n) % n;

export function st(t: number, P: number, o: number): { k: number; l: number; pre: number } {
  const x = t - o;
  if (x < 0) return { k: 0, l: 0, pre: 1 };
  const k = Math.floor(x / P);
  return { k, l: x - k * P, pre: 0 };
}

export function st2(t: number, P: number, o: number): { k: number; l: number } {
  const x = t - o;
  if (x < 0) return { k: 0, l: 99 };
  const k = Math.floor(x / P) + 1;
  return { k, l: x - (k - 1) * P };
}

export function tw(t: number, P: number, o: number, vals: number[], dur: number, e: (p: number) => number = spring): number {
  const { k, l } = st2(t, P, o);
  const a = vals[md(k - 1, vals.length)];
  const b = vals[md(k, vals.length)];
  return mix(a, b, e(clamp(l / dur)));
}

/** Interpolates two #rrggbb colors and returns an `rgb(...)` string. */
export function hexmix(a: string, b: string, p: number): string {
  const pa = [1, 3, 5].map((i) => parseInt(a.substring(i, i + 2), 16));
  const pb = [1, 3, 5].map((i) => parseInt(b.substring(i, i + 2), 16));
  return `rgb(${pa.map((v, i) => Math.round(mix(v, pb[i], clamp(p)))).join(',')})`;
}

export interface RollCell {
  kind: 'digit' | 'static' | 'fade';
  /** Character being rolled to. */
  char: string;
  /** Character being rolled from (' ' for a leading space). */
  prev: string;
  /** digit: strip position in digit units (5..24), fade: 0..1 vertical progress */
  pos: number;
  /** fade cells: width factor (0..1) applied to 0.72em when a space is involved */
  width: number;
}

const isDigit = (c: string): boolean => /\d/.test(c);

/**
 * Port of roll2() from core.js: gives the per-character state of an odometer roll from
 * string `from` to string `to`, `l` seconds after the value changed.
 */
export function roll2Cells(from: string, to: string, l: number, dur = 0.55, stg = 0.035): RollCell[] {
  const n = Math.max(from.length, to.length);
  const f = from.padStart(n, ' ');
  const t = to.padStart(n, ' ');
  const cells: RollCell[] = [];
  for (let i = 0; i < n; i++) {
    const a = f[i];
    const b = t[i];
    const p = spring(clamp((l - (n - 1 - i) * stg) / dur));
    const da = isDigit(a);
    const db = isDigit(b);
    if (da && db) {
      let d = ((+b - +a) % 10 + 10) % 10;
      if (d > 5) d -= 10;
      const pos = +a + d * p + 10;
      cells.push({ kind: 'digit', char: b, prev: a, pos, width: 1 });
    } else if (a === b) {
      if (a === ' ') continue;
      cells.push({ kind: 'static', char: a, prev: a, pos: 0, width: 1 });
    } else {
      const pe = soft(clamp((l - (n - 1 - i) * stg) / (dur * 0.7)));
      const w = a === ' ' ? pe : b === ' ' ? 1 - pe : 1;
      cells.push({ kind: 'fade', char: b, prev: a, pos: pe, width: w });
    }
  }
  return cells;
}

/** Total time (seconds) an odometer roll needs before it is settled. */
export function rollDuration(from: string, to: string, dur = 0.55, stg = 0.035): number {
  const n = Math.max(from.length, to.length);
  return dur + Math.max(0, n - 1) * stg + 0.08;
}

// ---------------------------------------------------------------- segmented meter allocation
export type MeterKind = 'healthy' | 'unchecked' | 'missing';
export interface MeterCounts {
  healthy?: number;
  unchecked?: number;
  missing?: number;
}
export interface MeterAllocation {
  k: MeterKind;
  n: number;
}

/**
 * Splits `total` cells (20) across the three location health buckets using largest remainders.
 * Every bucket that is present in the data gets at least one cell (PRD W-03).
 */
export function allocateCells(counts: MeterCounts, total = 20): MeterAllocation[] {
  const keys: MeterKind[] = ['healthy', 'unchecked', 'missing'];
  const sum = keys.reduce((a, k) => a + (counts[k] || 0), 0);
  if (!sum) return [];
  const raw = keys.map((k) => ({ k, value: ((counts[k] || 0) / sum) * total, n: 0 }));
  for (const r of raw) r.n = Math.floor(r.value);
  let used = raw.reduce((a, r) => a + r.n, 0);
  // Largest remainder first; ties keep the healthy → unchecked → missing order (stable sort).
  const byRemainder = [...raw].sort((a, b) => (b.value - b.n) - (a.value - a.n));
  let idx = 0;
  while (used < total) {
    byRemainder[idx % raw.length].n += 1;
    used += 1;
    idx += 1;
  }
  // Never round a present status down to zero cells.
  for (const r of raw) {
    if ((counts[r.k] || 0) > 0 && r.n === 0) {
      const donor = [...raw].filter((x) => x.n > 1).sort((a, b) => b.n - a.n)[0];
      if (donor) {
        donor.n -= 1;
        r.n += 1;
      }
    }
  }
  return raw;
}

export const METER_PALETTE: Record<MeterKind, { base: string; accent: string }> = {
  healthy: { base: '#1E2622', accent: '#B4FF29' },
  unchecked: { base: '#2A281F', accent: '#FFD24D' },
  missing: { base: '#2A1C1F', accent: '#FF4D5E' },
};

export const METER_EMPTY = '#202528';

export interface MeterCell {
  kind: MeterKind | 'empty';
  color: string;
  index: number;
}

/** Colors for the 20 meter cells: hexmix(base → accent, 0.32 → 1.0) per group, empty cells dim. */
export function meterCells(counts: MeterCounts, total = 20): MeterCell[] {
  const alloc = allocateCells(counts, total);
  if (!alloc.length) {
    return Array.from({ length: total }, (_, index) => ({ kind: 'empty' as const, color: METER_EMPTY, index }));
  }
  const cells: MeterCell[] = [];
  let i = 0;
  for (const { k, n } of alloc) {
    for (let j = 0; j < n; j++) {
      const p = 0.32 + 0.68 * ((j + 1) / n);
      cells.push({ kind: k, color: hexmix(METER_PALETTE[k].base, METER_PALETTE[k].accent, p), index: i });
      i += 1;
    }
  }
  return cells;
}

/** True when the user asked the OS/browser to reduce motion. */
export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}
