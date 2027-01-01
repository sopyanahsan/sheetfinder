import { Cloud, FileSpreadsheet, Link2, type LucideIcon } from 'lucide-react';
import type { Summary } from '../lib/selectors';
import { OdometerNumber } from './widgets/OdometerNumber';

export interface KpiCardProps {
  summary: Summary;
  activeJob: string;
  onJobChip: (job: string) => void;
}

/** Job context label under each metric: the job with the most entries among the ones it counts. */
function jobOf(k: { job?: string }): string {
  return k.job ?? '—';
}

/**
 * Three stacked KPI cards (one column, three rows) for the left panel of the top row:
 *   1. Total Spreadsheet — count + dominant job + job avatar chips (counter)
 *   2. File Cloud — count + dominant job (the old "File Lokal" number, relabelled)
 *   3. Link Online — count + dominant job
 * The thin-bordered dark card style follows Kokonut UI's Activity Terrain panel (hairline border
 * + lime accent). Numbers come straight from `summary.kpis`, which is computed from the filtered
 * dataset, so the cards follow the active view, search, dropdowns and priority notch filter.
 */
const KPI_ICONS: Record<string, LucideIcon> = {
  'Total Spreadsheet': FileSpreadsheet,
  'File Cloud': Cloud,
  'Link Online': Link2,
};

export function KpiCard({ summary, activeJob, onJobChip }: KpiCardProps) {
  const { kpis, chips, otherJobs, jobs } = summary;
  const moreLabel = otherJobs > 0 ? `+${otherJobs} pekerjaan lain` : `${jobs.length} pekerjaan`;
  return (
    <section className="kpi-stack" aria-label="Ringkasan KPI">
      {kpis.map((k, index) => {
        const Icon = KPI_ICONS[k.label] ?? FileSpreadsheet;
        const key = ['total', 'cloud', 'online'][index] ?? `kpi-${index}`;
        const compact = typeof k.value === 'string' && k.value.length > 4;
        const jobContext = jobOf(k);
        return (
          <article key={k.label} className="kpi-tile" data-kpi-tile={key} data-kpi-value={String(k.value)} style={{ '--i': index } as React.CSSProperties}>
            <span className="kpi-tile-icon" aria-hidden="true">
              <Icon size={15} strokeWidth={2} />
            </span>
            <div className="kpi-tile-body">
              <div className="kpi-label" title={k.label}>{k.label}</div>
              <div className={`kpi-value${compact ? ' is-compact' : ''}`} data-kpi={k.label}>
                <OdometerNumber value={k.value} format={(v) => String(v)} />
              </div>
            </div>
            <div className="kpi-tile-meta">
              <span className="kpi-job" title={`Pekerjaan terbanyak: ${jobContext}`}>{jobContext}</span>
              {index === 0 && (
                <span className="kpi-tile-avatars" aria-label="Pekerjaan dalam tampilan">
                  {chips.length === 0 ? (
                    <span className="kpi-chips-empty">Belum ada pekerjaan</span>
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
                </span>
              )}
            </div>
          </article>
        );
      })}
    </section>
  );
}
