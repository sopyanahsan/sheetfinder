import { useEffect, useState } from 'react';
import { prefersReducedMotion, roll2Cells, rollDuration, type RollCell } from '../../lib/motion';

export interface OdometerNumberProps {
  value: number | string;
  /** Formats the value to its final visible string (defaults to `String(value)`). */
  format?: (value: number | string) => string;
  duration?: number;
  stagger?: number;
  className?: string;
  /** Overrides the accessible label (defaults to the formatted final string). */
  ariaLabel?: string;
}

interface RollState {
  from: string;
  to: string;
  /** performance.now()/1000 when the roll started; null once settled. */
  start: number | null;
  elapsed: number;
  gen: number;
}

/** A 4-digit window of the 0–9 strip around `pos` (in digit units) so the DOM stays small. */
function DigitCell({ pos }: { pos: number }) {
  const start = Math.max(0, Math.min(26, Math.floor(pos) - 1));
  const digits = [0, 1, 2, 3].map((k) => (start + k) % 10);
  return (
    <span className="rc od-d">
      <span className="od-strip" style={{ transform: `translateY(${-(pos - start) * 1.2}em)` }}>
        {digits.map((d, j) => (
          <b key={j}>{d}</b>
        ))}
      </span>
    </span>
  );
}

function cell(c: RollCell, i: number) {
  if (c.kind === 'digit') return <DigitCell key={i} pos={c.pos} />;
  if (c.kind === 'static') {
    return (
      <span className="rc" key={i}>
        {c.char}
      </span>
    );
  }
  const involvesSpace = c.prev === ' ' || c.char === ' ';
  return (
    <span className="rc od-f" key={i} style={involvesSpace ? { maxWidth: `${c.width * 0.72}em` } : undefined}>
      <span className="od-strip" style={{ transform: `translateY(${-c.pos * 1.2}em)` }}>
        <b>{c.prev === ' ' ? '\u00A0' : c.prev}</b>
        <b>{c.char === ' ' ? '\u00A0' : c.char}</b>
      </span>
    </span>
  );
}

/**
 * W-01 OdometerNumber — rolling digits adapted from roll2() in live-activity-widgets.
 * Initial mount renders the final value without motion; later value changes roll each digit
 * with `spring` (staggered from the right). The final text is exposed via aria-label.
 */
export function OdometerNumber({ value, format, duration = 0.55, stagger = 0.035, className, ariaLabel }: OdometerNumberProps) {
  const target = format ? format(value) : String(value);
  const [state, setState] = useState<RollState>({ from: target, to: target, start: null, elapsed: 0, gen: 0 });

  useEffect(() => {
    setState((prev) => {
      if (prev.to === target) return prev;
      if (prefersReducedMotion()) {
        return { from: target, to: target, start: null, elapsed: 0, gen: prev.gen + 1 };
      }
      return { from: prev.to, to: target, start: performance.now() / 1000, elapsed: 0, gen: prev.gen + 1 };
    });
  }, [target]);

  const { start, gen, from, to } = state;
  useEffect(() => {
    if (start == null) return;
    const total = rollDuration(from, to, duration, stagger);
    let raf = 0;
    let cancelled = false;
    const tick = () => {
      if (cancelled) return;
      const l = performance.now() / 1000 - start;
      if (l >= total) {
        setState((prev) => (prev.gen === gen ? { ...prev, elapsed: total, start: null } : prev));
        return;
      }
      setState((prev) => (prev.gen === gen ? { ...prev, elapsed: l } : prev));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
    };
  }, [start, gen, from, to, duration, stagger]);

  const settled = state.start == null;
  const cells = settled
    ? roll2Cells(state.to, state.to, 99, duration, stagger)
    : roll2Cells(state.from, state.to, state.elapsed, duration, stagger);

  return (
    <span
      className={`od${className ? ` ${className}` : ''}`}
      role="img"
      aria-label={ariaLabel ?? target}
      data-value={target}
      data-animating={settled ? 'false' : 'true'}
    >
      <span className="rl" aria-hidden="true">
        {cells.map(cell)}
      </span>
    </span>
  );
}
