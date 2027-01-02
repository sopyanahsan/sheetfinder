import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { buildCalendarMonth, clockParts, dateKey, weekdayIndex } from '../src/lib/calendar';
import { CalendarClockCard } from '../src/components/CalendarClockCard';

/** Local-time Date for a given day at HH:MM:SS. */
const at = (y: number, m: number, d: number, h = 0, min = 0, s = 0): Date => new Date(y, m, d, h, min, s);

describe('calendar helpers', () => {
  it('maps Monday-first weekday indexes', () => {
    expect(weekdayIndex(at(2026, 11, 31))).toBe(3); // Kamis
    expect(weekdayIndex(at(2026, 11, 27))).toBe(6); // Minggu
    expect(weekdayIndex(at(2026, 11, 28))).toBe(0); // Senin
  });

  it('builds Desember 2026 as five Monday-first rows with 31 Desember marked as today', () => {
    const cal = buildCalendarMonth(at(2026, 11, 31, 23, 14, 23));
    expect(cal.title).toBe('Desember 2026');
    expect(cal.weekdayLong).toBe('Kamis');
    expect(cal.dateLabel).toBe('31 Desember 2026');
    expect(cal.weekdaysShort).toEqual(['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min']);
    expect(cal.weeks).toHaveLength(5);
    expect(cal.weeks.every((w) => w.length === 7)).toBe(true);

    const cells = cal.weeks.flat();
    expect(cells).toHaveLength(35);
    // 1 Desember 2026 falls on Tuesday, so the grid opens with Monday 30 November.
    expect(cells[0]).toMatchObject({ key: '2026-11-30', day: 30, inMonth: false, isToday: false });
    expect(cells[1]).toMatchObject({ key: '2026-12-01', day: 1, inMonth: true, isToday: false });
    expect(cells[31]).toMatchObject({ key: '2026-12-31', day: 31, inMonth: true, isToday: true });
    expect(cells[34]).toMatchObject({ key: '2027-01-03', day: 3, inMonth: false, isToday: false });

    const today = cells.filter((c) => c.isToday);
    expect(today).toHaveLength(1);
    expect(today[0].day).toBe(31);
  });

  it('adds a sixth row when the month needs it, and keeps at least five rows for short months', () => {
    const august = buildCalendarMonth(at(2026, 7, 15));
    expect(august.title).toBe('Agustus 2026');
    expect(august.weeks).toHaveLength(6); // 1 Agustus 2026 is a Saturday
    expect(august.weeks.flat().filter((c) => c.inMonth)).toHaveLength(31);

    const february = buildCalendarMonth(at(2027, 1, 10));
    expect(february.weeks).toHaveLength(5); // 4 weeks + one padded row
    expect(february.weeks.flat().filter((c) => c.inMonth)).toHaveLength(28);
  });

  it('formats local clock parts and a stable date key', () => {
    const d = at(2026, 11, 31, 8, 5, 9);
    expect(dateKey(d)).toBe('2026-12-31');
    expect(clockParts(d)).toMatchObject({ hm: '08:05', ss: '09', time: '08:05:09', iso: d.toISOString() });
  });
});

