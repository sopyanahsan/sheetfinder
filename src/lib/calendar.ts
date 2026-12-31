// Pure helpers behind the "Kalender dan jam" widget.
// All values come from the device's local date, matching the Jam Kerja widget.

export const WEEKDAYS_SHORT = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'] as const;
export const WEEKDAYS_LONG = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu'] as const;
export const MONTHS_LONG = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
] as const;

export interface CalendarCell {
  /** Local YYYY-MM-DD key, unique inside the month grid. */
  key: string;
  day: number;
  inMonth: boolean;
  isToday: boolean;
}

export interface CalendarMonth {
  year: number;
  month: number;
  /** "Desember 2026" */
  title: string;
  /** Monday-first weekday headers, short and long forms. */
  weekdaysShort: readonly string[];
  weekdaysLong: readonly string[];
  /** 5 or 6 rows of 7 Monday-first cells, including adjacent-month days. */
  weeks: CalendarCell[][];
  /** "Kamis" */
  weekdayLong: string;
  /** "31 Desember 2026" */
  dateLabel: string;
}

export interface ClockParts {
  /** HH:MM in local 24-hour time. */
  hm: string;
  /** SS */
  ss: string;
  /** Full local HH:MM:SS. */
  time: string;
  /** ISO instant for <time dateTime>. */
  iso: string;
}

const pad2 = (n: number): string => String(n).padStart(2, '0');

export function dateKey(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

/** Monday-first index: Mon = 0 … Sun = 6. */
export function weekdayIndex(date: Date): number {
  return (date.getDay() + 6) % 7;
}

export function clockParts(date: Date): ClockParts {
  const hm = `${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
  const ss = pad2(date.getSeconds());
  return { hm, ss, time: `${hm}:${ss}`, iso: date.toISOString() };
}

/**
 * Builds the current month grid in local time. A month that fits in four weeks still gets a
 * fifth row so the card height stays stable; months that need six rows get six.
 */
export function buildCalendarMonth(date: Date): CalendarMonth {
  const year = date.getFullYear();
  const month = date.getMonth();
  const todayKey = dateKey(date);
  const first = new Date(year, month, 1);
  const offset = weekdayIndex(first);
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const rowCount = Math.max(5, Math.ceil((offset + daysInMonth) / 7));
  const startDay = 1 - offset;
  const weeks: CalendarCell[][] = [];

  for (let row = 0; row < rowCount; row++) {
    const week: CalendarCell[] = [];
    for (let col = 0; col < 7; col++) {
      const cellDate = new Date(year, month, startDay + row * 7 + col);
      const key = dateKey(cellDate);
      week.push({
        key,
        day: cellDate.getDate(),
        inMonth: cellDate.getMonth() === month && cellDate.getFullYear() === year,
        isToday: key === todayKey,
      });
    }
    weeks.push(week);
  }

  return {
    year,
    month,
    title: `${MONTHS_LONG[month]} ${year}`,
    weekdaysShort: WEEKDAYS_SHORT,
    weekdaysLong: WEEKDAYS_LONG,
    weeks,
    weekdayLong: WEEKDAYS_LONG[weekdayIndex(date)],
    dateLabel: `${date.getDate()} ${MONTHS_LONG[month]} ${year}`,
  };
}
