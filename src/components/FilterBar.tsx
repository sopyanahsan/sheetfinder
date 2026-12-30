import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { Search, Settings2, X } from 'lucide-react';
import { STATUS } from '../lib/constants';
import type { FilterState, LocationStatus } from '../lib/types';
import { FilterSelect } from './FilterSelect';

export interface FilterBarProps {
  filters: FilterState;
  activeFilters: number;
  jobs: string[];
  tags: string[];
  searchInputRef?: RefObject<HTMLInputElement | null>;
  onQueryChange: (query: string) => void;
  onJobChange: (job: string) => void;
  onStatusChange: (status: '' | LocationStatus) => void;
  onTagChange: (tag: string) => void;
  /** Opens the "Kelola Pekerjaan" dialog (add / rename / delete jobs). */
  onManageJobs?: () => void;
}

const STATUS_OPTIONS: LocationStatus[] = ['ok', 'link', 'missing', 'unchecked'];
const SEARCH_DEBOUNCE_MS = 150;

/** Active filters badge + 3 dropdowns + debounced search (150 ms). */
export function FilterBar({
  filters,
  activeFilters,
  jobs,
  tags,
  searchInputRef,
  onQueryChange,
  onJobChange,
  onStatusChange,
  onTagChange,
  onManageJobs,
}: FilterBarProps) {
  const [text, setText] = useState(filters.query);
  const lastEmitted = useRef(filters.query);
  const onQueryRef = useRef(onQueryChange);
  onQueryRef.current = onQueryChange;

  // External changes (Reset, keyboard shortcut, tag/job chips) replace the text immediately;
  // echoes of our own debounced emits never clobber what the user is still typing.
  useEffect(() => {
    if (filters.query !== lastEmitted.current) {
      lastEmitted.current = filters.query;
      setText(filters.query);
    }
  }, [filters.query]);

  useEffect(() => {
    if (text === lastEmitted.current) return;
    const timer = setTimeout(() => {
      lastEmitted.current = text;
      onQueryRef.current(text);
    }, SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [text]);

  const commitNow = (next: string) => {
    lastEmitted.current = next;
    setText(next);
    if (next !== filters.query) onQueryRef.current(next);
  };

  const hasQuery = filters.query.length > 0;

  const jobOptions = useMemo(
    () => [{ value: '', label: 'Semua pekerjaan' }, ...jobs.map((j) => ({ value: j, label: j }))],
    [jobs],
  );
  const statusOptions = useMemo(
    () => [{ value: '', label: 'Semua status' }, ...STATUS_OPTIONS.map((s) => ({ value: s, label: STATUS[s].label }))],
    [],
  );
  const tagOptions = useMemo(
    () => [{ value: '', label: 'Semua tag' }, ...tags.map((t) => ({ value: t, label: t }))],
    [tags],
  );

  return (
    <div className="filter-bar" role="search" aria-label="Filter spreadsheet">
      <span className="filter-label" aria-hidden="true">Active filters</span>
      <span className="filter-count" data-active={activeFilters > 0 ? 'true' : 'false'} aria-label={`${activeFilters} filter aktif`}>
        {activeFilters}
      </span>

      <FilterSelect
        label="Filter pekerjaan"
        value={filters.job}
        options={jobOptions}
        onChange={onJobChange}
        controlClassName="is-job"
      />

      {onManageJobs && (
        <button
          type="button"
          className="filter-manage"
          onClick={onManageJobs}
          aria-label="Kelola daftar pekerjaan"
          title="Kelola pekerjaan / proyek (tambah, ganti nama, hapus)"
        >
          <Settings2 size={15} strokeWidth={1.9} aria-hidden="true" />
        </button>
      )}

      <FilterSelect
        label="Filter status"
        value={filters.status}
        options={statusOptions}
        onChange={(next) => onStatusChange(next as '' | LocationStatus)}
        align="end"
        controlClassName="is-status"
      />

      <FilterSelect
        label="Filter tag"
        value={filters.tag}
        options={tagOptions}
        onChange={onTagChange}
        align="end"
        controlClassName="is-tag"
      />

      <div className={`filter-control is-search${hasQuery ? ' has-query' : ''}`}>
        <Search size={14} strokeWidth={1.9} className="filter-search-icon" aria-hidden="true" />
        <input
          ref={searchInputRef}
          type="text"
          className="filter-input"
          placeholder="Cari nama, pekerjaan, tag, path…"
          aria-label="Cari spreadsheet"
          value={text}
          autoComplete="off"
          spellCheck={false}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              commitNow(text);
            } else if (e.key === 'Escape' && text) {
              e.preventDefault();
              e.stopPropagation();
              commitNow('');
            }
          }}
        />
        {text && (
          <button
            type="button"
            className="filter-clear"
            aria-label="Hapus pencarian"
            title="Hapus pencarian"
            onClick={() => {
              commitNow('');
              searchInputRef?.current?.focus();
            }}
          >
            <X size={14} strokeWidth={2} aria-hidden="true" />
          </button>
        )}
      </div>
    </div>
  );
}
