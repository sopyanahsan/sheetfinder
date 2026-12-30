import { useRef } from 'react';
import { LoaderCircle, ShieldCheck, Trash2 } from 'lucide-react';
import { useEscape, useFocusTrap } from '../lib/hooks';
import type { SpreadsheetItem } from '../lib/types';

export interface ConfirmDeleteModalProps {
  item: SpreadsheetItem;
  deleting: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

/** Confirmation dialog for permanent deletion of a catalog entry (440px, radius 24). */
export function ConfirmDeleteModal({ item, deleting, onCancel, onConfirm }: ConfirmDeleteModalProps) {
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const cancelRef = useRef<HTMLButtonElement | null>(null);
  useFocusTrap(dialogRef, true, cancelRef);
  useEscape(!deleting, onCancel);

  return (
    <div
      className="overlay overlay-confirm"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !deleting) onCancel();
      }}
    >
      <div
        className="confirm-modal"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="sf-del-title"
        aria-describedby="sf-del-desc"
        ref={dialogRef}
        tabIndex={-1}
      >
        <div className="confirm-icon is-danger" aria-hidden="true">
          <Trash2 size={20} strokeWidth={1.9} />
        </div>
        <h2 className="confirm-title" id="sf-del-title">Hapus spreadsheet ini?</h2>
        <p className="confirm-text" id="sf-del-desc">
          <strong>{item.name}</strong> untuk pekerjaan <strong>{item.job}</strong> akan dihapus dari katalog.
          Tindakan ini tidak bisa dibatalkan.
        </p>
        <p className="confirm-note">
          <ShieldCheck size={13} strokeWidth={1.8} aria-hidden="true" />
          File asli di disk/link tidak tersentuh.
        </p>
        <div className="confirm-actions">
          <button type="button" className="btn-ghost" ref={cancelRef} onClick={onCancel} disabled={deleting}>Batal</button>
          <button type="button" className="btn-danger" onClick={onConfirm} disabled={deleting} aria-busy={deleting}>
            {deleting ? (
              <LoaderCircle size={14} strokeWidth={2.2} className="spin" aria-hidden="true" />
            ) : (
              <Trash2 size={13} strokeWidth={2} aria-hidden="true" />
            )}
            {deleting ? 'Menghapus…' : 'Hapus permanen'}
          </button>
        </div>
      </div>
    </div>
  );
}
