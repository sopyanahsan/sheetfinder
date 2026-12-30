import { useRef, useState } from 'react';
import { ArrowRightLeft, LoaderCircle, ShieldCheck, Trash2 } from 'lucide-react';
import { useEscape, useFocusTrap } from '../lib/hooks';
import type { Job } from '../lib/types';

export interface ConfirmJobDeleteModalProps {
  job: Job;
  /** Names of the other jobs entries can be moved to (never includes the job being deleted). */
  otherJobs: string[];
  busy: boolean;
  error: string | null;
  onCancel: () => void;
  onConfirm: (moveTo: string | null) => void;
}

/**
 * In-app confirmation for deleting a managed job (440px, radius 24). When spreadsheets still use
 * the job, a target picker picks where they move; without another job the confirm stays disabled.
 */
export function ConfirmJobDeleteModal({ job, otherJobs, busy, error, onCancel, onConfirm }: ConfirmJobDeleteModalProps) {
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const cancelRef = useRef<HTMLButtonElement | null>(null);
  const [target, setTarget] = useState(() => otherJobs[0] ?? '');
  useFocusTrap(dialogRef, true, cancelRef);
  useEscape(!busy, onCancel);

  const inUse = job.count > 0;
  const hasTarget = !inUse || (target !== '' && otherJobs.includes(target));
  const busyLabel = inUse ? 'Memindahkan…' : 'Menghapus…';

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
        aria-labelledby="sf-job-del-title"
        aria-describedby="sf-job-del-desc"
        ref={dialogRef}
        tabIndex={-1}
      >
        <div className={`confirm-icon ${inUse ? 'is-warn' : 'is-danger'}`} aria-hidden="true">
          {inUse ? <ArrowRightLeft size={20} strokeWidth={1.9} /> : <Trash2 size={20} strokeWidth={1.9} />}
        </div>
        <h2 className="confirm-title" id="sf-job-del-title">Hapus pekerjaan ini?</h2>
        <p className="confirm-text" id="sf-job-del-desc">
          {inUse ? (
            <>
              Pekerjaan <strong>{job.name}</strong> masih dipakai <strong>{job.count} spreadsheet</strong>.
              Pindahkan dulu semuanya ke pekerjaan lain; setelah itu pekerjaan ini dihapus dari daftar.
            </>
          ) : (
            <>
              Pekerjaan <strong>{job.name}</strong> tidak dipakai spreadsheet mana pun dan akan dihapus dari
              daftar pekerjaan.
            </>
          )}
        </p>

        {inUse && (
          <div className="job-target-field">
            <label className="job-target-label" htmlFor="sf-job-move">Pindahkan ke</label>
            {otherJobs.length > 0 ? (
              <div className="job-target-wrap">
                <select
                  id="sf-job-move"
                  className="job-target"
                  value={target}
                  disabled={busy}
                  onChange={(e) => setTarget(e.target.value)}
                >
                  {otherJobs.map((name) => (
                    <option key={name} value={name}>{name}</option>
                  ))}
                </select>
              </div>
            ) : (
              <p className="confirm-note">
                <ShieldCheck size={13} strokeWidth={1.8} aria-hidden="true" />
                Belum ada pekerjaan lain. Tambah pekerjaan tujuan dulu lewat kolom “Tambah pekerjaan”, lalu hapus
                pekerjaan ini.
              </p>
            )}
          </div>
        )}

        {error && <p className="confirm-error" role="alert">{error}</p>}

        <p className="confirm-note">
          <ShieldCheck size={13} strokeWidth={1.8} aria-hidden="true" />
          {inUse
            ? 'Spreadsheet tidak dihapus — hanya pekerjaannya yang dipindahkan.'
            : 'Daftar spreadsheet dan file di disk tidak tersentuh.'}
        </p>
        <div className="confirm-actions">
          <button type="button" className="btn-ghost" ref={cancelRef} onClick={onCancel} disabled={busy}>Batal</button>
          <button
            type="button"
            className="btn-danger"
            onClick={() => onConfirm(inUse ? target : null)}
            disabled={busy || !hasTarget}
            aria-busy={busy}
            title={!hasTarget ? 'Tambah pekerjaan lain dulu untuk memindahkan spreadsheet' : undefined}
          >
            {busy ? (
              <LoaderCircle size={14} strokeWidth={2.2} className="spin" aria-hidden="true" />
            ) : inUse ? (
              <ArrowRightLeft size={13} strokeWidth={2.1} aria-hidden="true" />
            ) : (
              <Trash2 size={13} strokeWidth={2} aria-hidden="true" />
            )}
            {busy ? busyLabel : inUse ? 'Pindahkan & hapus' : 'Hapus pekerjaan'}
          </button>
        </div>
      </div>
    </div>
  );
}
