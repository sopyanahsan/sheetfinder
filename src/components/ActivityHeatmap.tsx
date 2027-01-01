import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { ActivityDay } from '../lib/types';
import { dateKey } from '../lib/calendar';
import {
  HEAT_WEEKDAYS,
  activityMapOf,
  buildHeatMonth,
  heatCellLabel,
  shiftMonth,
  shortMonthTitle,
  type HeatCell,
} from '../lib/heatmap';

export interface ActivityHeatmapProps {
  /** Per-day valid content-update buckets from GET /api/activity. */
  days: ActivityDay[];
  /** "Today" timestamp in ms (App clock) — anchors the default month and the today ring. */
  today?: number;
  /** Optional initial month for tests/previews. */
  initialMonth?: { year: number; month: number };
}

/**
 * Activity Heatmap — the middle panel of the top row, between the three stacked KPI cards and the
 * clock widget. One full month per view: every calendar day of the month gets a cell (week rows
 * match that month's length, Monday-first). A cell brightens with the number of VALID updates on
 * that date (file opened AND its content hash changed — recorded server-side, see
 * shared/file-content.js). Colors come from theme CSS variables (`--heat-0` … `--heat-4`), so the
 * grid follows the active light/dark theme.
 */
export function ActivityHeatmap({ days, today, initialMonth }: ActivityHeatmapProps) {
  const todayDate = new Date(today ?? Date.now());
  const todayKey = dateKey(todayDate);
  const [cursor, setCursor] = useState(() =>
    initialMonth ?? { year: todayDate.getFullYear(), month: todayDate.getMonth() },
  );
  const [selected, setSelected] = useState<string | null>(null);
  // When "today" crosses into a new month the grid follows it (unless the user paged away).
  const [anchorMonth, setAnchorMonth] = useState(todayKey);
  if (anchorMonth !== todayKey) {
    setAnchorMonth(todayKey);
    if (cursor.year === Number(anchorMonth.slice(0, 4)) && cursor.month === Number(anchorMonth.slice(5, 7)) - 1) {
      setCursor({ year: todayDate.getFullYear(), month: todayDate.getMonth() });
    }
  }

  const counts = useMemo(() => activityMapOf(days), [days]);
  const month = useMemo(() => buildHeatMonth(cursor.year, cursor.month, counts, todayKey), [cursor, counts, todayKey]);
  const viewingCurrent = cursor.year === todayDate.getFullYear() && cursor.month === todayDate.getMonth();
  const prevMonth = shiftMonth(cursor.year, cursor.month, -1);
  const nextMonth = shiftMonth(cursor.year, cursor.month, 1);
  const prevTitle = shortMonthTitle(prevMonth.year, prevMonth.month);
  const nextTitle = shortMonthTitle(nextMonth.year, nextMonth.month);
  const selectedCell = selected ? month.weeks.flat().find((c) => c.key === selected) ?? null : null;

  return (
    <section
      className="activity-card"
      aria-label="Heatmap aktivitas"
    >
      <header className="activity-head">
        <div className="activity-head-main">
          <p className="activity-label">
            <i aria-hidden="true" />
            Aktivitas
          </p>
          <p className="activity-month" data-month={month.title}>
            {month.title}
          </p>
        </div>
        <div className="activity-nav">
          {!viewingCurrent && (
            <button
              type="button"
              className="activity-today"
              onClick={() => {
                const cur = new Date(today ?? Date.now());
                setCursor({ year: cur.getFullYear(), month: cur.getMonth() });
                setSelected(null);
              }}
            >
              Bulan ini
            </button>
          )}
          <button
            type="button"
            className="activity-arrow"
            aria-label={`Bulan sebelumnya (${prevTitle})`}
            title={prevTitle}
            onClick={() => {
              setCursor((prev) => shiftMonth(prev.year, prev.month, -1));
              setSelected(null);
            }}
          >
            <ChevronLeft size={14} strokeWidth={2.3} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="activity-arrow"
            aria-label={`Bulan berikutnya (${nextTitle})`}
            title={nextTitle}
            onClick={() => {
              setCursor((prev) => shiftMonth(prev.year, prev.month, 1));
              setSelected(null);
            }}
          >
            <ChevronRight size={14} strokeWidth={2.3} aria-hidden="true" />
          </button>
        </div>
      </header>

      <div
        className="heatmap"
        role="grid"
        aria-label={`Heatmap aktivitas ${month.title}: ${month.total} update isi file pada ${month.activeDays} hari`}
        data-month={month.title}
        data-total={month.total}
      >
        <div className="heatmap-weekdays" role="row">
          {HEAT_WEEKDAYS.map((wd) => (
            <span key={wd} role="columnheader" className="heatmap-weekday">{wd}</span>
          ))}
        </div>
        {month.weeks.map((week, r) => (
          <div className="heatmap-week" role="row" key={`${month.year}-${month.month}-w${r}`}>
            {week.map((cell) => (
              <HeatDay
                key={cell.key}
                cell={cell}
                selected={selected === cell.key}
                onSelect={() => setSelected((prev) => (prev === cell.key ? null : cell.key))}
              />
            ))}
          </div>
        ))}
      </div>

      <footer className="activity-foot">
        <span className="activity-total" aria-live="polite">
          {selectedCell
            ? `${selectedCell.count > 0 ? `${selectedCell.count} update isi file` : 'Tidak ada update isi file'} · ${selectedCell.day} ${shortMonthTitle(cursor.year, cursor.month)}`
            : `${month.total} update isi file`}
        </span>
        <span className="activity-legend" aria-label="Skala warna: sedikit ke banyak update">
          <span>Sedikit</span>
          {[0, 1, 2, 3, 4].map((level) => (
            <i key={level} className={`heat-swatch is-l${level}`} data-level={level} aria-hidden="true" />
          ))}
          <span>Banyak</span>
        </span>
      </footer>
    </section>
  );
}

function HeatDay({
  cell,
  selected,
  onSelect,
}: {
  cell: HeatCell;
  selected: boolean;
  onSelect: () => void;
}) {
  const className = [
    'heat-cell',
    `is-l${cell.level}`,
    cell.inMonth ? '' : 'is-outside',
    cell.isToday ? 'is-today' : '',
    cell.isFuture ? 'is-future' : '',
    selected ? 'is-selected' : '',
    cell.count > 0 ? 'has-activity' : '',
  ]
    .filter(Boolean)
    .join(' ');
  const label = heatCellLabel(cell);
  if (!cell.inMonth) {
    return (
      <span
        role="gridcell"
        aria-label={label}
        aria-disabled="true"
        className={className}
        data-date={cell.key}
        data-count="0"
        data-level="0"
      >
        <span className="heat-day">{cell.day}</span>
      </span>
    );
  }
  return (
    <button
      type="button"
      role="gridcell"
      className={className}
      aria-label={label}
      aria-pressed={selected}
      data-date={cell.key}
      data-count={cell.count}
      data-level={cell.level}
      title={label}
      onClick={onSelect}
    >
      <span className="heat-day">{cell.day}</span>
    </button>
  );
}
