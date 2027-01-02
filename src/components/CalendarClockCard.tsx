import { useEffect, useRef, useState } from 'react';
import { id as localeId } from 'date-fns/locale';
import { CalendarDays, ChevronDown } from 'lucide-react';
import { Calendar } from '@/components/ui/calendar';
import { buildCalendarMonth, clockParts, dateKey } from '../lib/calendar';

export interface CalendarClockCardProps {
  /** Fixed timestamp (ms) for tests/previews; when omitted the card ticks every second. */
  now?: number;
}

const startOfDay = (date: Date): Date => new Date(date.getFullYear(), date.getMonth(), date.getDate());
const sameDay = (a: Date, b: Date): boolean => dateKey(a) === dateKey(b);

/**
 * Compact summary card beside the KPI card: a live local clock and a clickable date. The shadcn
 * calendar opens as a popover only when the date is clicked, with a "Hari ini" button whenever the
 * view or selection leaves today.
 */
export function CalendarClockCard({ now }: CalendarClockCardProps = {}) {
  const [tick, setTick] = useState(() => Date.now());
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<Date | undefined>(() => startOfDay(new Date(now ?? tick)));
  const [month, setMonth] = useState<Date>(() => startOfDay(new Date(now ?? tick)));
  const cardRef = useRef<HTMLElement>(null);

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

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (cardRef.current && !cardRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const date = new Date(now ?? tick);
  const clock = clockParts(date);
  const today = startOfDay(date);
  const chosen = selected ?? today;
  const shown = buildCalendarMonth(chosen);
  const viewingOtherMonth = month.getFullYear() !== today.getFullYear() || month.getMonth() !== today.getMonth();
  const canReturnToday = viewingOtherMonth || !sameDay(chosen, today);

  const goToday = () => {
    const current = startOfDay(new Date(now ?? tick));
    setSelected(current);
    setMonth(current);
    // Returning to today closes the popover again.
    setOpen(false);
  };

  return (
    <section
      className={`ready-card calendar-card${open ? ' is-open' : ''}`}
      aria-label="Kalender dan jam"
      ref={cardRef}
    >
      <div className="calendar-layout">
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

          <button
            type="button"
            className="calendar-trigger"
            onClick={() => setOpen((v) => !v)}
            aria-haspopup="dialog"
            aria-expanded={open}
            aria-controls="calendar-popover"
            aria-label={`Tanggal ${shown.weekdayLong}, ${shown.dateLabel}. ${open ? 'Tutup kalender' : 'Buka kalender'}`}
          >
            <span className="calendar-trigger-icon" aria-hidden="true">
              <CalendarDays size={16} strokeWidth={2} />
            </span>
            <span className="calendar-date" data-selected-day={dateKey(chosen)}>
              <span className="calendar-weekday">{shown.weekdayLong}</span>
              <span className="calendar-full-date">{shown.dateLabel}</span>
            </span>
            <ChevronDown className="calendar-trigger-chevron" size={14} strokeWidth={2.2} aria-hidden="true" />
          </button>
        </div>

        {open && (
          <div className="calendar-popover" id="calendar-popover" role="dialog" aria-label="Pilih tanggal">
            <Calendar
              mode="single"
              selected={selected}
              onSelect={(day) => {
                if (!day) return;
                const picked = startOfDay(day);
                setSelected(picked);
                setMonth(picked);
                // Picking another day keeps the calendar open; it only closes when the picked
                // day is today again (or via the "Hari ini" shortcut / toggle / outside click).
                if (sameDay(picked, startOfDay(new Date(now ?? tick)))) setOpen(false);
              }}
              month={month}
              onMonthChange={setMonth}
              defaultMonth={month}
              today={today}
              locale={localeId}
              weekStartsOn={1}
              showOutsideDays
              captionLayout="dropdown"
              startMonth={new Date(2000, 0)}
              endMonth={new Date(2040, 11)}
              className="calendar-widget"
              aria-label={`Kalender ${buildCalendarMonth(month).title}`}
            />
            {canReturnToday && (
              <div className="calendar-popover-foot">
                <button type="button" className="calendar-today-btn" onClick={goToday}>
                  Hari ini
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