describe('CalendarClockCard — Kalender dan jam widget', () => {
  it('hides the calendar until the date is clicked, then shows the shadcn calendar', () => {
    const { container } = render(<CalendarClockCard now={at(2026, 11, 31, 23, 14, 23).getTime()} />);
    const card = screen.getByRole('region', { name: 'Kalender dan jam' });
    expect(card).toHaveClass('ready-card', 'calendar-card');
    expect(card).not.toHaveClass('is-open');

    // Hidden by default: only clock + date trigger; no calendar grid/popover yet.
    expect(container.querySelector('.calendar-widget')).toBeNull();
    expect(screen.queryByRole('dialog', { name: 'Pilih tanggal' })).toBeNull();
    const trigger = within(card).getByRole('button', { name: /Buka kalender/ });
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    expect(container.querySelector('.calendar-weekday')).toHaveTextContent('Kamis');
    expect(container.querySelector('.calendar-full-date')).toHaveTextContent('31 Desember 2026');

    fireEvent.click(trigger);
    expect(card).toHaveClass('is-open');
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('dialog', { name: 'Pilih tanggal' })).toBeInTheDocument();
    const calendar = container.querySelector('.calendar-widget');
    expect(calendar).not.toBeNull();

    const grid = within(card).getByRole('grid', { name: 'Desember 2026' });
    expect(Array.from(grid.querySelectorAll('th')).map((th) => th.textContent)).toEqual([
      'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min',
    ]);
    expect(grid.querySelectorAll('td')).toHaveLength(35);
    expect(grid.querySelectorAll('tbody tr')).toHaveLength(5);

    // Month/year dropdowns use the Indonesian locale and match the displayed month.
    expect((container.querySelector('.rdp-months_dropdown') as HTMLSelectElement).value).toBe('11');
    expect((container.querySelector('.rdp-years_dropdown') as HTMLSelectElement).value).toBe('2026');

    const today = container.querySelector('[data-today="true"]');
    expect(today).toHaveTextContent('31');
    expect(today).toHaveClass('rdp-today');
    expect(container.querySelectorAll('.rdp-outside')).toHaveLength(4);
    expect(container.querySelectorAll('[data-today="true"]')).toHaveLength(1);
    expect(container.querySelector('[data-selected-single="true"]')).toHaveTextContent('31');
    // On today / current month no "Hari ini" shortcut is needed.
    expect(screen.queryByRole('button', { name: 'Hari ini' })).toBeNull();

    expect(within(card).getByText('Waktu lokal')).toBeInTheDocument();
    const time = card.querySelector('time');
    expect(time).toHaveAttribute('datetime', at(2026, 11, 31, 23, 14, 23).toISOString());
    expect(time).toHaveTextContent('23:14:23');
  });

  it('keeps the popover open when picking another day, and closes it when returning to today', () => {
    const { container } = render(<CalendarClockCard now={at(2026, 11, 31, 10, 0, 0).getTime()} />);
    const card = screen.getByRole('region', { name: 'Kalender dan jam' });

    fireEvent.click(within(card).getByRole('button', { name: /Buka kalender/ }));
    fireEvent.click(within(card).getByRole('button', { name: /15/ }));
    // Picking a non-today day updates the trigger but leaves the calendar open.
    expect(screen.getByRole('dialog', { name: 'Pilih tanggal' })).toBeInTheDocument();
    expect(container.querySelector('.calendar-widget')).not.toBeNull();
    expect(container.querySelector('.calendar-weekday')).toHaveTextContent('Selasa');
    expect(container.querySelector('.calendar-full-date')).toHaveTextContent('15 Desember 2026');
    expect(within(card).getByRole('button', { name: 'Hari ini' })).toBeInTheDocument();

    // Still open: navigate month/year too.
    const monthSelect = container.querySelector('.rdp-months_dropdown') as HTMLSelectElement;
    fireEvent.change(monthSelect, { target: { value: '0' } });
    const yearSelect = container.querySelector('.rdp-years_dropdown') as HTMLSelectElement;
    fireEvent.change(yearSelect, { target: { value: '2027' } });
    expect(within(card).getByRole('grid', { name: 'Januari 2027' })).toBeInTheDocument();
    expect(within(card).getByRole('button', { name: 'Hari ini' })).toBeInTheDocument();

    // Hari ini returns the month/view and selection to today AND closes the popover.
    fireEvent.click(within(card).getByRole('button', { name: 'Hari ini' }));
    expect(screen.queryByRole('dialog', { name: 'Pilih tanggal' })).toBeNull();
    expect(container.querySelector('.calendar-widget')).toBeNull();
    expect(container.querySelector('.calendar-weekday')).toHaveTextContent('Kamis');
    expect(container.querySelector('.calendar-full-date')).toHaveTextContent('31 Desember 2026');

    // Reopening shows today selected again and no Hari ini shortcut.
    fireEvent.click(within(card).getByRole('button', { name: /Buka kalender/ }));
    expect(within(card).getByRole('grid', { name: 'Desember 2026' })).toBeInTheDocument();
    expect(container.querySelector('[data-selected-single="true"]')).toHaveTextContent('31');
    expect(within(card).queryByRole('button', { name: 'Hari ini' })).toBeNull();
  });

  it('closes the calendar when the today cell itself is clicked after picking another day', () => {
    const { container } = render(<CalendarClockCard now={at(2026, 11, 31, 10, 0, 0).getTime()} />);
    const card = screen.getByRole('region', { name: 'Kalender dan jam' });
    fireEvent.click(within(card).getByRole('button', { name: /Buka kalender/ }));
    fireEvent.click(within(card).getByRole('button', { name: /15/ }));
    expect(container.querySelector('.calendar-widget')).not.toBeNull();
    expect(container.querySelector('.calendar-full-date')).toHaveTextContent('15 Desember 2026');

    const todayCellButton = container.querySelector('[data-today="true"] button') as HTMLButtonElement;
    expect(todayCellButton).toBeTruthy();
    fireEvent.click(todayCellButton);
    expect(screen.queryByRole('dialog', { name: 'Pilih tanggal' })).toBeNull();
    expect(container.querySelector('.calendar-widget')).toBeNull();
    expect(container.querySelector('.calendar-weekday')).toHaveTextContent('Kamis');
    expect(container.querySelector('.calendar-full-date')).toHaveTextContent('31 Desember 2026');
  });

  it('updates month, weekday, date and today marker when the timestamp crosses midnight', () => {
    const { rerender, container } = render(<CalendarClockCard now={at(2026, 11, 31, 23, 59, 59).getTime()} />);
    const card = screen.getByRole('region', { name: 'Kalender dan jam' });
    expect(container.querySelector('.calendar-weekday')).toHaveTextContent('Kamis');
    expect(container.querySelector('.calendar-full-date')).toHaveTextContent('31 Desember 2026');

    rerender(<CalendarClockCard now={at(2027, 0, 1, 0, 0, 5).getTime()} />);
    expect(container.querySelector('.calendar-weekday')).toHaveTextContent('Jumat');
    expect(container.querySelector('.calendar-full-date')).toHaveTextContent('1 Januari 2027');
    expect(container.querySelector('time')).toHaveTextContent('00:00:05');

    fireEvent.click(within(card).getByRole('button', { name: /Buka kalender/ }));
    expect(within(container).getByRole('grid', { name: 'Januari 2027' })).toBeInTheDocument();
    expect(container.querySelectorAll('[data-today="true"]')).toHaveLength(1);
    expect(container.querySelector('[data-today="true"]')).toHaveTextContent('1');
  });
});
