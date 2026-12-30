import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { useEscape } from '../lib/hooks';

export interface FilterSelectOption {
  value: string;
  label: string;
}

export interface FilterSelectProps {
  /** Accessible name of the combobox, e.g. "Filter pekerjaan". */
  label: string;
  value: string;
  options: FilterSelectOption[];
  onChange: (value: string) => void;
  /** Align the popover to the right edge of the control (keeps it inside narrow viewports). */
  align?: 'start' | 'end';
  /** Extra class on the `.filter-control` wrapper, used for responsive placement. */
  controlClassName?: string;
}

/** Themed listbox dropdown that replaces the native <select> popup. */
export function FilterSelect({ label, value, options, onChange, align = 'start', controlClassName }: FilterSelectProps) {
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const optionRefs = useRef<Array<HTMLLIElement | null>>([]);
  const baseId = `sf-filter-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const listId = `${baseId}-list`;
  const optionId = (i: number) => `${baseId}-opt-${i}`;

  const selected = options.find((o) => o.value === value) ?? options[0];
  const last = options.length - 1;
  const active = Math.min(Math.max(activeIndex, 0), Math.max(last, 0));

  useEscape(open, () => setOpen(false));

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    return () => document.removeEventListener('pointerdown', onPointerDown, true);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const el = optionRefs.current[active];
    if (el && typeof el.scrollIntoView === 'function') el.scrollIntoView({ block: 'nearest' });
  }, [open, active]);

  const openList = () => {
    const idx = options.findIndex((o) => o.value === value);
    setActiveIndex(idx >= 0 ? idx : 0);
    setOpen(true);
  };

  const choose = (next: string) => {
    setOpen(false);
    if (next !== value) onChange(next);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!open) {
        openList();
        return;
      }
      if (last < 0) return;
      setActiveIndex((prev) => {
        const from = Math.min(Math.max(prev, 0), last);
        if (e.key === 'ArrowDown') return from >= last ? 0 : from + 1;
        return from <= 0 ? last : from - 1;
      });
    } else if (e.key === 'Home' && open) {
      e.preventDefault();
      setActiveIndex(0);
    } else if (e.key === 'End' && open) {
      e.preventDefault();
      setActiveIndex(last);
    } else if ((e.key === 'Enter' || e.key === ' ') && open) {
      e.preventDefault();
      const opt = options[active];
      if (opt) choose(opt.value);
    } else if (e.key === 'Tab' && open) {
      setOpen(false);
    }
  };

  return (
    <div
      className={`filter-control is-select${controlClassName ? ` ${controlClassName}` : ''}${open ? ' is-open' : ''}`}
      data-active={value ? 'true' : 'false'}
      ref={wrapRef}
    >
      <button
        type="button"
        className="filter-select"
        role="combobox"
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-activedescendant={open && options.length ? optionId(active) : undefined}
        title={selected?.label}
        onClick={() => {
          if (open) setOpen(false);
          else openList();
        }}
        onKeyDown={onKeyDown}
      >
        <span className="filter-select-label">{selected?.label ?? ''}</span>
      </button>
      <ChevronDown size={14} strokeWidth={1.8} className="filter-chevron" aria-hidden="true" />

      {open && (
        <ul
          className={`select-menu${align === 'end' ? ' is-end' : ''}`}
          id={listId}
          role="listbox"
          aria-label={label}
        >
          {options.map((opt, i) => {
            const isSelected = opt.value === value;
            return (
              <li
                key={opt.value || '__all__'}
                ref={(el) => {
                  optionRefs.current[i] = el;
                }}
                id={optionId(i)}
                role="option"
                aria-selected={isSelected}
                className={`select-option${i === active ? ' is-active' : ''}${isSelected ? ' is-selected' : ''}`}
                onMouseDown={(e) => e.preventDefault()}
                onMouseEnter={() => setActiveIndex(i)}
                onClick={() => choose(opt.value)}
              >
                <span className="select-option-label">{opt.label}</span>
                {isSelected && <Check size={14} strokeWidth={2.4} aria-hidden="true" />}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
