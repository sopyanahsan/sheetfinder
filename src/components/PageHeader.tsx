import { useEffect, useRef } from 'react';
import { ArrowDownWideNarrow, Check, Link2, Plus } from 'lucide-react';
import { SORT_LABEL, SORT_OPTIONS } from '../lib/constants';
import type { SortId, ViewId } from '../lib/types';

export interface PageHeaderProps {
  title: string;
  view: ViewId;
  sort: SortId;
  sortOpen: boolean;
  onToggleSort: () => void;
  onCloseSort: () => void;
  onSelectSort: (sort: SortId) => void;
  onAdd: () => void;
  addButtonRef?: React.RefObject<HTMLButtonElement | null>;
  /** Copies the shareable workspace link (`?w=<uuid>`). */
  onCopyWorkspaceLink?: () => void;
}

/** Page title + sort popover + primary "Tambah spreadsheet" pill. */
export function PageHeader({ title, view, sort, sortOpen, onToggleSort, onCloseSort, onSelectSort, onAdd, addButtonRef, onCopyWorkspaceLink }: PageHeaderProps) {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const optionRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const locked = view === 'frequent';

  useEffect(() => {
    if (!sortOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) onCloseSort();
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onCloseSort();
      }
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('keydown', onKeyDown, true);
    const target = optionRefs.current[locked ? 'first' : sort];
    target?.focus({ preventScroll: true });
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('keydown', onKeyDown, true);
    };
  }, [sortOpen, sort, locked, onCloseSort]);

  return (
    <div className="page-header">
      <h1 className="page-title" title={title}>{title}</h1>
      <div className="page-header-actions" ref={wrapRef}>
        {onCopyWorkspaceLink && (
          <button
            type="button"
            className="share-btn"
            onClick={onCopyWorkspaceLink}
            aria-label="Salin Link Workspace"
            title="Salin tautan workspace ini untuk dibuka di perangkat/browser lain"
          >
            <Link2 size={13} strokeWidth={2} aria-hidden="true" />
            Salin Link Workspace
          </button>
        )}
        <button
          type="button"
          id="sort-button"
          className={`sort-btn${sortOpen ? ' is-open' : ''}`}
          onClick={onToggleSort}
          aria-label={`Urutkan daftar (saat ini: ${locked ? 'Sering Dibuka, terkunci' : SORT_LABEL[sort]})`}
          aria-haspopup="menu"
          aria-expanded={sortOpen}
          title={locked ? 'Sering Dibuka: urutan terkunci berdasarkan jumlah dibuka' : `Urutkan: ${SORT_LABEL[sort]}`}
        >
          <ArrowDownWideNarrow size={16} strokeWidth={1.9} aria-hidden="true" />
        </button>
        <button type="button" className="add-btn" onClick={onAdd} ref={addButtonRef} aria-label="Tambah spreadsheet" title="Tambah spreadsheet (N)">
          <Plus size={14} strokeWidth={2.4} className="add-btn-icon" aria-hidden="true" />
          Tambah spreadsheet
        </button>

        {sortOpen && (
          <div className="sort-menu" id="sort-menu" role="menu" aria-label="Urutkan daftar">
            {locked && (
              <p className="sort-note">Sering Dibuka diurutkan otomatis: jumlah dibuka terbanyak lebih dulu.</p>
            )}
            {SORT_OPTIONS.map((opt, i) => {
              const active = !locked && sort === opt.id;
              return (
                <button
                  key={opt.id}
                  ref={(el) => { optionRefs.current[opt.id] = el; if (i === 0) optionRefs.current.first = el; }}
                  type="button"
                  role="menuitemradio"
                  aria-checked={active}
                  className={`sort-option${active ? ' is-active' : ''}`}
                  disabled={locked}
                  onClick={() => onSelectSort(opt.id)}
                >
                  <span>{opt.label}</span>
                  {active && <Check size={14} strokeWidth={2.4} aria-hidden="true" />}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
