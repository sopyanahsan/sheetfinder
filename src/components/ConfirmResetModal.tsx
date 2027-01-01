import { useRef } from 'react';
import { ArrowRight, TriangleAlert } from 'lucide-react';
import { useEscape, useFocusTrap } from '../lib/hooks';

export interface ConfirmResetModalProps {
  /** Workspace id that will be replaced (shown so the user can copy it first). */
  workspaceId: string | null;
  onCancel: () => void;
  onContinue: () => void;
}

/**
 * Step 1 of "Reset Workspace": explains what will happen and continues to the final hold-button
 * confirmation. Data of the old workspace is NOT deleted from the database; it can still be
 * reached with its link.
 */
export function ConfirmResetModal({ workspaceId, onCancel, onContinue }: ConfirmResetModalProps) {
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const cancelRef = useRef<HTMLButtonElement | null>(null);
  useFocusTrap(dialogRef, true, cancelRef);
  useEscape(true, onCancel);

  return (
    <div
      className="overlay overlay-stacked"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onCancel();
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
        <p className="confirm-step">Langkah 1 dari 2</p>
        <h2 className="confirm-title" id="sf-reset-title">Reset workspace ini?</h2>
        <p className="confirm-text" id="sf-reset-desc">
          SheetFinder akan mengeluarkan Anda dari workspace ini di browser ini dan membuat workspace
          baru yang kosong. Data lama tidak dihapus dari database — Anda tetap bisa membukanya lagi
          lewat tautan workspace lama.
        </p>
        {workspaceId && (
          <p className="confirm-note">
            <span>Workspace sekarang: <code className="ws-code">{workspaceId}</code></span>
          </p>
        )}
        <div className="confirm-actions">
          <button type="button" className="btn-ghost" ref={cancelRef} onClick={onCancel}>Batal</button>
          <button type="button" className="btn-danger" onClick={onContinue}>
            <ArrowRight size={13} strokeWidth={2.2} aria-hidden="true" />
            Lanjutkan
          </button>
        </div>
      </div>
    </div>
  );
}
