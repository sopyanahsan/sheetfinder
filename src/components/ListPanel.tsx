import { Download, Grid2x2, List, RefreshCw } from 'lucide-react';
import { TABS } from '../lib/constants';
import type { EmptyKind, TabCounts } from '../lib/selectors';
import type { LayoutMode, SpreadsheetItem, TabId, ViewId } from '../lib/types';
import { GridCard } from './GridCard';
import { ListRow } from './ListRow';
import { EmptyState, PanelSkeleton } from './EmptyState';
import DotField from './kokonutui/dot-field';

export interface ListPanelProps {
  title: string;
  rows: SpreadsheetItem[];
  view: ViewId;
  tab: TabId;
  tabCounts: TabCounts;
  layout: LayoutMode;
  selectedId: number | null;
  openingId: number | null;
  now: number;
  loading: boolean;
  error: boolean;
  emptyKind: EmptyKind;
  canReset: boolean;
  verifying: boolean;
  onTab: (tab: TabId) => void;
  onLayout: (mode: LayoutMode) => void;
  onExportCsv: () => void;
  onReset: () => void;
  onRetry: () => void;
  onShowAll: () => void;
  onVerify: () => void;
  onAdd: () => void;
  onSelect: (id: number) => void;
  onDetail: (item: SpreadsheetItem) => void;
  onOpen: (item: SpreadsheetItem) => void;
  onFix: (item: SpreadsheetItem) => void;
  onCopy: (item: SpreadsheetItem) => void;
  onEdit: (item: SpreadsheetItem) => void;
  onDelete: (item: SpreadsheetItem) => void;
}

/** Full-width light panel: notch tabs, title + count, Grid/List toggle, export/reset, scrollable rows. */
export function ListPanel(props: ListPanelProps) {
  const {
    title, rows, view, tab, tabCounts, layout, selectedId, openingId, now,
    loading, error, emptyKind, canReset, verifying,
    onTab, onLayout, onExportCsv, onReset, onRetry, onShowAll, onVerify, onAdd,
    onSelect, onDetail, onOpen, onFix, onCopy, onEdit, onDelete,
  } = props;

  const showSkeleton = loading;
  const showEmpty = !loading && emptyKind !== null;
  const tabCount = (id: TabId): number => (id === 'all' ? tabCounts.all : id === 'verified' ? tabCounts.verified : tabCounts.missing);

  return (
    <DotField
      className="panel panel-dot-field"
      spacing={18}
      seed={11}
      role="region"
      aria-label={`Daftar ${title}`}
      aria-busy={showSkeleton}
    >
      {/* Top row: title + count on the left, notch tabs centered (hanging from the panel edge), tools on the right */}
      <div className="panel-top">
        <div className="panel-head">
          <h2 className="panel-title" title={title}>{title}</h2>
          <span className="panel-count" aria-live="polite" data-count={rows.length}>{rows.length} item</span>
        </div>

        <div className="notch" role="tablist" aria-label="Filter status lokasi">
          <span className="notch-ear is-left" aria-hidden="true" />
          <span className="notch-ear is-right" aria-hidden="true" />
          {TABS.map((t) => {
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={active}
                className={`notch-tab${active ? ' is-active' : ''}`}
                style={{ width: t.width }}
                data-tab={t.id}
                onClick={() => onTab(t.id)}
              >
                {t.label} · {tabCount(t.id)}
              </button>
            );
          })}
        </div>

        <div className="panel-tools">
          <div className="layout-toggle" role="group" aria-label="Mode tampilan">
            <button
              type="button"
              className={`layout-seg${layout === 'grid' ? ' is-active' : ''}`}
              aria-pressed={layout === 'grid'}
              aria-label="Tampilan grid"
              title="Tampilan grid"
              onClick={() => onLayout('grid')}
            >
              <Grid2x2 size={12} strokeWidth={1.8} aria-hidden="true" />
              Grid
            </button>
            <button
              type="button"
              className={`layout-seg${layout === 'list' ? ' is-active' : ''}`}
              aria-pressed={layout === 'list'}
              aria-label="Tampilan list"
              title="Tampilan list"
              onClick={() => onLayout('list')}
            >
              <List size={12} strokeWidth={1.9} aria-hidden="true" />
              List
            </button>
          </div>

          <button
            type="button"
            className="panel-icon-btn panel-export"
            onClick={onExportCsv}
            disabled={showSkeleton || error || rows.length === 0}
            aria-label="Ekspor CSV"
            title={rows.length ? `Ekspor ${rows.length} baris yang sedang tampil ke CSV` : 'Tidak ada baris untuk diekspor'}
          >
            <Download size={14} strokeWidth={1.7} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="panel-icon-btn panel-reset"
            onClick={onReset}
            disabled={!canReset}
            aria-label="Reset filter"
            title="Reset filter, tab, dan urutan ke default"
          >
            <RefreshCw size={14} strokeWidth={1.7} aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Body */}
      {showSkeleton ? (
        <div className="panel-body is-static">
          <PanelSkeleton layout={layout} count={8} />
        </div>
      ) : error && rows.length === 0 ? (
        <div className="panel-body is-static">
          <EmptyState
            kind="error"
            view={view}
            onReset={onReset}
            onAdd={onAdd}
            onShowAll={onShowAll}
            onVerify={onVerify}
            onRetry={onRetry}
          />
        </div>
      ) : showEmpty && emptyKind ? (
        <div className="panel-body is-static">
          <EmptyState
            kind={emptyKind}
            view={view}
            verifying={verifying}
            onReset={onReset}
            onAdd={onAdd}
            onShowAll={onShowAll}
            onVerify={onVerify}
            onRetry={onRetry}
          />
        </div>
      ) : (
        <div className={`panel-body${layout === 'grid' ? ' is-grid' : ' is-list'}`} tabIndex={-1}>
          {layout === 'grid' ? (
            <div className="cards" role="list" aria-label="Spreadsheet (grid)">
              {rows.map((item) => (
                <GridCard
                  key={item.id}
                  item={item}
                  selected={selectedId === item.id}
                  opening={openingId === item.id}
                  now={now}
                  onSelect={onSelect}
                  onDetail={onDetail}
                  onOpen={onOpen}
                  onFix={onFix}
                  onCopy={onCopy}
                  onEdit={onEdit}
                  onDelete={onDelete}
                />
              ))}
            </div>
          ) : (
            <div className="rows" role="list" aria-label="Spreadsheet (list)">
              {rows.map((item) => (
                <ListRow
                  key={item.id}
                  item={item}
                  selected={selectedId === item.id}
                  opening={openingId === item.id}
                  now={now}
                  onSelect={onSelect}
                  onDetail={onDetail}
                  onOpen={onOpen}
                  onFix={onFix}
                  onCopy={onCopy}
                  onEdit={onEdit}
                  onDelete={onDelete}
                />
              ))}
            </div>
          )}
        </div>
      )}
      {!showSkeleton && !showEmpty && layout === 'list' && <div className="panel-list-fade" aria-hidden="true" />}
    </DotField>
  );
}
