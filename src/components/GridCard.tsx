import { STATUS } from '../lib/constants';
import { formatDateTime, relTime } from '../lib/format';
import type { SpreadsheetItem } from '../lib/types';
import { fitTags, shortLocation } from '../lib/selectors';
import { CompletenessPips } from './widgets/CompletenessPips';
import { EntryActions, PriorityBadge, SourceBadge, StatusBadge } from './atoms';

export interface EntryProps {
  item: SpreadsheetItem;
  selected: boolean;
  opening: boolean;
  now: number;
  onSelect: (id: number) => void;
  /** Opens the detail/todolist popup for the entry. */
  onDetail: (item: SpreadsheetItem) => void;
  onOpen: (item: SpreadsheetItem) => void;
  onFix: (item: SpreadsheetItem) => void;
  onCopy: (item: SpreadsheetItem) => void;
  onEdit: (item: SpreadsheetItem) => void;
  onDelete: (item: SpreadsheetItem) => void;
}

const tagWidth = (tag: string): number => Math.max(30, Math.round(tag.length * 5.2 + 16));

/** Preview card (fluid width, 138px tall) used in Grid mode. */
export function GridCard({ item, selected, opening, now, onSelect, onDetail, onOpen, onFix, onCopy, onEdit, onDelete }: EntryProps) {
  const missing = item.locationStatus === 'missing';
  const st = STATUS[item.locationStatus];
  const path = shortLocation(item);
  const { shown, more } = fitTags(item.tags, { maxChips: 3, maxWidth: 189, widthOf: tagWidth });
  const statText = item.openCount > 0 && item.lastOpenedAt
    ? `${relTime(item.lastOpenedAt, now)} · ${item.openCount}×`
    : item.openCount > 0
      ? `Dibuka ${item.openCount}×`
      : 'Belum dibuka';
  const statTitle = item.lastOpenedAt
    ? `Terakhir dibuka: ${formatDateTime(item.lastOpenedAt)}`
    : 'Belum pernah dibuka';

  return (
    <article
      className={`card${missing ? ' is-missing' : ''}${selected ? ' is-selected' : ''}`}
      data-id={item.id}
      data-selected={selected ? 'true' : 'false'}
      data-status={item.locationStatus}
      aria-label={`${item.name} — ${item.job} — ${st.label}`}
      tabIndex={selected ? 0 : -1}
      onClick={() => {
        onSelect(item.id);
        onDetail(item);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && e.target === e.currentTarget) {
          e.preventDefault();
          onDetail(item);
        }
      }}
    >
      <span className="card-ext"><SourceBadge item={item} size={34} /></span>
      <div className="card-title-line">
        <h3 className="card-name" title={item.name}>{item.name}</h3>
        {item.priority === 'urgent' && <PriorityBadge priority="urgent" className="card-priority" />}
      </div>
      <div className="card-job" title={item.job}>{item.job}</div>
      <StatusBadge status={item.locationStatus} size={9} height={20} className="card-status" />

      <div className={`path-box${missing ? ' is-missing' : ''}`} title={item.locationPath}>
        <span className="path-text">{path}</span>
      </div>

      <div className="card-tags">
        {shown.length === 0 ? (
          <span className="tags-empty">Tanpa tag</span>
        ) : (
          <>
            {shown.map(({ tag, width }) => (
              <span key={tag} className="tag-chip" style={{ width }} title={tag}>{tag}</span>
            ))}
            {more > 0 && <span className="tags-more">+{more}</span>}
          </>
        )}
      </div>

      <CompletenessPips item={item} className="card-pips" />
      <span className="card-divider" aria-hidden="true" />

      <span className="card-stat" title={statTitle}>{statText}</span>
      <EntryActions
        item={item}
        opening={opening}
        onOpen={onOpen}
        onFix={onFix}
        onCopy={onCopy}
        onEdit={onEdit}
        onDelete={onDelete}
      />
    </article>
  );
}
