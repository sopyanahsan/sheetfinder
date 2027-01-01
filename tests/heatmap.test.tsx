import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { ActivityHeatmap } from '../src/components/ActivityHeatmap';

const TODAY = new Date(2026, 0, 15, 10, 0, 0).getTime();
const DAYS = [
  { date: '2026-01-02', count: 5 },
  { date: '2026-01-15', count: 2 },
];

describe('ActivityHeatmap', () => {
  it('renders every day of the month with valid-update levels and Indonesian labels', () => {
    render(<ActivityHeatmap days={DAYS} today={TODAY} />);
    const heat = screen.getByRole('region', { name: 'Heatmap aktivitas' });
    expect(within(heat).getByText('Aktivitas')).toBeInTheDocument();
    expect(heat.querySelector('.activity-month')).toHaveTextContent('Januari 2026');
    const cells = heat.querySelectorAll('.heat-cell:not(.is-outside)');
    expect(cells).toHaveLength(31);
    expect(heat.querySelectorAll('.heatmap-week')).toHaveLength(5);

    const busy = heat.querySelector('[data-date="2026-01-02"]') as HTMLElement;
    expect(busy).toHaveAttribute('data-count', '5');
    expect(busy).toHaveAttribute('data-level', '4');
    expect(busy).toHaveAttribute('aria-label', '2 Januari 2026: 5 update isi file');

    const today = heat.querySelector('.heat-cell.is-today') as HTMLElement;
    expect(today).toHaveAttribute('data-date', '2026-01-15');
    expect(today).toHaveAttribute('data-count', '2');
    expect(today).toHaveAttribute('data-level', '2');

    const empty = heat.querySelector('[data-date="2026-01-03"]') as HTMLElement;
    expect(empty).toHaveAttribute('data-count', '0');
    expect(empty).toHaveAttribute('data-level', '0');
    expect(empty).toHaveAttribute('aria-label', '3 Januari 2026: tidak ada update isi file');

    expect(heat.querySelector('.activity-total')).toHaveTextContent('7 update isi file');
    expect(heat.querySelectorAll('.heat-swatch')).toHaveLength(5);
  });

  it('selects a day to show its count and navigates between months', async () => {
    const user = userEvent.setup();
    render(<ActivityHeatmap days={DAYS} today={TODAY} />);
    const heat = screen.getByRole('region', { name: 'Heatmap aktivitas' });

    await user.click(heat.querySelector('[data-date="2026-01-02"]') as HTMLElement);
    expect(heat.querySelector('.activity-total')).toHaveTextContent('5 update isi file · 2 Jan 2026');
    const selected = heat.querySelector('[data-date="2026-01-02"]') as HTMLElement;
    expect(selected).toHaveAttribute('aria-pressed', 'true');
    await user.click(selected);
    expect(heat.querySelector('.activity-total')).toHaveTextContent('7 update isi file');

    // Outside-month cells are decorative (not buttons).
    const outside = heat.querySelector('.heat-cell.is-outside') as HTMLElement;
    expect(outside.getAttribute('aria-disabled')).toBe('true');
    expect(outside.tagName).toBe('SPAN');

    expect(heat.querySelector('.activity-today')).toBeNull();
    await user.click(screen.getByRole('button', { name: /Bulan sebelumnya/ }));
    expect(heat.querySelector('.activity-month')).toHaveTextContent('Desember 2025');
    expect(heat.querySelectorAll('.heat-cell:not(.is-outside)')).toHaveLength(31);
    expect(heat.querySelector('.activity-total')).toHaveTextContent('0 update isi file');

    const back = screen.getByRole('button', { name: 'Bulan ini' });
    await user.click(back);
    expect(heat.querySelector('.activity-month')).toHaveTextContent('Januari 2026');
    expect(heat.querySelector('.activity-today')).toBeNull();

    await user.click(screen.getByRole('button', { name: /Bulan berikutnya/ }));
    expect(heat.querySelector('.activity-month')).toHaveTextContent('Februari 2026');
    // February 2026 has 28 days, so the grid covers exactly 28 in-month cells.
    expect(heat.querySelectorAll('.heat-cell:not(.is-outside)')).toHaveLength(28);
  });
});
