import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import Loader from '../src/components/kokonutui/loader';

describe('Kokonut UI Loader (splash)', () => {
  it('renders four animated rings and the default title/subtitle', () => {
    const { container } = render(<Loader />);
    const root = container.querySelector('.sf-loader') as HTMLElement;
    expect(root).toHaveClass('sf-loader', 'is-md');
    const rings = container.querySelectorAll('.sf-loader-rings[aria-hidden="true"] .sf-loader-ring');
    expect(rings).toHaveLength(4);
    // Ring geometry: conic gradients + radial masks, with per-ring spin timing.
    expect((rings[0] as HTMLElement).style.background).toContain('conic-gradient');
    expect((rings[0] as HTMLElement).style.animationDuration).toBe('3s');
    expect((rings[1] as HTMLElement).style.animationDuration).toBe('1.2s');
    expect((rings[2] as HTMLElement).style.animationDirection).toBe('reverse');
    expect(rootsText(root)).toContain('Configuring your account...');
    expect(rootsText(root)).toContain('Please wait while we prepare everything for you');
    expect(container.querySelector('output')).toHaveAttribute('aria-live', 'polite');
  });

  it('supports custom title/subtitle, empty subtitle and size variants', () => {
    const { container, rerender } = render(
      <Loader size="lg" title="Menyiapkan workspace..." subtitle="Mohon tunggu." />,
    );
    expect(container.querySelector('.sf-loader')).toHaveClass('is-lg');
    expect(screen.getByText('Menyiapkan workspace...')).toHaveClass('sf-loader-title');
    expect(screen.getByText('Mohon tunggu.')).toHaveClass('sf-loader-subtitle');

    rerender(<Loader size="sm" title="Hanya judul" subtitle="" />);
    expect(container.querySelector('.sf-loader')).toHaveClass('is-sm');
    expect(screen.getByText('Hanya judul')).toBeInTheDocument();
    expect(container.querySelector('.sf-loader-subtitle')).toBeNull();
  });

  it('forwards className, id and data attributes to the root div', () => {
    const { container } = render(<Loader className="custom-x" id="splash" data-testid="loader" title="T" />);
    const root = container.querySelector('.sf-loader') as HTMLElement;
    expect(root).toHaveClass('sf-loader', 'is-md', 'custom-x');
    expect(root).toHaveAttribute('id', 'splash');
    expect(root).toHaveAttribute('data-testid', 'loader');
  });
});

function rootsText(el: HTMLElement): string {
  return el.textContent ?? '';
}
