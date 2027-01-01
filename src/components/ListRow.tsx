import { Copy } from 'lucide-react';
import { STATUS } from '../lib/constants';
import { formatDateTime, relTime, statusBadgeWidth } from '../lib/format';
import { fitTags, shortLocation } from '../lib/selectors';
import { CompletenessPips } from './widgets/CompletenessPips';
import { EntryActions, PriorityBadge, SourceBadge, StatusBadge, stop } from './atoms';
import type { EntryProps } from './GridCard';

const tagWidth = (tag: string): number => Math.max(28, Math.round(tag.length * 5.0 + 14));

/** Preview row (fluid width, 52px tall) used in List mode. */
export function ListRow({ item, selected, opening, now, onSelect, onDetail, onOpen, onFix, onCopy, onEdit, onDelete }: EntryProps) {
  const missing = item.locationStatus === 'missing';
  const st = STATUS[item.locationStatus];
  const bw = statusBadgeWidth(st.label, 9, true);
  const path = shortLocation(item);
  const { shown, more } = fitTags(item.tags, { maxChips: 4, maxWidth: 342, widthOf: tagWidth, reserveMore: 20 });
  const lastLabel = item.lastOpenedAt ? relTime(item.lastOpenedAt, now) : 'Belum dibuka';
  const lastTitle = item.lastOpenedAt ? `Terakhir dibuka: ${formatDateTime(item.lastOpenedAt)}` : 'Belum pernah dibuka';

  return (
    <article
      className={`row${missing ? ' is-missing' : ''}${selected ? ' is-selected' : ''}`}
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
      <span className="row-ext"><SourceBadge item={item} size={34} /></span>

      <div className="row-main">
        <div className="row-title-line">
          <h3 className="row-name" title={item.name}>{item.name}</h3>
          {item.priority === 'urgent' && <PriorityBadge priority="urgent" className="row-priority" />}
        </div>
        <div className="row-job" title={item.job}>{item.job}</div>
      </div>

      <div className="row-meta">
        <span className="row-status" style={{ width: bw }}>
          <StatusBadge status={item.locationStatus} size={9} height={20} />
        </span>
        <span className="row-last" title={lastTitle}>{lastLabel}</span>
      </div>

      <div className="row-loc">
        <div className="row-path-line">
          <span className={`row-path${missing ? ' is-missing' : ''}`} title={item.locationPath}>{path}</span>
          <button
            type="button"
            className={`row-copy${missing ? ' is-missing' : ''}`}
            aria-label="Salin lokasi"
            title="Salin lokasi"
            onClick={(e) => { stop(e); onCopy(item); }}
            onDoubleClick={stop}
          >
            <Copy size={13} strokeWidth={1.6} aria-hidden="true" />
          </button>
        </div>

        <div className="row-tags">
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
      </div>

      <div className="row-usage">
        <span className={`row-opens${item.openCount > 0 ? ' has-opens' : ''}`}>
          {item.openCount > 0 ? `Dibuka ${item.openCount}×` : 'Belum dibuka'}
        </span>
        <CompletenessPips item={item} className="row-pips" />
      </div>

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
