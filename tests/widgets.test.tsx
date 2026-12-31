import { act, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { OdometerNumber } from '../src/components/widgets/OdometerNumber';
import { ProgressRing } from '../src/components/widgets/ProgressRing';
import { SegmentedMeter } from '../src/components/widgets/SegmentedMeter';
import { CompletenessPips } from '../src/components/widgets/CompletenessPips';
import { MilestoneSteps } from '../src/components/widgets/MilestoneSteps';
import { allocateCells, hexmix, meterCells } from '../src/lib/motion';
import { completenessOf, criteriaOf } from '../src/lib/selectors';
import { FIXTURE } from './fixtures';

const realMatchMedia = window.matchMedia;
const realRaf = window.requestAnimationFrame;
const realCancelRaf = window.cancelAnimationFrame;

afterEach(() => {
  vi.useRealTimers();
  window.matchMedia = realMatchMedia;
  window.requestAnimationFrame = realRaf;
  window.cancelAnimationFrame = realCancelRaf;
});

function setReducedMotion(reduced: boolean) {
  window.matchMedia = ((query: string) => ({
    matches: reduced && query.includes('prefers-reduced-motion'),
    media: query,
    onchange: null,
    addListener: () => undefined,
    removeListener: () => undefined,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
}

describe('motion helpers (live-activity-widgets port)', () => {
  it('hexmix interpolates between two hex colors', () => {
    expect(hexmix('#000000', '#ffffff', 0)).toBe('rgb(0,0,0)');
    expect(hexmix('#000000', '#ffffff', 0.5)).toBe('rgb(128,128,128)');
    expect(hexmix('#1E2622', '#B4FF29', 1)).toBe('rgb(180,255,41)');
  });

  it('allocateCells always yields 20 cells and never drops a present status to zero', () => {
    const allocation = (counts: Parameters<typeof allocateCells>[0]) => allocateCells(counts, 20).map(({ k, n }) => ({ k, n }));
    expect(allocateCells({}, 20)).toEqual([]);
    expect(allocation({ healthy: 5 })).toEqual([
      { k: 'healthy', n: 20 }, { k: 'unchecked', n: 0 }, { k: 'missing', n: 0 },
    ]);
    expect(allocation({ healthy: 5, missing: 5 })).toEqual([
      { k: 'healthy', n: 10 }, { k: 'unchecked', n: 0 }, { k: 'missing', n: 10 },
    ]);
    // 9 healthy + 2 missing: raw 16.36 / 3.64 → largest remainder gives the extra cell to missing.
    expect(allocation({ healthy: 9, missing: 2 })).toEqual([
      { k: 'healthy', n: 16 }, { k: 'unchecked', n: 0 }, { k: 'missing', n: 4 },
    ]);
    // A single missing entry among 100 healthy still gets one cell.
    const rare = allocateCells({ healthy: 100, missing: 1, unchecked: 0 }, 20);
    expect(rare.reduce((a, r) => a + r.n, 0)).toBe(20);
    expect(rare.find((r) => r.k === 'missing')?.n).toBe(1);
    expect(rare.find((r) => r.k === 'healthy')?.n).toBe(19);

    const cells = meterCells({ healthy: 9, unchecked: 0, missing: 2 }, 20);
    expect(cells).toHaveLength(20);
    expect(cells.filter((c) => c.kind === 'healthy')).toHaveLength(16);
    expect(cells.filter((c) => c.kind === 'missing')).toHaveLength(4);
    expect(cells.filter((c) => c.kind === 'unchecked')).toHaveLength(0);
    expect(cells.slice(0, 16).every((c) => c.color.startsWith('rgb('))).toBe(true);
    // The last cell of each group reaches the full accent color.
    expect(cells[15].color).toBe('rgb(180,255,41)');
    expect(cells[19].color).toBe('rgb(255,77,94)');
  });

  it('meterCells returns 20 dim empty cells for zero data', () => {
    const cells = meterCells({}, 20);
    expect(cells).toHaveLength(20);
    expect(cells.every((c) => c.kind === 'empty' && c.color === '#202528')).toBe(true);
  });
});

describe('OdometerNumber (W-01)', () => {
  it('renders the final value on mount without animating', () => {
    render(<OdometerNumber value={91} format={(v) => `${v}%`} />);
    const od = screen.getByRole('img', { name: '91%' });
    expect(od).toHaveAttribute('data-value', '91%');
    expect(od).toHaveAttribute('data-animating', 'false');
    expect(od.querySelectorAll('.rc.od-d')).toHaveLength(2);
  });

  it('rolls to the new value only when the value changes, then settles', () => {
    vi.useFakeTimers();
    const { rerender } = render(<OdometerNumber value={11} />);
    const od = screen.getByRole('img', { name: '11' });
    expect(od).toHaveAttribute('data-animating', 'false');

    rerender(<OdometerNumber value={7} />);
    expect(od).toHaveAttribute('aria-label', '7');
    expect(od).toHaveAttribute('data-value', '7');
    expect(od).toHaveAttribute('data-animating', 'true');

    act(() => {
      vi.advanceTimersByTime(1500);
    });
    expect(od).toHaveAttribute('data-animating', 'false');
  });

  it('shows the final value immediately when reduced motion is requested', () => {
    setReducedMotion(true);
    vi.useFakeTimers();
    const { rerender } = render(<OdometerNumber value={11} />);
    rerender(<OdometerNumber value={26} />);
    const od = screen.getByRole('img', { name: '26' });
    expect(od).toHaveAttribute('data-animating', 'false');
    expect(od).toHaveAttribute('data-value', '26');
  });

  it('supports string values such as averages', () => {
    render(<OdometerNumber value="2,9×" />);
    expect(screen.getByRole('img', { name: '2,9×' })).toHaveAttribute('data-value', '2,9×');
  });
});

describe('ProgressRing (W-02)', () => {
  const circumferenceFor = (size: number, strokeWidth: number) => 2 * Math.PI * (size / 2 - strokeWidth / 2 - 1);

  it('draws the arc for the given percentage immediately on mount', () => {
    const { container } = render(<ProgressRing percent={91} color="#B4FF29" />);
    const svg = screen.getByRole('img', { name: '91%' });
    expect(svg).toHaveAttribute('data-percent', '91');
    const c = circumferenceFor(38, 3.5);
    const arc = container.querySelector('[data-testid="ring-arc"]') as SVGCircleElement;
    expect(Number(arc.getAttribute('stroke-dasharray'))).toBeCloseTo(c, 4);
    expect(Number(arc.getAttribute('stroke-dashoffset'))).toBeCloseTo(c * (1 - 0.91), 3);
    expect(arc.getAttribute('stroke')).toBe('#B4FF29');
    expect(Number(arc.getAttribute('opacity'))).toBe(1);
  });

  it('animates an arc transition over time and ends exactly on the target', () => {
    vi.useFakeTimers();
    const { container, rerender } = render(<ProgressRing percent={20} color="#FFD24D" />);
    rerender(<ProgressRing percent={70} color="#B4FF29" />);
    const arc = container.querySelector('[data-testid="ring-arc"]') as SVGCircleElement;
    const c = circumferenceFor(38, 3.5);
    expect(Number(arc.getAttribute('stroke-dashoffset'))).toBeCloseTo(c * 0.8, 3);

    act(() => {
      vi.advanceTimersByTime(120);
    });
    // Mid-flight: between the old and new positions.
    const midOffset = Number(arc.getAttribute('stroke-dashoffset'));
    expect(midOffset).toBeLessThan(c * 0.8);
    expect(midOffset).toBeGreaterThan(c * 0.3);

    act(() => {
      vi.advanceTimersByTime(1200);
    });
    expect(Number(arc.getAttribute('stroke-dashoffset'))).toBeCloseTo(c * (1 - 0.7), 3);
    expect(screen.getByRole('img', { name: '70%' })).toHaveAttribute('data-percent', '70');
  });

  it('jumps straight to the final arc under reduced motion and hides the arc at 0%', () => {
    setReducedMotion(true);
    const { container, rerender } = render(<ProgressRing percent={20} />);
    rerender(<ProgressRing percent={70} />);
    const c = circumferenceFor(38, 3.5);
    const arc = container.querySelector('[data-testid="ring-arc"]') as SVGCircleElement;
    expect(Number(arc.getAttribute('stroke-dashoffset'))).toBeCloseTo(c * 0.3, 3);

    rerender(<ProgressRing percent={0} color="#FF4D5E" />);
    expect(Number(arc.getAttribute('stroke-dashoffset'))).toBeCloseTo(c, 3);
    expect(arc.getAttribute('opacity')).toBe('0');
    expect(screen.getByRole('img', { name: '0%' })).toHaveAttribute('data-percent', '0');
  });
});

describe('SegmentedMeter (W-03)', () => {
  it('renders 20 cells coloured by status proportions with an accessible summary', () => {
    const { container } = render(<SegmentedMeter healthy={9} unchecked={0} missing={2} />);
    const meter = screen.getByRole('img', { name: 'Kesehatan lokasi: 9 sehat, 0 belum dicek, 2 file hilang' });
    expect(meter).toBeInTheDocument();
    const cells = container.querySelectorAll('.meter-cell');
    expect(cells).toHaveLength(20);
    expect([...cells].filter((c) => c.getAttribute('data-kind') === 'healthy')).toHaveLength(16);
    expect([...cells].filter((c) => c.getAttribute('data-kind') === 'missing')).toHaveLength(4);
    expect(container.querySelector('.meter-cells')?.className).toBe('meter-cells');
  });

  it('shows the static final state for an empty dataset', () => {
    const { container } = render(<SegmentedMeter />);
    expect(screen.getByRole('img', { name: 'Kesehatan lokasi: belum ada data' })).toBeInTheDocument();
    const cells = [...container.querySelectorAll('.meter-cell')];
    expect(cells).toHaveLength(20);
    expect(cells.every((c) => c.getAttribute('data-kind') === 'empty')).toBe(true);
  });

  it('stays at exactly 20 cells for every status mix and lights up only after a change', () => {
    const { container, rerender } = render(<SegmentedMeter healthy={10} unchecked={5} missing={5} />);
    expect(container.querySelector('.meter-cells')?.className).toBe('meter-cells');
    expect([...container.querySelectorAll('.meter-cell')].filter((c) => c.getAttribute('data-kind') === 'healthy')).toHaveLength(10);
    expect([...container.querySelectorAll('.meter-cell')].filter((c) => c.getAttribute('data-kind') === 'unchecked')).toHaveLength(5);
    expect([...container.querySelectorAll('.meter-cell')].filter((c) => c.getAttribute('data-kind') === 'missing')).toHaveLength(5);

    rerender(<SegmentedMeter healthy={0} unchecked={0} missing={20} />);
    const cells = [...container.querySelectorAll('.meter-cell')];
    expect(cells).toHaveLength(20);
    expect(cells.every((c) => c.getAttribute('data-kind') === 'missing')).toBe(true);
    expect(container.querySelector('.meter-cells')?.className).toBe('meter-cells is-anim');
    expect((cells[1] as HTMLElement).style.animationDelay).toBe('18ms');
  });

  it('can disable the change animation for static previews', () => {
    const { container, rerender } = render(<SegmentedMeter healthy={1} animateOnChange={false} />);
    rerender(<SegmentedMeter healthy={2} animateOnChange={false} />);
    expect(container.querySelector('.meter-cells')?.className).toBe('meter-cells');
  });
});

describe('CompletenessPips (compact W-04)', () => {
  it('shows five pips with done/error/todo states and n/5', () => {
    const { container } = render(<CompletenessPips item={FIXTURE.find((it) => it.id === 11)!} />);
    const pips = screen.getByRole('img', { name: 'Kelengkapan 3/5. Lengkapi: Lokasi, Todolist.' });
    expect(pips).toHaveAttribute('data-completeness', '3');
    expect([...container.querySelectorAll('.pip')].map((p) => p.getAttribute('data-criterion'))).toEqual(['name', 'job', 'location', 'tag', 'todos']);
    expect([...container.querySelectorAll('.pip')].map((p) => p.getAttribute('data-state'))).toEqual(['done', 'done', 'error', 'done', 'todo']);
    expect(container.querySelector('.pips-count')?.textContent).toBe('3/5');
    expect((container.querySelector('.pips-count') as HTMLElement).style.color).toBe('rgb(192, 38, 58)');
  });

  it('uses green text for complete entries and amber for non-error missing criteria', () => {
    const { container, rerender } = render(<CompletenessPips item={FIXTURE.find((it) => it.id === 1)!} />);
    expect(screen.getByRole('img', { name: /Kelengkapan 5\/5\. Semua kriteria terpenuhi/ })).toBeInTheDocument();
    expect([...container.querySelectorAll('.pip')].every((p) => p.classList.contains('is-done'))).toBe(true);
    expect((container.querySelector('.pips-count') as HTMLElement).style.color).toBe('rgb(62, 107, 14)');

    rerender(<CompletenessPips item={FIXTURE.find((it) => it.id === 3)!} />);
    expect(screen.getByRole('img', { name: 'Kelengkapan 4/5. Lengkapi: Tag.' })).toBeInTheDocument();
    expect((container.querySelector('.pips-count') as HTMLElement).style.color).toBe('rgb(148, 98, 0)');
  });
});

describe('MilestoneSteps (full W-04)', () => {
  it('renders one node per criterion, marks errors, and spotlights the first incomplete step', () => {
    const item = FIXTURE.find((it) => it.id === 11)!;
    const comp = completenessOf(item);
    const { container } = render(
      <MilestoneSteps steps={criteriaOf(item)} countText={comp.countText} countColor={comp.countColor} hint={comp.hint} hintColor={comp.hintColor} />,
    );
    expect(container.querySelectorAll('.ms-node')).toHaveLength(5);
    expect([...container.querySelectorAll('.ms-node')].map((n) => n.getAttribute('data-state'))).toEqual(['done', 'done', 'error', 'done', 'todo']);
    const active = container.querySelectorAll('.ms-node.is-active');
    expect(active).toHaveLength(1);
    expect(active[0].getAttribute('data-state')).toBe('error');
    // Only the link between the first two completed criteria is filled.
    expect(container.querySelectorAll('.ms-link.is-filled')).toHaveLength(1);
    expect(container.querySelector('.ms-count')?.textContent).toBe('3/5 lengkap');
    expect(container.querySelector('.ms-hint')?.textContent).toBe('Lengkapi: Lokasi, Todolist.');
    expect(container.querySelector('.ms-hint')?.getAttribute('style')).toContain('color');
  });

  it('has no active node when every criterion is fulfilled', () => {
    const item = FIXTURE.find((it) => it.id === 1)!;
    const comp = completenessOf(item);
    const { container } = render(
      <MilestoneSteps steps={comp.steps} countText={comp.countText} hint={comp.hint} />,
    );
    expect(container.querySelectorAll('.ms-node.is-active')).toHaveLength(0);
    expect(container.querySelectorAll('.ms-link.is-filled')).toHaveLength(4);
    expect(container.querySelectorAll('.ms-node.is-done')).toHaveLength(5);
  });
});
