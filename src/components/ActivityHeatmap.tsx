import { useEffect, useMemo, useRef, useState } from 'react';
import type { ActivityDay } from '../lib/types';
import { LocaleProvider } from '../lib/i18n';
import {
  HEAT_DEFAULT_WEEKS,
  buildHeatCalendar,
  utcDay,
  utcDayKey,
  weeksForWidth,
} from '../lib/heatmap';
import {
  HeatCalendar,
  HeatCalendarGrid,
  HeatCalendarLegend,
  HeatCalendarTooltip,
} from './ui/heat-calendar';

export interface ActivityHeatmapProps {
  /** Per-day valid content-update buckets from GET /api/activity (UTC day keys). */
  days: ActivityDay[];
  /** "Today" timestamp in ms (App clock) — used to anchor the grid before data arrives. */
  today?: number;
  /** Override the number of week columns (defaults to a responsive 8–26 weeks). */
  weeks?: number;
}

/** Indonesian strings + one update noun for the Heat Calendar tooltip/legend/aria labels. */
export const HEAT_LABELS = {
  unit: 'update',
  cell: '{count} {unit} pada {date}',
  cellUndated: '{count} {unit}',
  range: '{start} – {end}',
  days: '{days} hari',
  less: 'Sedikit',
  more: 'Banyak',
  level: 'Tampilkan level aktivitas {level}',
} as const;

/**
 * Activity Heatmap — the middle panel of the top stats row, built on the Heat Calendar component
 * from 21st.dev/@starc007 (`src/components/ui/heat-calendar.tsx`).
 *
 * A GitHub-style grid of rounded squares (Monday-first columns of weeks, oldest week first) with
 * NO date text inside the cells: hovering/focusing shows the day's count in a tooltip, clicking
 * pins a day or a range (second click) with its total, and the legend can filter one intensity
 * level. A cell brightens with the number of VALID content updates on that day (opened AND content
 * hash changed — counted server-side, see shared/file-content.js); days without updates stay at
 * the faint empty tone. Colors follow the active theme through CSS variables (`--heat-accent`,
 * `--foreground`), so dark and light themes each keep the single-hue lime scale.
 */
export function ActivityHeatmap({ days, today, weeks: fixedWeeks }: ActivityHeatmapProps) {
  const [fitWeeks, setFitWeeks] = useState(fixedWeeks ?? HEAT_DEFAULT_WEEKS);
  const wrapRef = useRef<HTMLDivElement>(null);

  // Fill the panel width with whole week columns (16px cells + 4px gaps): 8..26 weeks.
  useEffect(() => {
    if (fixedWeeks) {
      setFitWeeks(fixedWeeks);
      return;
    }
    const el = wrapRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const apply = () => {
      const width = el.clientWidth;
      if (width > 0) setFitWeeks(weeksForWidth(width));
    };
    apply();
    const ro = new ResizeObserver(apply);
    ro.observe(el);
    return () => ro.disconnect();
  }, [fixedWeeks]);

  // The grid ends on the last day the server reported (UTC), so all timezones see the same cells.
  const endKey = useMemo(() => {
    const last = days.reduce<string>((max, d) => (d?.date && d.date > max ? d.date.slice(0, 10) : max), '');
    return last || utcDayKey(utcDay(today ?? Date.now()));
  }, [days, today]);
  const endDate = useMemo(() => utcDay(endKey), [endKey]);
  const weeks = fixedWeeks ?? fitWeeks;
  const model = useMemo(() => buildHeatCalendar(days, endDate, weeks), [days, endDate, weeks]);

  return (
    <section
      className="activity-card"
      aria-label="Heatmap aktivitas"
      data-weeks={model.weeks}
      data-total={model.total}
      data-start={model.startKey}
      data-end={model.endKey}
    >
      <header className="activity-head">
        <p className="activity-label">
          <i aria-hidden="true" />
          Aktivitas
        </p>
        <p className="activity-total" aria-live="polite">
          {model.total} update isi file
        </p>
      </header>
      <div className="activity-calendar" ref={wrapRef}>
        <LocaleProvider locale="id-ID">
          <HeatCalendar
            weeks={model.weeks}
            maxCount={model.maxCount}
            values={model.values}
            endDate={endDate}
            color="var(--heat-accent)"
            unit="update"
            labels={HEAT_LABELS}
            className="activity-heat-calendar"
          >
            <HeatCalendarGrid>
              <HeatCalendarTooltip />
            </HeatCalendarGrid>
            <HeatCalendarLegend />
          </HeatCalendar>
        </LocaleProvider>
      </div>
    </section>
  );
}
