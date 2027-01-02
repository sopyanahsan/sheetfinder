import { createRef } from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { GlyphEmber, type GlyphEmberHandle, type GlyphEmberProps } from '../src/components/ui/glyph-ember';

describe('GlyphEmber (ASCII ember background)', () => {
  it('renders the exact requested configuration <GlyphEmber backgroundColor="#ffffff" />', () => {
    const { container } = render(<GlyphEmber backgroundColor={"#ffffff"} />);
    const root = container.querySelector('.glyph-ember') as HTMLElement;
    expect(root).toBeTruthy();
    expect(root).toHaveAttribute('data-mode', 'auto');
    const canvas = container.querySelector('canvas.glyph-ember-canvas') as HTMLCanvasElement;
    expect(canvas).toBeTruthy();
    expect(canvas).toHaveAttribute('aria-hidden', 'true');
    expect(canvas.textContent ?? '').toBe('');
  });

  it('renders children over the canvas and forwards className/style/props', () => {
    const props: GlyphEmberProps = {
      backgroundColor: '#ffffff',
      mode: 'ink',
      colors: ['#7B3DFF', '#FF7AD9'],
      glyphSize: 12,
      spacing: 1.2,
      height: 0.5,
      className: 'custom-ember',
      style: { borderRadius: 12 },
    };
    const { container } = render(
      <GlyphEmber {...props}>
        <p>Konten di atas ember</p>
      </GlyphEmber>,
    );
    const root = container.querySelector('.glyph-ember') as HTMLElement;
    expect(root).toHaveClass('custom-ember');
    expect(root).toHaveAttribute('data-mode', 'ink');
    expect(root.style.borderRadius).toBe('12px');
    const content = container.querySelector('.glyph-ember-content') as HTMLElement;
    expect(content).toBeTruthy();
    expect(screen.getByText('Konten di atas ember')).toBeInTheDocument();
  });

  it('exposes ref.stoke(x) to stoke the fire imperatively without a canvas backend', () => {
    const ref = createRef<GlyphEmberHandle>();
    render(<GlyphEmber ref={ref} backgroundColor="#ffffff" paused />);
    expect(typeof ref.current?.stoke).toBe('function');
    expect(() => ref.current?.stoke(0.35)).not.toThrow();
  });
});
