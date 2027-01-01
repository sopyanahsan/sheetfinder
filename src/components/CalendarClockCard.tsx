import { useEffect, useState } from 'react';
import { id as localeId } from 'date-fns/locale';
import { Calendar } from '@/components/ui/calendar';
import { buildCalendarMonth, clockParts, dateKey } from '../lib/calendar';

export interface CalendarClockCardProps {
  /** Fixed timestamp (ms) for tests/previews; when omitted the card ticks every second. */
  now?: number;
}

const startOfDay = (date: Date): Date => new Date(date.getFullYear(), date.getMonth(), date.getDate());

/**
 * Summary card beside the KPI card: interactive shadcn calendar (month/year dropdowns, selected
 * day), a live local clock, and the full Indonesian date.
 */
export function CalendarClockCard({ now }: CalendarClockCardProps = {}) {
  const [tick, setTick] = useState(() => Date.now());
  const [selected, setSelected] = useState<Date | undefined>(() => startOfDay(new Date(now ?? tick)));
  const [month, setMonth] = useState<Date>(() => startOfDay(new Date(now ?? tick)));

  useEffect(() => {
    if (now !== undefined) return;
    const timer = setInterval(() => setTick(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [now]);

  useEffect(() => {
    if (now === undefined) return;
    const day = startOfDay(new Date(now));
    setSelected(day);
    setMonth(day);
  }, [now]);

  const date = new Date(now ?? tick);
  const calendar = buildCalendarMonth(date);
  const clock = clockParts(date);

  return (
    <section className="ready-card calendar-card" aria-label="Kalender dan jam">
      <div className="calendar-layout">
        <div className="calendar-month">
          <Calendar
            mode="single"
            selected={selected}
            onSelect={(day) => {
              if (!day) return;
              const picked = startOfDay(day);
              setSelected(picked);
              setMonth(picked);
            }}
            month={month}
            onMonthChange={setMonth}
            defaultMonth={month}
            today={startOfDay(date)}
            locale={localeId}
            weekStartsOn={1}
            showOutsideDays
            captionLayout="dropdown"
            startMonth={new Date(2000, 0)}
            endMonth={new Date(2040, 11)}
            className="calendar-widget"
            aria-label={`Kalender ${calendar.title}`}
          />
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
          <div className="calendar-date" data-selected-day={selected ? dateKey(selected) : undefined}>
            <p className="calendar-weekday">{calendar.weekdayLong}</p>
            <p className="calendar-full-date">{calendar.dateLabel}</p>
          </div>
        </div>
      </div>
    </section>
  );
}
