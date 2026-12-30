import type { Summary } from '../lib/selectors';
import { OdometerNumber } from './widgets/OdometerNumber';

export interface KpiCardProps {
  summary: Summary;
  activeJob: string;
  onJobChip: (job: string) => void;
}

/** Dark KPI card: 3 per-view KPIs, top-3 job bars, and clickable job-initial chips. */
export function KpiCard({ summary, activeJob, onJobChip }: KpiCardProps) {
  const { kpis, bars, chips, otherJobs, jobs } = summary;
  const moreLabel = otherJobs > 0 ? `+${otherJobs} pekerjaan lain` : `${jobs.length} pekerjaan`;
  return (
    <section className="kpi-card" aria-label="Ringkasan KPI">
      <div className="kpi-row">
        {kpis.map((k) => (
          <div key={k.label} className="kpi">
            <div className="kpi-label" title={k.label}>{k.label}</div>
            <div className="kpi-value" style={{ color: k.color ?? '#FFFFFF' }} data-kpi={k.label}>
              <OdometerNumber value={k.value} format={(v) => String(v)} />
            </div>
          </div>
        ))}
      </div>

      <div className="kpi-bars">
        {bars.map((b, i) => (
          <div key={i} className="kpi-bar">
            <div className="kpi-bar-head">
              <span className="kpi-bar-label" title={b.label}>{b.label}</span>
              <span className="kpi-bar-count">{b.count}</span>
            </div>
            <div className="kpi-bar-track" role="presentation">
              <div className="kpi-bar-fill" style={{ transform: `scaleX(${Math.max(0, Math.min(1, b.pct / 100))})`, opacity: b.pct > 0 ? 1 : 0 }} />
            </div>
          </div>
        ))}
      </div>

      <div className="kpi-chips">
        {chips.length === 0 ? (
          <span className="kpi-chips-empty">Belum ada pekerjaan untuk ditampilkan</span>
        ) : (
          <>
            <span className="kpi-chips-row">
              {chips.map((ch) => {
                const active = activeJob === ch.job;
                return (
                  <button
                    key={ch.job}
                    type="button"
                    className={`job-chip${active ? ' is-active' : ''}`}
                    style={{ backgroundColor: ch.color }}
                    onClick={() => onJobChip(ch.job)}
                    aria-pressed={active}
                    aria-label={`Filter pekerjaan ${ch.job}${active ? ' (aktif — klik untuk menghapus filter)' : ''}`}
                    title={`Filter pekerjaan: ${ch.job}`}
                  >
                    {ch.initials}
                  </button>
                );
              })}
            </span>
            <span className="kpi-chips-more" title={jobs.map(([j]) => j).join(', ')}>{moreLabel}</span>
          </>
        )}
      </div>
    </section>
  );
}
