import { useEffect, useMemo, useState } from 'react';
import { Info } from 'lucide-react';
import { WORK_HOURS_LABEL, workStatus } from '../lib/workhours';
import { ProgressRing } from './widgets/ProgressRing';

export interface WorkHoursCardProps {
  /** Fixed timestamp (ms) for tests/previews; when omitted the card ticks every second. */
  now?: number;
}

function hexA(hex: string, alpha: number): string {
  const a = Math.max(0, Math.min(255, Math.round(alpha * 255))).toString(16).padStart(2, '0');
  return `${hex}${a}`.toUpperCase();
}

const SCHEDULE = [
  { key: 'start', value: WORK_HOURS_LABEL.start, label: 'Masuk', dot: '#B4FF29' },
  { key: 'break', value: WORK_HOURS_LABEL.breakStart, label: 'Istirahat', dot: '#FFD24D' },
  { key: 'end', value: WORK_HOURS_LABEL.end, label: 'Pulang', dot: '#C58BFF' },
] as const;

/**
 * Replaces the old "Kesiapan Koleksi" card: a live clock with the automatic work schedule
 * 09.00–18.00 (8 working hours + a 1-hour break at 12.00–13.00).
 */
export function WorkHoursCard({ now }: WorkHoursCardProps = {}) {
  const [tick, setTick] = useState(() => Date.now());

  useEffect(() => {
    if (now !== undefined) return;
    const timer = setInterval(() => setTick(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [now]);

  const stamp = now ?? tick;
  const status = useMemo(() => workStatus(new Date(stamp)), [stamp]);
  const meterLabel = `Jam kerja ${WORK_HOURS_LABEL.start}–${WORK_HOURS_LABEL.end}, istirahat ${WORK_HOURS_LABEL.breakStart}–${WORK_HOURS_LABEL.breakEnd}: ${status.pct}% selesai`;

  return (
    <section className="ready-card work-card" aria-label="Jam Kerja">
      <div className="ready-top">
        <div className="ready-ring">
          <ProgressRing
            percent={status.pct}
            size={38}
            strokeWidth={3.5}
            color={status.ringColor}
            track="#2A2F33"
            ariaLabel={`Progres jam kerja ${status.pct}%`}
          />
        </div>
        <div className="ready-label">Jam Kerja</div>
        <div className="ready-value" data-clock={status.clock}>{status.clock}</div>

        <span
          className="ready-badge"
          data-phase={status.phase}
          style={{
            backgroundColor: hexA(status.badgeColor, 0.12),
            borderColor: hexA(status.badgeColor, 0.3),
            color: status.badgeColor,
          }}
        >
          <i style={{ backgroundColor: status.badgeColor }} aria-hidden="true" />
          {status.badgeLabel}
        </span>

        <span
          className="ready-info is-static"
          role="img"
          aria-label={status.detail}
          title={status.detail}
        >
          <Info size={14} strokeWidth={1.6} aria-hidden="true" />
        </span>
      </div>

      <div className="ready-meter">
        <div className="work-meter" role="img" aria-label={meterLabel}>
          {status.segments.map((seg) => (
            <span
              key={seg.hour}
              className={`work-seg${seg.isBreak ? ' is-break' : ''}`}
              data-hour={seg.hour}
              data-break={seg.isBreak ? 'true' : 'false'}
              data-fill={seg.fill.toFixed(2)}
            >
              <i style={{ width: `${Math.round(seg.fill * 100)}%` }} />
            </span>
          ))}
        </div>
      </div>

      <div className="ready-bottom">
        {SCHEDULE.map((m) => (
          <div key={m.key} className="ready-mini work-mini" data-mini={m.key}>
            <span className="ready-mini-value">{m.value}</span>
            <i className="ready-mini-dot" style={{ backgroundColor: m.dot }} aria-hidden="true" />
            <span className="ready-mini-label">{m.label}</span>
          </div>
        ))}
        <span className="ready-check work-pill" title={status.detail}>{status.summary}</span>
      </div>
    </section>
  );
}
