import type { CSSProperties, MouseEvent } from 'react';
import { ArrowUpRight, Copy, LoaderCircle, Pencil, Trash2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { extStyle, PRIORITY_LABEL, PRIORITY_LEVELS, STATUS } from '../lib/constants';
import { statusBadgeWidth } from '../lib/format';
import { detectLinkKind, linkKindLabel } from '../lib/link';
import type { LocationStatus, Priority, SpreadsheetItem } from '../lib/types';
import { LinkKindIcon } from './LinkKindIcon';

export function stop(e: MouseEvent): void {
  e.stopPropagation();
}

export function ExtBadge({ ext, size = 34, className }: { ext: string; size?: number; className?: string }) {
  const label = String(ext || 'file').toUpperCase();
  const style = extStyle(label);
  return (
    <span
      className={`ext-badge${label.length > 3 ? ' is-long' : ''}${className ? ` ${className}` : ''}`}
      style={{ width: size, height: size, backgroundColor: style.bg, color: style.text, borderRadius: size >= 34 ? 10 : 8 }}
      aria-label={`Tipe ${label}`}
      title={`Tipe file: ${label}`}
    >
      {label}
    </span>
  );
}

/**
 * Type badge in cards/rows. Links get the auto-detected service logo (Google Sheets, Drive,
 * Docs, Slides, Forms, OneDrive, SharePoint, Dropbox, or generic link); legacy local files keep
 * their file-extension text badge.
 */
export function SourceBadge({
  item,
  size = 34,
}: {
  item: Pick<SpreadsheetItem, 'sourceType' | 'locationPath' | 'fileExt'>;
  size?: number;
}) {
  if (item.sourceType !== 'link') return <ExtBadge ext={item.fileExt} size={size} />;
  const kind = detectLinkKind(item.locationPath);
  const label = linkKindLabel(kind);
  return (
    <span
      className={`ext-badge link-badge is-${kind}${size < 34 ? ' is-small' : ''}`}
      style={{ width: size, height: size, borderRadius: size >= 34 ? 10 : 8 }}
      aria-label={`Tipe ${label}`}
      title={`Sumber: ${label}`}
      data-link-kind={kind}
    >
      <LinkKindIcon kind={kind} />
    </span>
  );
}

export function PriorityBadge({
  priority,
  dark = false,
  className,
}: {
  priority: Priority;
  dark?: boolean;
  className?: string;
}) {
  const variant = priority === 'urgent' ? 'destructive' : priority === 'biasa' ? 'secondary' : 'outline';
  return (
    <Badge
      variant={variant}
      className={`priority-badge is-${priority}${dark ? ' is-dark' : ''}${className ? ` ${className}` : ''}`}
      title={`Prioritas: ${PRIORITY_LABEL[priority]}`}
      data-priority={priority}
    >
      {PRIORITY_LABEL[priority]}
    </Badge>
  );
}

/** Badge-style priority picker shared by the add/edit form and the detail popup. */
export function PriorityPicker({
  value,
  onChange,
  disabled = false,
  labelId,
  className,
}: {
  value: Priority;
  onChange: (priority: Priority) => void;
  disabled?: boolean;
  labelId: string;
  className?: string;
}) {
  return (
    <div className={`priority-picker${className ? ` ${className}` : ''}`} role="group" aria-labelledby={labelId}>
      {PRIORITY_LEVELS.map(({ id, label }) => {
        const active = value === id;
        const variant = id === 'urgent' ? 'destructive' : id === 'biasa' ? 'secondary' : 'outline';
        return (
          <Badge
            key={id}
            asChild
            variant={variant}
            className={`priority-badge priority-pick is-${id} is-dark${active ? ' is-active' : ''}`}
            data-priority={id}
          >
            <button
              type="button"
              aria-pressed={active}
              disabled={disabled}
              onClick={() => onChange(id)}
            >
              {label}
            </button>
          </Badge>
        );
      })}
    </div>
  );
}

export function StatusBadge({
  status,
  size = 9,
  height = 20,
  className,
  style,
}: {
  status: LocationStatus;
  size?: number;
  height?: number;
  className?: string;
  style?: CSSProperties;
}) {
  const st = STATUS[status];
  const width = statusBadgeWidth(st.label, size, true);
  return (
    <span
      className={`status-badge${className ? ` ${className}` : ''}`}
      style={{
        width,
        height,
        borderRadius: height / 2,
        backgroundColor: st.liteBg,
        borderColor: st.liteBorder,
        color: st.liteText,
        fontSize: size,
        gap: 5,
        ...style,
      }}
      data-status={status}
    >
      <i className="status-dot" style={{ backgroundColor: st.liteDot }} aria-hidden="true" />
      {st.label}
    </span>
  );
}

export interface EntryActionsProps {
  item: SpreadsheetItem;
  opening: boolean;
  compact?: boolean;
  onOpen: (item: SpreadsheetItem) => void;
  onFix: (item: SpreadsheetItem) => void;
  onCopy: (item: SpreadsheetItem) => void;
  onEdit: (item: SpreadsheetItem) => void;
  onDelete: (item: SpreadsheetItem) => void;
}

/** Primary pill (Buka / Perbaiki) + Salin, Edit, Hapus round icon buttons. */
export function EntryActions({ item, opening, compact, onOpen, onFix, onCopy, onEdit, onDelete }: EntryActionsProps) {
  const missing = item.locationStatus === 'missing';
  return (
    <div className={`actions${compact ? ' actions-compact' : ''}`} onDoubleClick={stop}>
      {missing ? (
        <button
          type="button"
          className="primary-pill is-fix"
          onClick={(e) => { stop(e); onFix(item); }}
          aria-label={`Perbaiki lokasi ${item.name}`}
          title="Perbaiki lokasi file"
        >
          <Pencil size={11} strokeWidth={2.2} aria-hidden="true" />
          Perbaiki
        </button>
      ) : (
        <button
          type="button"
          className="primary-pill"
          disabled={opening}
          onClick={(e) => { stop(e); onOpen(item); }}
          aria-label={`Buka ${item.name}`}
          title={item.sourceType === 'link' ? 'Buka link di tab baru' : 'Buka file dengan aplikasi default'}
        >
          {opening ? (
            <LoaderCircle size={12} strokeWidth={2.2} className="spin" aria-hidden="true" />
          ) : (
            <ArrowUpRight size={12} strokeWidth={2.4} aria-hidden="true" />
          )}
          Buka
        </button>
      )}
      <button
        type="button"
        className="icon-action"
        aria-label="Salin lokasi"
        title="Salin lokasi"
        onClick={(e) => { stop(e); onCopy(item); }}
      >
        <Copy size={12} strokeWidth={1.9} aria-hidden="true" />
      </button>
      <button
        type="button"
        className="icon-action"
        aria-label="Edit spreadsheet"
        title="Edit spreadsheet"
        onClick={(e) => { stop(e); onEdit(item); }}
      >
        <Pencil size={12} strokeWidth={1.9} aria-hidden="true" />
      </button>
      <button
        type="button"
        className="icon-action is-danger"
        aria-label="Hapus spreadsheet"
        title="Hapus spreadsheet"
        onClick={(e) => { stop(e); onDelete(item); }}
      >
        <Trash2 size={12} strokeWidth={1.9} aria-hidden="true" />
      </button>
    </div>
  );
}
