import { CircleAlert, CircleCheck, Info, X } from 'lucide-react';
import type { ToastMessage } from '../lib/types';

export interface ToastProps {
  toast: ToastMessage | null;
  onClose: () => void;
}

/** Bottom-center toast (max ~460px wide, radius 22). Success/info use role=status, error role=alert. */
export function Toast({ toast, onClose }: ToastProps) {
  return (
    <div className="toast-region" aria-live="polite" aria-atomic="true">
      {toast && (
        <div
          key={toast.id}
          className={`toast is-${toast.kind}`}
          role={toast.kind === 'error' ? 'alert' : 'status'}
          data-kind={toast.kind}
        >
          <span className="toast-icon" aria-hidden="true">
            {toast.kind === 'success' && <CircleCheck size={15} strokeWidth={2.2} />}
            {toast.kind === 'info' && <Info size={15} strokeWidth={2.2} />}
            {toast.kind === 'error' && <CircleAlert size={15} strokeWidth={2.2} />}
          </span>
          <span className="toast-text">{toast.text}</span>
          <button type="button" className="toast-close" onClick={onClose} aria-label="Tutup notifikasi" title="Tutup">
            <X size={13} strokeWidth={2} aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
}
