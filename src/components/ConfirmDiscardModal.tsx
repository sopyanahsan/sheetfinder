import { useRef } from 'react';
import { AlertTriangle, ShieldCheck, X } from 'lucide-react';
import { useEscape, useFocusTrap } from '../lib/hooks';

export interface ConfirmDiscardModalProps {
  mode: 'add' | 'edit';
  /** Draft name, used to make the edit-mode message specific. */
  name: string;
  onCancel: () => void;
  onDiscard: () => void;
}

/**
 * In-app confirmation stacked above a dirty add/edit form (440px, radius 24). Focus starts on
 * "Kembali mengedit" so Enter/Escape never discards unsaved input by accident.
 */
export function ConfirmDiscardModal({ mode, name, onCancel, onDiscard }: ConfirmDiscardModalProps) {
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const cancelRef = useRef<HTMLButtonElement | null>(null);
  useFocusTrap(dialogRef, true, cancelRef);
  useEscape(true, onCancel);

  const trimmed = name.trim();
  const message = mode === 'edit' && trimmed
    ? <>Perubahan pada <strong>{trimmed}</strong> belum disimpan dan akan hilang kalau formulir ditutup.</>
    : <>Isian formulir belum disimpan dan akan hilang kalau formulir ditutup.</>;

  return (
    <div
      className="overlay overlay-confirm overlay-stacked"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
    >
      <div
        className="confirm-modal"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="sf-discard-title"
        aria-describedby="sf-discard-desc"
        ref={dialogRef}
        tabIndex={-1}
      >
        <div className="confirm-icon is-warn" aria-hidden="true">
          <AlertTriangle size={20} strokeWidth={1.9} />
        </div>
        <h2 className="confirm-title" id="sf-discard-title">Tutup formulir?</h2>
        <p className="confirm-text" id="sf-discard-desc">{message}</p>
        <p className="confirm-note">
          <ShieldCheck size={13} strokeWidth={1.8} aria-hidden="true" />
          Data yang sudah tersimpan di katalog tidak terpengaruh.
        </p>
        <div className="confirm-actions">
          <button type="button" className="btn-ghost" ref={cancelRef} onClick={onCancel}>Kembali mengedit</button>
          <button type="button" className="btn-danger" onClick={onDiscard}>
            <X size={13} strokeWidth={2.2} aria-hidden="true" />
            Buang perubahan
          </button>
        </div>
      </div>
    </div>
  );
}
