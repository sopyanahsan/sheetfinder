import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import EyeTracker, { EyeTracker as NamedEyeTracker } from '../src/components/EyeTracker';
import { NavPill } from '../src/components/NavPill';

describe('EyeTracker (Bencho, MIT)', () => {
  it('renders the ball, two eyes and the poke bubble with the requested size', () => {
    const { container } = render(<EyeTracker size={24} within=".nav-pill" />);
    const root = screen.getByRole('img', { name: 'A ball with two eyes that follows the cursor' });
    expect(root).toHaveClass('eyt');
    expect(root).toHaveStyle({ '--eyt-size': '24px' });
    expect(container.querySelector('.eyt-ball')).not.toBeNull();
    expect(container.querySelector('.eyt-body')).not.toBeNull();
    expect(container.querySelectorAll('.eyt-eye')).toHaveLength(2);
    expect(container.querySelector('.eyt-say')).not.toBeNull();
    expect(EyeTracker).toBe(NamedEyeTracker);
  });

  it('hides the chat bubble when idle (mark mode)', () => {
    const { container } = render(<EyeTracker size={20} idle shape="Ball" eyes="Dots" />);
    expect(container.querySelector('.eyt-say')).toBeNull();
    expect(container.querySelector('.eyt-ball')).not.toHaveAttribute('data-poke');
  });

  it('sits in the middle of the nav pill between Link and Cloud without adding buttons', () => {
    const onChange = vi.fn();
    const { container } = render(<NavPill active="all" onChange={onChange} />);
    const nav = screen.getByRole('navigation', { name: 'Tampilan utama' });
    const tabs = screen.getAllByRole('button');
    expect(tabs.map((b) => b.textContent?.trim())).toEqual(['Semua', 'Link', 'Cloud', 'Sering Dibuka']);
    const eye = nav.querySelector('.eyt');
    expect(eye).not.toBeNull();
    // DOM order: Link button -> eye -> Cloud button.
    expect(eye?.previousElementSibling).toBe(tabs[1]);
    expect(eye?.nextElementSibling).toBe(tabs[2]);
    expect(container.querySelectorAll('.eyt-ball')).toHaveLength(1);
    expect(eye).toHaveStyle({ '--eyt-size': '24px' });
  });
});
