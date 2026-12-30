import { Info, LoaderCircle, RefreshCw } from 'lucide-react';
import type { Summary } from '../lib/selectors';
import type { ViewId } from '../lib/types';
import { OdometerNumber } from './widgets/OdometerNumber';
import { ProgressRing } from './widgets/ProgressRing';
import { SegmentedMeter } from './widgets/SegmentedMeter';

export interface ReadinessCardProps {
  summary: Summary;
  view: ViewId;
  verifying: boolean;
  onCheck: () => void;
  onInfo: () => void;
}

function hexA(hex: string, alpha: number): string {
  const a = Math.max(0, Math.min(255, Math.round(alpha * 255))).toString(16).padStart(2, '0');
  return `${hex}${a}`.toUpperCase();
}

const MINI = [
  { key: 'local', label: 'Lokal', dot: '#B4FF29' },
  { key: 'link', label: 'Link', dot: '#C58BFF' },
  { key: 'missing', label: 'Hilang', dot: '#FF4D5E' },
] as const;

/** Compact readiness card: ring, percentage, status badge, 20-cell meter, 3 mini cards, Cek lokasi. */
export function ReadinessCard({ summary, view, verifying, onCheck, onInfo }: ReadinessCardProps) {
  const { pct, ringColor, badge, mini, healthy, unchecked, missing } = summary;
  const activeMini = view === 'local' ? 'local' : view === 'link' ? 'link' : view === 'attention' ? 'missing' : null;
  return (
    <section className="ready-card" aria-label="Kesiapan Koleksi">
      <div className="ready-top">
        <div className="ready-ring">
          <ProgressRing percent={pct} size={38} strokeWidth={3.5} color={ringColor} track="#2A2F33" ariaLabel={`Kesiapan koleksi ${pct}%`} />
        </div>
        <div className="ready-label">Kesiapan Koleksi</div>
        <div className="ready-value" style={{ color: pct === 0 ? '#9CA3AF' : '#FFFFFF' }}>
          <OdometerNumber value={pct} format={(v) => `${v}%`} duration={0.6} />
        </div>

        <span
          className="ready-badge"
          data-badge={badge.label}
          style={{ backgroundColor: hexA(badge.color, 0.12), borderColor: hexA(badge.color, 0.3), color: badge.color }}
        >
          <i style={{ backgroundColor: badge.color }} aria-hidden="true" />
          {badge.label}
        </span>

        <button type="button" className="ready-info" onClick={onInfo} aria-label="Info rumus Kesiapan Koleksi" title="Bagaimana Kesiapan Koleksi dihitung?">
          <Info size={14} strokeWidth={1.6} aria-hidden="true" />
        </button>
      </div>

      <div className="ready-meter">
        <SegmentedMeter healthy={healthy} unchecked={unchecked} missing={missing} cells={20} height={8} gap={3} radius={2.5} />
      </div>

      <div className="ready-bottom">
        {MINI.map((m) => {
          const active = m.key === activeMini;
          const value = mini[m.key];
          const textColor = active ? '#111415' : value === 0 ? '#6B7280' : '#FFFFFF';
          return (
            <div
              key={m.key}
              className={`ready-mini${active ? ' is-active' : ''}`}
              style={{ backgroundColor: active ? '#B4FF29' : '#252A2E', color: textColor }}
              data-active={active ? 'true' : 'false'}
              data-mini={m.key}
              title={`${value} ${m.label.toLowerCase()}`}
            >
              <span className="ready-mini-value">
                <OdometerNumber value={value} format={(v) => String(v)} duration={0.5} />
              </span>
              <i className="ready-mini-dot" style={{ backgroundColor: active ? '#111415' : m.dot }} aria-hidden="true" />
              <span className="ready-mini-label" style={{ color: active ? '#2F3A16' : '#9CA3AF' }}>{m.label}</span>
            </div>
          );
        })}

        <button type="button" className="ready-check" onClick={onCheck} disabled={verifying} aria-busy={verifying} title="Periksa ulang semua file lokal di disk">
          {verifying ? (
            <LoaderCircle size={13} strokeWidth={2} className="spin" aria-hidden="true" />
          ) : (
            <RefreshCw size={13} strokeWidth={2} aria-hidden="true" />
          )}
          {verifying ? 'Mengecek…' : 'Cek lokasi'}
        </button>
      </div>
    </section>
  );
}
