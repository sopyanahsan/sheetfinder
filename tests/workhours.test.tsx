import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { WORK_HOURS, formatWorkDuration, workStatus } from '../src/lib/workhours';
import { WorkHoursCard } from '../src/components/WorkHoursCard';

/** Local-time Date for a given day at HH:MM:SS. */
const at = (h: number, m = 0, s = 0): Date => new Date(2026, 11, 31, h, m, s);

describe('workStatus — automatic working hours 09.00–18.00 (8h work + 1h break)', () => {
  it('exposes the schedule constants (8 working hours inside 09.00–18.00)', () => {
    expect(WORK_HOURS).toMatchObject({
      startMinute: 540,
      breakStartMinute: 720,
      breakEndMinute: 780,
      endMinute: 1080,
      workMinutes: 480,
    });
  });

  it('before 09.00: Belum mulai, no work done, countdown to start', () => {
    const st = workStatus(at(8, 15, 0));
    expect(st.phase).toBe('before');
    expect(st.badgeLabel).toBe('Belum mulai');
    expect(st.badgeColor).toBe('#9CA3AF');
    expect(st.clock).toBe('08:15:00');
    expect(st.workedMinutes).toBe(0);
    expect(st.remainingMinutes).toBe(480);
    expect(st.pct).toBe(0);
    expect(st.summary).toBe('Mulai 09.00');
    expect(st.detail).toContain('09.00');
    expect(st.segments).toHaveLength(9);
    expect(st.segments.every((s) => s.fill === 0)).toBe(true);
  });

  it('morning work: counts effective minutes and percentage, excludes break minutes', () => {
    expect(workStatus(at(9, 0, 0))).toMatchObject({
      phase: 'working', badgeLabel: 'Jam kerja', badgeColor: '#B4FF29', workedMinutes: 0, pct: 0, summary: 'Sisa 8j 00m',
    });
    const st = workStatus(at(10, 24, 30));
    expect(st.phase).toBe('working');
    expect(st.workedMinutes).toBe(84);
    expect(st.remainingMinutes).toBe(396);
    // 84.5 / 480 = 17.6% → 18
    expect(st.pct).toBe(18);
    expect(st.summary).toBe('Sisa 6j 36m');
    expect(st.clock).toBe('10:24:30');
    expect(st.clockShort).toBe('10:24');
    expect(st.ringColor).toBe('#B4FF29');
  });

  it('break 12.00–13.00: Istirahat, progress paused at 3 hours, amber badge', () => {
    const noon = workStatus(at(12, 0, 0));
    expect(noon.phase).toBe('break');
    expect(noon.badgeLabel).toBe('Istirahat');
    expect(noon.badgeColor).toBe('#FFD24D');
    expect(noon.ringColor).toBe('#FFD24D');
    expect(noon.workedMinutes).toBe(180);
    expect(noon.remainingMinutes).toBe(300);
    expect(noon.pct).toBe(38);
    expect(noon.summary).toBe('Istirahat 1j 00m');
    expect(noon.detail).toContain('12.00–13.00');

    const half = workStatus(at(12, 30, 0));
    expect(half.phase).toBe('break');
    expect(half.workedMinutes).toBe(180);
    expect(half.pct).toBe(38);
    expect(half.summary).toBe('Istirahat 30m');
    // Break cell (hour 12) is half filled and flagged as break; 09–11 are full, 13+ empty.
    expect(half.segments.map((s) => s.hour)).toEqual([9, 10, 11, 12, 13, 14, 15, 16, 17]);
    expect(half.segments.filter((s) => s.isBreak).map((s) => s.hour)).toEqual([12]);
    expect(half.segments.slice(0, 3).every((s) => s.fill === 1)).toBe(true);
    expect(half.segments[3].fill).toBeCloseTo(0.5, 5);
    expect(half.segments.slice(4).every((s) => s.fill === 0)).toBe(true);
  });

  it('afternoon work resumes at 13.00 and counts the remaining 5 hours', () => {
    const back = workStatus(at(13, 0, 0));
    expect(back.phase).toBe('working');
    expect(back.workedMinutes).toBe(180);
    expect(back.pct).toBe(38);
    expect(back.summary).toBe('Sisa 5j 00m');

    const st = workStatus(at(15, 30, 0));
    expect(st.phase).toBe('working');
    expect(st.workedMinutes).toBe(330);
    expect(st.remainingMinutes).toBe(150);
    expect(st.pct).toBe(69);
    expect(st.summary).toBe('Sisa 2j 30m');
    expect(st.segments.slice(0, 6).every((s) => s.fill === 1)).toBe(true);
    expect(st.segments[6].fill).toBeCloseTo(0.5, 5);
  });

  it('at/after 18.00: Selesai, 100%, overtime is reported separately', () => {
    const done = workStatus(at(18, 0, 0));
    expect(done.phase).toBe('after');
    expect(done.badgeLabel).toBe('Selesai');
    expect(done.workedMinutes).toBe(480);
    expect(done.remainingMinutes).toBe(0);
    expect(done.pct).toBe(100);
    expect(done.summary).toBe('Selesai');
    expect(done.overtimeMinutes).toBe(0);
    expect(done.detail).toBe('Jam kerja selesai pukul 18.00.');
    expect(done.segments.every((s) => s.fill === 1)).toBe(true);

    const late = workStatus(at(19, 45, 0));
    expect(late.phase).toBe('after');
    expect(late.pct).toBe(100);
    expect(late.overtimeMinutes).toBe(105);
    expect(late.detail).toContain('Lembur 1j 45m');
  });

  it('formats durations in Indonesian', () => {
    expect(formatWorkDuration(0)).toBe('0m');
    expect(formatWorkDuration(45)).toBe('45m');
    expect(formatWorkDuration(60)).toBe('1j 00m');
    expect(formatWorkDuration(396)).toBe('6j 36m');
  });
});

