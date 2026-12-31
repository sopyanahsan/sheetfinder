import { useEffect, useState } from 'react';
import { buildCalendarMonth, clockParts } from '../lib/calendar';

export interface CalendarClockCardProps {
  /** Fixed timestamp (ms) for tests/previews; when omitted the card ticks every second. */
  now?: number;
}

/**
 * Compact summary card beside the KPI card: current-month calendar with today marked, a live
 * local clock, and the full Indonesian date (weekday, day, month, year).
 */
export function CalendarClockCard({ now }: CalendarClockCardProps = {}) {
  const [tick, setTick] = useState(() => Date.now());

  useEffect(() => {
    if (now !== undefined) return;
    const timer = setInterval(() => setTick(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [now]);

  const date = new Date(now ?? tick);
  const calendar = buildCalendarMonth(date);
  const clock = clockParts(date);

  return (
    <section className="ready-card calendar-card" aria-label="Kalender dan jam">
      <div className="calendar-layout">
        <div className="calendar-month">
          <p className="calendar-month-title">{calendar.title}</p>
          <table className="calendar-table" aria-label={`Kalender ${calendar.title}`}>
            <thead>
              <tr>
                {calendar.weekdaysShort.map((short, i) => (
                  <th key={short} scope="col">
                    <abbr title={calendar.weekdaysLong[i]}>{short}</abbr>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {calendar.weeks.map((week, row) => (
                <tr key={row}>
                  {week.map((cell) => (
                    <td
                      key={cell.key}
                      className={cell.inMonth ? undefined : 'is-outside'}
                      aria-current={cell.isToday ? 'date' : undefined}
                      aria-hidden={cell.inMonth ? undefined : true}
                    >
                      {cell.isToday ? <span className="calendar-today">{cell.day}</span> : cell.day}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="calendar-now">
          <div className="calendar-clock">
            <p className="calendar-clock-label">
              <i aria-hidden="true" />
              Waktu lokal
            </p>
            <p className="calendar-clock-time">
              <time dateTime={clock.iso}>
                <span className="calendar-hm">{clock.hm}</span>
                <span className="calendar-sec">:{clock.ss}</span>
              </time>
            </p>
          </div>
          <div className="calendar-date">
            <p className="calendar-weekday">{calendar.weekdayLong}</p>
            <p className="calendar-full-date">{calendar.dateLabel}</p>
          </div>
        </div>
      </div>
    </section>
  );
}
