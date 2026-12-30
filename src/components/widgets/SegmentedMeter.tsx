import { useMemo, useState } from 'react';
import { meterCells, type MeterCounts } from '../../lib/motion';

export interface SegmentedMeterProps extends MeterCounts {
  cells?: number;
  height?: number;
  gap?: number;
  radius?: number;
  className?: string;
  /** When false the cells appear without the staggered "charge" animation (e.g. static previews). */
  animateOnChange?: boolean;
}

/**
 * W-03 SegmentedMeter — 20 cells adapted from the charge widget. Cell colors come from
 * hexmix(base → accent) per status group; a present status never collapses to zero cells.
 * When the counts change, the cells light up one after another (18 ms stagger).
 */
export function SegmentedMeter({
  healthy = 0,
  unchecked = 0,
  missing = 0,
  cells = 20,
  height = 8,
  gap = 3,
  radius = 2.5,
  className,
  animateOnChange = true,
}: SegmentedMeterProps) {
  const signature = `${healthy}|${unchecked}|${missing}`;
  const list = useMemo(() => meterCells({ healthy, unchecked, missing }, cells), [healthy, unchecked, missing, cells]);
  const [anim, setAnim] = useState({ sig: signature, gen: 0 });
  if (anim.sig !== signature) {
    setAnim({ sig: signature, gen: anim.gen + 1 });
  }
  const animating = animateOnChange && anim.gen > 0;
  const total = healthy + unchecked + missing;
  const label = total === 0
    ? 'Kesehatan lokasi: belum ada data'
    : `Kesehatan lokasi: ${healthy} sehat, ${unchecked} belum dicek, ${missing} file hilang`;

  return (
    <div className={`meter${className ? ` ${className}` : ''}`} style={{ height, gap }} role="img" aria-label={label}>
      <div key={anim.gen} className={`meter-cells${animating ? ' is-anim' : ''}`} aria-hidden="true">
        {list.map((cell) => (
          <span
            key={cell.index}
            className="meter-cell"
            data-kind={cell.kind}
            style={{
              backgroundColor: cell.color,
              borderRadius: radius,
              animationDelay: animating ? `${cell.index * 18}ms` : undefined,
            }}
          />
        ))}
      </div>
    </div>
  );
}