describe('WorkHoursCard — Jam Kerja widget', () => {
  it('renders the live clock, phase badge, 9-hour meter with break cell and schedule minis', () => {
    const { container } = render(<WorkHoursCard now={at(10, 24, 30).getTime()} />);
    const card = screen.getByRole('region', { name: 'Jam Kerja' });
    expect(card).toHaveClass('ready-card', 'work-card');
    expect(screen.getByText('Jam Kerja')).toBeInTheDocument();
    expect(container.querySelector('.ready-value')?.textContent).toBe('10:24:30');
    const badge = screen.getByText('Jam kerja', { selector: '.ready-badge' });
    expect(badge).toHaveAttribute('data-phase', 'working');
    expect(screen.getByRole('img', { name: 'Progres jam kerja 18%' })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Jam kerja 09.00–18.00, istirahat 12.00–13.00: 18% selesai' })).toBeInTheDocument();

    const segs = [...container.querySelectorAll('.work-seg')];
    expect(segs).toHaveLength(9);
    expect(segs.map((s) => s.getAttribute('data-hour'))).toEqual(['9', '10', '11', '12', '13', '14', '15', '16', '17']);
    expect(segs[3]).toHaveClass('is-break');
    expect(segs[3]).toHaveAttribute('data-break', 'true');
    expect((segs[1].querySelector('i') as HTMLElement).style.width).toBe('41%'); // 24m30d into 10.00–11.00
    expect((segs[2].querySelector('i') as HTMLElement).style.width).toBe('0%');

    const minis = [...container.querySelectorAll('.ready-mini')].map((m) => m.textContent);
    expect(minis).toEqual(['09.00Masuk', '12.00Istirahat', '18.00Pulang']);
    expect(container.querySelector('.work-pill')?.textContent).toBe('Sisa 6j 36m');
    const info = container.querySelector('.ready-info.is-static') as HTMLElement;
    expect(info.getAttribute('aria-label')).toBe('Jam kerja 09.00–18.00 · istirahat 12.00–13.00. Sisa 6j 36m kerja efektif.');
    expect(info.getAttribute('title')).toBe(info.getAttribute('aria-label'));
  });

  it('shows the Istirahat state during the break and Selesai after 18.00', () => {
    const { rerender, container } = render(<WorkHoursCard now={at(12, 30, 0).getTime()} />);
    expect(screen.getByText('Istirahat', { selector: '.ready-badge' })).toHaveAttribute('data-phase', 'break');
    expect(container.querySelector('.work-pill')?.textContent).toBe('Istirahat 30m');
    expect(screen.getByRole('img', { name: 'Progres jam kerja 38%' })).toBeInTheDocument();

    rerender(<WorkHoursCard now={at(19, 0, 0).getTime()} />);
    expect(screen.getByText('Selesai', { selector: '.ready-badge' })).toHaveAttribute('data-phase', 'after');
    expect(container.querySelector('.work-pill')?.textContent).toBe('Selesai');
    expect(screen.getByRole('img', { name: 'Progres jam kerja 100%' })).toBeInTheDocument();
  });
});
