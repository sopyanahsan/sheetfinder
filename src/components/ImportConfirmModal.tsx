import { useRef } from 'react';
import { FileJson, LoaderCircle } from 'lucide-react';
import { formatDateTime } from '../lib/format';
import { useEscape, useFocusTrap } from '../lib/hooks';

export interface PendingImport {
  filename: string;
  items: unknown[];
  exportedAt?: string;
}

export interface ImportConfirmModalProps {
  backup: PendingImport;
  busy: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

/** Confirmation before merging a backup JSON into the local database. */
export function ImportConfirmModal({ backup, busy, onCancel, onConfirm }: ImportConfirmModalProps) {
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const cancelRef = useRef<HTMLButtonElement | null>(null);
  useFocusTrap(dialogRef, true, cancelRef);
  useEscape(!busy, onCancel);
  const n = backup.items.length;

  return (
    <div
      className="overlay overlay-confirm"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !busy) onCancel();
      }}
    >
      <div
        className="confirm-modal"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="sf-import-title"
        aria-describedby="sf-import-desc"
        ref={dialogRef}
        tabIndex={-1}
      >
        <div className="confirm-icon is-lime" aria-hidden="true">
          <FileJson size={20} strokeWidth={1.9} />
        </div>
        <h2 className="confirm-title" id="sf-import-title">Impor backup JSON?</h2>
        <p className="confirm-text" id="sf-import-desc">
          <strong>{backup.filename}</strong> berisi <strong>{n} entri</strong>
          {backup.exportedAt ? ` (diekspor ${formatDateTime(backup.exportedAt)})` : ''}. Mode merge: entri dengan
          lokasi yang sudah tercatat akan dilewati, entri tidak valid dihitung lalu diabaikan.
        </p>
        <p className="confirm-note">
          <FileJson size={13} strokeWidth={1.8} aria-hidden="true" />
          Tidak ada data yang dihapus atau ditimpa.
        </p>
        <div className="confirm-actions">
          <button type="button" className="btn-ghost" ref={cancelRef} onClick={onCancel} disabled={busy}>Batal</button>
          <button type="button" className="btn-lime" onClick={onConfirm} disabled={busy || n === 0} aria-busy={busy}>
            {busy ? (
              <LoaderCircle size={14} strokeWidth={2.2} className="spin" aria-hidden="true" />
            ) : (
              <FileJson size={14} strokeWidth={2} aria-hidden="true" />
            )}
            {busy ? 'Mengimpor…' : `Impor ${n} entri`}
          </button>
        </div>
      </div>
    </div>
  );
}
