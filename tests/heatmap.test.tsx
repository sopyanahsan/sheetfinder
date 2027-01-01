import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { ActivityHeatmap } from '../src/components/ActivityHeatmap';

const TODAY = new Date(Date.UTC(2026, 0, 15, 10, 0, 0)).getTime();
// 15 Jan 2026 is a Thursday: 3 valid updates on the end day, 1 on Monday 12 Jan.
const DAYS = [
  { date: '2026-01-12', count: 1 },
  { date: '2026-01-15', count: 3 },
];

const cellsOf = (root: HTMLElement) => [...root.querySelectorAll<HTMLButtonElement>('[data-heat-cell]')];
const cell = (root: HTMLElement, w: number, d: number) =>
  root.querySelector<HTMLButtonElement>(`[data-heat-cell="${w}-${d}"]`)!;

describe('ActivityHeatmap (Heat Calendar)', () => {
  it('renders a weekly grid of rounded cells with NO date text inside the squares', () => {
    const { container } = render(<ActivityHeatmap days={DAYS} today={TODAY} weeks={4} />);
    const panel = screen.getByRole('region', { name: 'Heatmap aktivitas' });
    expect(within(panel).getByText('Aktivitas')).toBeInTheDocument();
    expect(panel).toHaveAttribute('data-weeks', '4');
    expect(panel).toHaveAttribute('data-end', '2026-01-15');
    expect(panel).toHaveAttribute('data-total', '4');
    expect(within(panel).getByText('4 update isi file')).toBeInTheDocument();

    // 4 weeks x 7 days = 28 cells minus the 3 future days (Fri/Sat/Sun after Thu 15 Jan).
    const cells = cellsOf(panel);
    expect(cells).toHaveLength(25);
    for (const c of cells) {
      expect(c.textContent).toBe('');
      expect(c.querySelector('svg, span:not(:empty)')?.textContent ?? '').toBe('');
    }
    // No numeric date is rendered anywhere inside the grid cells (month labels live above it).
    const grid = cells[0].closest('.grid') as HTMLElement;
    expect(grid).toBeTruthy();
    expect(grid.textContent ?? '').not.toMatch(/\d/);

    // The busiest day (Thu 15 Jan, w=3 d=3) carries the count in its accessible label.
    expect(cell(panel, 3, 3)).toBeTruthy();
    expect(cell(panel, 3, 3).getAttribute('aria-label')).toMatch(/3 update/);
    expect(cell(panel, 3, 0).getAttribute('aria-label')).toMatch(/1 update/);
    expect(cell(panel, 2, 2).getAttribute('aria-label')).toMatch(/0 update/);
    expect(cell(panel, 3, 3)).toHaveAttribute('data-heat-cell', '3-3');
    expect(container.querySelectorAll('.activity-heat-calendar [data-heat-cell]')).toHaveLength(25);
  });

  it('shows a tooltip with the count/date on hover and keeps colors on theme tokens', async () => {
    const user = userEvent.setup();
    render(<ActivityHeatmap days={DAYS} today={TODAY} weeks={2} />);
    const panel = screen.getByRole('region', { name: 'Heatmap aktivitas' });
    const target = cell(panel, 1, 3);
    await user.hover(target);
    await waitFor(() => {
      const tip = screen.getByRole('tooltip');
      expect(tip.textContent).toContain('update');
      expect(tip.textContent).toContain('Kam, 15 Jan');
    });
    // Single hue from the theme token: cells are filled with color-mix(...var(--heat-accent)...).
    const fill = target.querySelector('span')?.getAttribute('style') ?? '';
    expect(fill).toContain('var(--heat-accent)');
  });

  it('pins a day on click, supports range totals, Escape clears, and the legend filters levels', async () => {
    const user = userEvent.setup();
    render(<ActivityHeatmap days={DAYS} today={TODAY} weeks={2} />);
    const panel = screen.getByRole('region', { name: 'Heatmap aktivitas' });
    const end = cell(panel, 1, 3);
    const monday = cell(panel, 1, 0);

    await user.click(end);
    expect(end).toHaveAttribute('aria-pressed', 'true');
    await user.click(monday);
    // The range is locked: both ends are pressed and the tooltip total is 4 updates.
    expect(monday).toHaveAttribute('aria-pressed', 'true');
    await waitFor(() => {
      const tip = screen.getByRole('tooltip');
      expect(tip.textContent).toContain('update');
      expect(tip.textContent).toContain('12 Jan – 15 Jan');
      expect(tip.textContent).toContain('4 hari');
    });
    // A third click clears the selection.
    await user.click(end);
    expect(panel.querySelectorAll('[data-heat-cell][aria-pressed="true"]')).toHaveLength(0);

    await user.click(end);
    fireEvent.keyDown(end, { key: 'Escape' });
    expect(panel.querySelectorAll('[data-heat-cell][aria-pressed="true"]')).toHaveLength(0);

    // Legend: 5 intensity buttons (0..4), Indonesian labels; hovering/focusing a level dims
    // every cell of another level, and leaving/clicking again clears the filter.
    const legend = panel.querySelector('.activity-legend-row') as HTMLElement;
    const levels = within(legend).getAllByRole('button');
    expect(levels).toHaveLength(5);
    expect(levels[0]).toHaveAccessibleName('Tampilkan level aktivitas 0');
    expect(levels[4]).toHaveAccessibleName('Tampilkan level aktivitas 4');
    fireEvent.focus(levels[1]);
    expect(levels[1]).toHaveAttribute('aria-pressed', 'true');
    // Cells that are not at the selected level are dimmed (opacity 0.25 on their grid wrapper).
    const wrappers = [...panel.querySelectorAll('.activity-heat-calendar [data-heat-cell]')].map((b) => b.parentElement!);
    expect(wrappers.some((w2) => w2.style.opacity === '0.25')).toBe(true);
    expect(wrappers.some((w2) => w2.style.opacity === '' || w2.style.opacity === '1')).toBe(true);
    fireEvent.blur(levels[1]);
    expect(levels[1]).toHaveAttribute('aria-pressed', 'false');
    expect(wrappers.every((w2) => w2.style.opacity === '' || w2.style.opacity === '1')).toBe(true);
  });
});
