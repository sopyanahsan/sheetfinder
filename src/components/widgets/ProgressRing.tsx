import { useEffect, useRef, useState } from 'react';
import { clamp, mix, prefersReducedMotion, soft } from '../../lib/motion';

export interface ProgressRingProps {
  /** Target percentage (0–100). */
  percent: number;
  size?: number;
  strokeWidth?: number;
  color?: string;
  track?: string;
  duration?: number;
  className?: string;
  ariaLabel?: string;
}

/**
 * W-02 ProgressRing — adapted from the timer widget in live-activity-widgets.
 * The arc fills from the previous percentage to the new one with `soft` easing when the
 * value changes. Initial mount and prefers-reduced-motion show the final value immediately.
 */
export function ProgressRing({
  percent,
  size = 38,
  strokeWidth = 3.5,
  color = '#B4FF29',
  track = '#2A2F33',
  duration = 0.7,
  className,
  ariaLabel,
}: ProgressRingProps) {
  const target = clamp(percent, 0, 100);
  const [shown, setShown] = useState(target);
  const shownRef = useRef(target);

  useEffect(() => {
    shownRef.current = shown;
  }, [shown]);

  useEffect(() => {
    const from = shownRef.current;
    if (from === target) return;
    if (prefersReducedMotion()) {
      setShown(target);
      return;
    }
    const start = performance.now() / 1000;
    let raf = 0;
    let cancelled = false;
    const tick = () => {
      if (cancelled) return;
      const p = clamp((performance.now() / 1000 - start) / duration);
      const v = mix(from, target, soft(p));
      if (p >= 1) {
        setShown(target);
        return;
      }
      setShown(v);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
    };
  }, [target, duration]);

  const c = size / 2;
  const r = c - strokeWidth / 2 - 1;
  const circumference = 2 * Math.PI * r;
  const offset = circumference * (1 - shown / 100);
  const arcOpacity = target <= 0 ? 0 : clamp(shown / 4);

  return (
    <svg
      className={`ring${className ? ` ${className}` : ''}`}
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      role="img"
      aria-label={ariaLabel ?? `${Math.round(percent)}%`}
      data-percent={target}
    >
      <circle cx={c} cy={c} r={r} fill="none" stroke={track} strokeWidth={strokeWidth} />
      <circle
        data-testid="ring-arc"
        cx={c}
        cy={c}
        r={r}
        fill="none"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeDasharray={circumference}
        strokeDashoffset={offset}
        transform={`rotate(-90 ${c} ${c})`}
        opacity={arcOpacity}
      />
    </svg>
  );
}
