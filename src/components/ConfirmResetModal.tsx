import { useRef } from 'react';
import { LoaderCircle, RotateCcw, TriangleAlert } from 'lucide-react';
import { useEscape, useFocusTrap } from '../lib/hooks';

export interface ConfirmResetModalProps {
  /** Workspace id that will be replaced (shown so the user can copy it first). */
  workspaceId: string | null;
  busy: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

/**
 * Confirmation dialog for "Reset Workspace": forgets this browser's workspace id and creates a
 * brand-new empty workspace. Data of the old workspace is NOT deleted from the database; it can
 * still be reached with its link. Same 440px alertdialog styling as the delete confirmation.
 */
export function ConfirmResetModal({ workspaceId, busy, onCancel, onConfirm }: ConfirmResetModalProps) {
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const cancelRef = useRef<HTMLButtonElement | null>(null);
  useFocusTrap(dialogRef, true, cancelRef);
  useEscape(!busy, onCancel);

  return (
    <div
      className="overlay overlay-stacked"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !busy) onCancel();
      }}
    >
      <div
        className="confirm-modal"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="sf-reset-title"
        aria-describedby="sf-reset-desc"
        ref={dialogRef}
        tabIndex={-1}
      >
        <div className="confirm-icon is-warn" aria-hidden="true">
          <TriangleAlert size={20} strokeWidth={1.9} />
        </div>
        <h2 className="confirm-title" id="sf-reset-title">Reset workspace ini?</h2>
        <p className="confirm-text" id="sf-reset-desc">
          SheetFinder akan melupakan workspace ini di browser ini dan membuat workspace baru yang kosong.
          Data lama tidak dihapus dari database — kamu bisa membukanya lagi lewat tautan workspace lama.
        </p>
        {workspaceId && (
          <p className="confirm-note">
            <span>Workspace sekarang: <code className="ws-code">{workspaceId}</code></span>
          </p>
        )}
        <div className="confirm-actions">
          <button type="button" className="btn-ghost" ref={cancelRef} onClick={onCancel} disabled={busy}>Batal</button>
          <button type="button" className="btn-danger" onClick={onConfirm} disabled={busy} aria-busy={busy}>
            {busy ? (
              <LoaderCircle size={14} strokeWidth={2.2} className="spin" aria-hidden="true" />
            ) : (
              <RotateCcw size={13} strokeWidth={2} aria-hidden="true" />
            )}
            {busy ? 'Mereset…' : 'Reset workspace'}
          </button>
        </div>
      </div>
    </div>
  );
}
