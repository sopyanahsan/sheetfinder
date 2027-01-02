import { Fragment, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { NAV_VIEWS } from '../lib/constants';
import type { ViewId } from '../lib/types';
import { EyeTracker } from './EyeTracker';

export interface NavPillProps {
  active: ViewId;
  onChange: (view: ViewId) => void;
}

/** White pill navigation with a lime indicator that slides to the active view. */
export function NavPill({ active, onChange }: NavPillProps) {
  const wrapRef = useRef<HTMLElement | null>(null);
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [indicator, setIndicator] = useState<{ left: number; width: number } | null>(null);

  const measure = useCallback(() => {
    const el = tabRefs.current[active];
    if (!el) return;
    const left = el.offsetLeft;
    const width = el.offsetWidth;
    if (width > 0) setIndicator({ left, width });
  }, [active]);

  useLayoutEffect(() => {
    measure();
  }, [measure]);

  useEffect(() => {
    const onResize = () => measure();
    window.addEventListener('resize', onResize);
    let observer: ResizeObserver | undefined;
    if (typeof ResizeObserver !== 'undefined' && wrapRef.current) {
      observer = new ResizeObserver(onResize);
      observer.observe(wrapRef.current);
    }
    if (typeof document !== 'undefined' && document.fonts?.ready) {
      document.fonts.ready.then(onResize).catch(() => undefined);
    }
    return () => {
      window.removeEventListener('resize', onResize);
      observer?.disconnect();
    };
  }, [measure]);

  return (
    <nav className="nav-pill" aria-label="Tampilan utama" ref={wrapRef}>
      <span
        className="nav-indicator"
        aria-hidden="true"
        style={indicator ? { transform: `translateX(${indicator.left}px)`, width: indicator.width } : { opacity: 0 }}
      />
      {NAV_VIEWS.map((v, index) => {
        const isActive = v.id === active;
        return (
          <Fragment key={v.id}>
            {/* Centerpiece of the nav pill: between Link and Cloud, larger than the pill's tab
                row but still enclosed by the pill; the eyes follow the pointer across the page. */}
            {index === 2 && <EyeTracker size={48} within="body" />}
            <button
              ref={(el) => { tabRefs.current[v.id] = el; }}
              type="button"
              className={`nav-tab${isActive ? ' is-active' : ''}`}
              style={{ width: v.width }}
              aria-current={isActive ? 'page' : undefined}
              onClick={() => onChange(v.id)}
            >
              {isActive && <span className="nav-dot" aria-hidden="true" />}
              <span>{v.label}</span>
            </button>
          </Fragment>
        );
      })}
    </nav>
  );
}
