import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { LiquidAscii, type LiquidAsciiProps } from '../src/components/ui/liquid-ascii';

describe('LiquidAscii (MIT FLIP fluid ASCII background)', () => {
  it('renders a decorative full-size canvas with the requested props', () => {
    const props: LiquidAsciiProps = {
      cellSize: 7, speed: 1.1, gravity: -25, fillHeight: 0.7, autoWave: true, theme: 'light',
    };
    const { container } = render(<LiquidAscii {...props} />);
    const canvas = screen.getByLabelText('Liquid ASCII fluid simulation');
    expect(canvas.tagName).toBe('CANVAS');
    expect(canvas).toHaveClass('block', 'h-full', 'w-full');
    expect(container.querySelectorAll('canvas')).toHaveLength(1);
    expect(canvas.textContent).toContain('Liquid ASCII fluid simulation');
  });

  it('accepts a custom font family and className and defaults without crashing', () => {
    const { container } = render(<LiquidAscii className="extra" fontFamily="Consolas" />);
    expect(container.querySelector('canvas')).toHaveClass('extra');
    render(<LiquidAscii theme="dark" />);
    expect(container.querySelectorAll('canvas')).toHaveLength(1);
  });
});
