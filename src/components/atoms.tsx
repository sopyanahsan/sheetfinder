import type { CSSProperties, MouseEvent } from 'react';
import { ArrowUpRight, Copy, Flame, LoaderCircle, Pencil, Trash2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { extStyle, STATUS } from '../lib/constants';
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
  const urgent = priority === 'urgent';
  return (
    <Badge
      variant="outline"
      className={`priority-badge ${urgent ? 'is-urgent' : 'is-normal'}${dark ? ' is-dark' : ''}${className ? ` ${className}` : ''}`}
      title={urgent ? 'Urgent — pekerjaan penting' : 'Pekerjaan biasa'}
      data-priority={priority}
    >
      {urgent && <Flame size={10} strokeWidth={2.4} aria-hidden="true" />}
      {urgent ? 'Urgent' : 'Biasa'}
    </Badge>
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
