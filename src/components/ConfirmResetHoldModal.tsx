import { useRef } from 'react';
import { LoaderCircle, TriangleAlert } from 'lucide-react';
import HoldButton from './kokonutui/hold-button';
import { useEscape, useFocusTrap } from '../lib/hooks';

export interface ConfirmResetHoldModalProps {
  workspaceId: string | null;
  busy: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

/**
 * Step 2 of "Reset Workspace": final confirmation using the Kokonut UI Hold Button. The reset only
 * runs after the user holds the button for the full duration; a click or early release drains back
 * and does nothing.
 */
export function ConfirmResetHoldModal({ workspaceId, busy, onCancel, onConfirm }: ConfirmResetHoldModalProps) {
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const cancelRef = useRef<HTMLButtonElement | null>(null);
  useFocusTrap(dialogRef, !busy, cancelRef);
  useEscape(!busy, () => {
    if (!busy) onCancel();
  });

  return (
    <div
      className="overlay overlay-stacked"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !busy) onCancel();
      }}
    >
      <div
        className="confirm-modal reset-hold-modal"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="sf-reset-hold-title"
        aria-describedby="sf-reset-hold-desc"
        ref={dialogRef}
        tabIndex={-1}
      >
        <div className="confirm-icon is-danger" aria-hidden="true">
          <TriangleAlert size={20} strokeWidth={1.9} />
        </div>
        <p className="confirm-step">Langkah 2 dari 2</p>
        <h2 className="confirm-title" id="sf-reset-hold-title">Konfirmasi reset workspace</h2>
        <p className="confirm-text" id="sf-reset-hold-desc">
          Tahan tombol selama 1,2 detik untuk menyelesaikan reset. Data lama tetap aman di database.
        </p>
        {workspaceId && (
          <p className="confirm-note">
            <span>Workspace sekarang: <code className="ws-code">{workspaceId}</code></span>
          </p>
        )}
        <div className="confirm-actions reset-hold-actions">
          <button type="button" className="btn-ghost" ref={cancelRef} onClick={onCancel} disabled={busy}>Batal</button>
          <HoldButton
            variant="red"
            className="confirm-hold-btn"
            holdDuration={1200}
            holdingLabel="Tetap tahan..."
            completeLabel={busy ? 'Mereset...' : 'Workspace direset'}
            onHoldComplete={onConfirm}
            disabled={busy}
            aria-label="Tahan untuk reset workspace"
          >
            {busy && <LoaderCircle size={13} strokeWidth={2.2} className="spin" aria-hidden="true" />}
            {busy ? 'Mereset...' : 'Tahan untuk reset workspace'}
          </HoldButton>
        </div>
      </div>
    </div>
  );
}
