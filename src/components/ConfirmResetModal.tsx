import { useRef, useState } from 'react';
import { ArrowRight, TriangleAlert } from 'lucide-react';
import { useEscape, useFocusTrap } from '../lib/hooks';

export const RESET_CONFIRM_PHRASE = 'RESET WORKSPACE';

export interface ConfirmResetModalProps {
  /** Workspace id that will be replaced (shown so the user can copy it first). */
  workspaceId: string | null;
  onCancel: () => void;
  onContinue: () => void;
}

/**
 * Step 1 of "Reset Workspace": typed confirmation in the style of destructive repository
 * dialogs. The continue button stays disabled until the exact phrase is typed, then step 2 asks
 * for a hold-button confirmation. Data of the old workspace is NOT deleted from the database.
 */
export function ConfirmResetModal({ workspaceId, onCancel, onContinue }: ConfirmResetModalProps) {
  const [phrase, setPhrase] = useState('');
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const canContinue = phrase.trim() === RESET_CONFIRM_PHRASE;
  useFocusTrap(dialogRef, true, inputRef);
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
          Workspace di browser ini akan diganti dengan yang kosong. Data lama tidak dihapus dari
          database dan bisa dibuka lewat tautan lama.
        </p>
        {workspaceId && (
          <p className="confirm-note">
            <span>Workspace sekarang: <code className="ws-code">{workspaceId}</code></span>
          </p>
        )}
        <label className="confirm-instruction" htmlFor="sf-reset-confirm">
          Untuk konfirmasi, ketik <strong>{RESET_CONFIRM_PHRASE}</strong> di kotak bawah.
        </label>
        <input
          ref={inputRef}
          id="sf-reset-confirm"
          className={`confirm-input${canContinue ? ' is-valid' : ''}`}
          type="text"
          value={phrase}
          autoComplete="off"
          spellCheck={false}
          placeholder={RESET_CONFIRM_PHRASE}
          aria-label={`Ketik ${RESET_CONFIRM_PHRASE} untuk konfirmasi`}
          onChange={(e) => setPhrase(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && canContinue) {
              e.preventDefault();
              onContinue();
            }
          }}
        />
        <div className="confirm-actions">
          <button type="button" className="btn-ghost" onClick={onCancel}>Batal</button>
          <button type="button" className="btn-danger" onClick={onContinue} disabled={!canContinue}>
            <ArrowRight size={13} strokeWidth={2.2} aria-hidden="true" />
            Lanjutkan
          </button>
        </div>
      </div>
    </div>
  );
}
