import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { Check, CircleAlert, LoaderCircle, Pencil, Plus, Trash2, X } from 'lucide-react';
import { ApiError, createJob, deleteJob, renameJob } from '../lib/api';
import { useEscape, useFocusTrap } from '../lib/hooks';
import { ConfirmJobDeleteModal } from './ConfirmJobDeleteModal';
import type { Job, ToastKind } from '../lib/types';

const MAX_JOB_NAME = 80;

export interface JobsModalProps {
  jobs: Job[];
  onClose: () => void;
  /** Called after a successful add/rename/delete; the parent shows the toast and reloads data. */
  onChanged: (message: string, kind?: ToastKind) => Promise<void> | void;
  /** Lets the parent keep an active job filter pointing at the renamed job. */
  onJobRenamed?: (oldName: string, newName: string) => void;
}

/** Turns API failures into an inline, human-readable message. */
function jobErrorText(err: unknown, fallback: string): string {
  if (err instanceof ApiError) {
    if (err.code === 'VALIDATION_ERROR' && typeof err.details.name === 'string') return err.details.name;
    return err.message;
  }
  return fallback;
}

/**
 * "Kelola Pekerjaan" dialog: add, inline-rename, and delete managed jobs / projects.
 * Spreadsheets are never deleted here — deleting a job in use only moves its entries first.
 */
export function JobsModal({ jobs, onClose, onChanged, onJobRenamed }: JobsModalProps) {
  const [newName, setNewName] = useState('');
  const [addBusy, setAddBusy] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);

  const [renaming, setRenaming] = useState<{ id: number; name: string } | null>(null);
  const [renameBusy, setRenameBusy] = useState(false);
  const [renameError, setRenameError] = useState<string | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<Job | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const dialogRef = useRef<HTMLDivElement | null>(null);
  const addInputRef = useRef<HTMLInputElement | null>(null);
  const renameInputRef = useRef<HTMLInputElement | null>(null);

  const busy = addBusy || renameBusy || deleteBusy;
  const busyRef = useRef(busy);
  busyRef.current = busy;

  const requestClose = () => {
    if (!busyRef.current) onClose();
  };

  // While the delete confirmation is stacked above, it owns focus and Escape.
  useFocusTrap(dialogRef, deleteTarget === null, addInputRef);
  // While renaming inline, Escape cancels the rename (handled on the input) instead of closing.
  useEscape(deleteTarget === null && renaming === null, requestClose);

  const renamingId = renaming?.id ?? null;
  useEffect(() => {
    if (renamingId === null) return;
    const el = renameInputRef.current;
    if (el) {
      el.focus({ preventScroll: true });
      el.select();
    }
  }, [renamingId]);

  const usedCount = jobs.filter((j) => j.count > 0).length;

  const submitAdd = async (e: FormEvent) => {
    e.preventDefault();
    if (addBusy) return;
    const name = newName.trim();
    if (!name) {
      setAddError('Nama pekerjaan wajib diisi.');
      addInputRef.current?.focus();
      return;
    }
    if (name.length > MAX_JOB_NAME) {
      setAddError(`Nama pekerjaan maksimal ${MAX_JOB_NAME} karakter.`);
      addInputRef.current?.focus();
      return;
    }
    const existing = jobs.find((j) => j.name.toLowerCase() === name.toLowerCase());
    if (existing) {
      setAddError(`Pekerjaan “${existing.name}” sudah ada.`);
      addInputRef.current?.focus();
      return;
    }
    setAddBusy(true);
    setAddError(null);
    try {
      const job = await createJob(name);
      setNewName('');
      await onChanged(`Pekerjaan “${job.name}” ditambahkan`);
    } catch (err) {
      setAddError(jobErrorText(err, 'Gagal menambah pekerjaan. Coba lagi.'));
    } finally {
      setAddBusy(false);
    }
  };

  const startRename = (job: Job) => {
    setRenameError(null);
    setRenaming({ id: job.id, name: job.name });
  };

  const cancelRename = () => {
    setRenaming(null);
    setRenameError(null);
  };

  const onRenameKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      if (!renameBusy) cancelRename();
    }
  };

  const submitRename = async (e: FormEvent, job: Job) => {
    e.preventDefault();
    if (renameBusy || !renaming) return;
    const name = renaming.name.trim();
    if (!name) {
      setRenameError('Nama pekerjaan wajib diisi.');
      renameInputRef.current?.focus();
      return;
    }
    if (name.length > MAX_JOB_NAME) {
      setRenameError(`Nama pekerjaan maksimal ${MAX_JOB_NAME} karakter.`);
      renameInputRef.current?.focus();
      return;
    }
    if (name === job.name) {
      cancelRename();
      return;
    }
    const existing = jobs.find((j) => j.id !== job.id && j.name.toLowerCase() === name.toLowerCase());
    if (existing) {
      setRenameError(`Pekerjaan “${existing.name}” sudah ada.`);
      renameInputRef.current?.focus();
      return;
    }
    setRenameBusy(true);
    setRenameError(null);
    try {
      const res = await renameJob(job.id, name);
      setRenaming(null);
      onJobRenamed?.(job.name, res.job.name);
      const moved = res.updated > 0 ? ` · ${res.updated} spreadsheet ikut diperbarui` : '';
      await onChanged(`Pekerjaan “${job.name}” diganti nama menjadi “${res.job.name}”${moved}`);
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) {
        setRenaming(null);
        await onChanged('Pekerjaan itu sudah tidak ada — daftar dimuat ulang.', 'info');
      } else {
        setRenameError(jobErrorText(err, 'Gagal mengganti nama pekerjaan. Coba lagi.'));
      }
    } finally {
      setRenameBusy(false);
    }
  };

  const confirmDelete = async (moveTo: string | null) => {
    if (!deleteTarget || deleteBusy) return;
    const target = deleteTarget;
    setDeleteBusy(true);
    setDeleteError(null);
    try {
      const res = await deleteJob(target.id, moveTo ?? undefined);
      setDeleteTarget(null);
      const moved = res.moved > 0
        ? ` · ${res.moved} spreadsheet dipindahkan${moveTo ? ` ke “${moveTo}”` : ''}`
        : '';
      await onChanged(`Pekerjaan “${target.name}” dihapus${moved}`);
    } catch (err) {
      if (err instanceof ApiError && err.code === 'JOB_IN_USE') {
        setDeleteError('Pekerjaan ini masih dipakai spreadsheet. Pilih pekerjaan tujuan lalu coba lagi.');
      } else if (err instanceof ApiError && err.status === 404) {
        setDeleteTarget(null);
        await onChanged('Pekerjaan itu sudah tidak ada — daftar dimuat ulang.', 'info');
      } else {
        setDeleteError(jobErrorText(err, 'Gagal menghapus pekerjaan. Coba lagi.'));
      }
    } finally {
      setDeleteBusy(false);
    }
  };

  const otherJobs = deleteTarget ? jobs.filter((j) => j.id !== deleteTarget.id).map((j) => j.name) : [];

  return (
    <div
      className="overlay overlay-modal"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) requestClose();
      }}
    >
      <div
        className="jobs-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="sf-jobs-title"
        aria-hidden={deleteTarget ? true : undefined}
        ref={dialogRef}
        tabIndex={-1}
      >
        <header className="jobs-head">
          <div className="jobs-head-copy">
            <h2 className="jobs-title" id="sf-jobs-title">Kelola Pekerjaan</h2>
            <p className="jobs-subtitle">Tambah, ganti nama, atau hapus pekerjaan / proyek.</p>
          </div>
          <button type="button" className="jobs-close" onClick={requestClose} aria-label="Tutup kelola pekerjaan" title="Tutup (Esc)">
            <X size={15} strokeWidth={1.8} aria-hidden="true" />
          </button>
        </header>

        <form className="jobs-add" onSubmit={submitAdd} noValidate autoComplete="off">
          <label className="jobs-add-label" htmlFor="sf-job-new">Tambah pekerjaan</label>
          <div className="jobs-add-row">
            <input
              ref={addInputRef}
              id="sf-job-new"
              className={`field-input jobs-input${addError ? ' has-error' : ''}`}
              type="text"
              value={newName}
              maxLength={120}
              placeholder="Contoh: Laporan Penjualan Q1"
              aria-invalid={addError ? 'true' : undefined}
              aria-describedby={addError ? 'sf-job-add-err' : undefined}
              onChange={(e) => {
                setNewName(e.target.value);
                if (addError) setAddError(null);
              }}
            />
            <button type="submit" className="btn-lime jobs-add-btn" disabled={addBusy} aria-busy={addBusy}>
              {addBusy ? (
                <LoaderCircle size={14} strokeWidth={2.2} className="spin" aria-hidden="true" />
              ) : (
                <Plus size={14} strokeWidth={2.4} aria-hidden="true" />
              )}
              {addBusy ? 'Menambah…' : 'Tambah'}
            </button>
          </div>
          {addError && (
            <p className="jobs-error" id="sf-job-add-err" role="alert">
              <CircleAlert size={12} strokeWidth={2} aria-hidden="true" />
              {addError}
            </p>
          )}
        </form>

        <div className="jobs-list-head">
          <span>Daftar pekerjaan</span>
          <span className="jobs-summary">{jobs.length} pekerjaan · {usedCount} dipakai</span>
        </div>

        <ul className="jobs-list" aria-label="Daftar pekerjaan">
          {jobs.map((job) => {
            const isRenaming = renaming?.id === job.id;
            return (
              <li key={job.id} className={`job-row${isRenaming ? ' is-renaming' : ''}`} data-job-id={job.id}>
                {isRenaming ? (
                  <form className="job-rename" onSubmit={(e) => void submitRename(e, job)} noValidate autoComplete="off">
                    <input
                      ref={renameInputRef}
                      className={`field-input jobs-input job-rename-input${renameError ? ' has-error' : ''}`}
                      type="text"
                      value={renaming.name}
                      maxLength={120}
                      aria-label={`Nama baru untuk ${job.name}`}
                      aria-invalid={renameError ? 'true' : undefined}
                      aria-describedby={renameError ? 'sf-job-rename-err' : undefined}
                      onChange={(e) => {
                        setRenaming({ id: job.id, name: e.target.value });
                        if (renameError) setRenameError(null);
                      }}
                      onKeyDown={onRenameKeyDown}
                    />
                    <button type="submit" className="job-act is-save" aria-label={`Simpan nama ${job.name}`} title="Simpan (Enter)" disabled={renameBusy}>
                      {renameBusy ? (
                        <LoaderCircle size={13} strokeWidth={2.2} className="spin" aria-hidden="true" />
                      ) : (
                        <Check size={14} strokeWidth={2.4} aria-hidden="true" />
                      )}
                    </button>
                    <button type="button" className="job-act" aria-label="Batal ganti nama" title="Batal (Esc)" onClick={cancelRename} disabled={renameBusy}>
                      <X size={14} strokeWidth={2.2} aria-hidden="true" />
                    </button>
                  </form>
                ) : (
                  <>
                    <span className="job-name" title={job.name}>{job.name}</span>
                    <span className={`job-count${job.count > 0 ? ' is-used' : ''}`}>
                      {job.count > 0 ? `${job.count} spreadsheet` : 'Belum dipakai'}
                    </span>
                    <button
                      type="button"
                      className="job-act"
                      aria-label={`Ganti nama ${job.name}`}
                      title="Ganti nama"
                      onClick={() => startRename(job)}
                    >
                      <Pencil size={13} strokeWidth={1.9} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      className="job-act is-danger"
                      aria-label={`Hapus ${job.name}`}
                      title="Hapus pekerjaan"
                      onClick={() => {
                        setDeleteError(null);
                        setDeleteTarget(job);
                      }}
                    >
                      <Trash2 size={13} strokeWidth={1.9} aria-hidden="true" />
                    </button>
                  </>
                )}
                {isRenaming && renameError && (
                  <p className="jobs-error job-row-error" id="sf-job-rename-err" role="alert">
                    <CircleAlert size={12} strokeWidth={2} aria-hidden="true" />
                    {renameError}
                  </p>
                )}
              </li>
            );
          })}
          {jobs.length === 0 && (
            <li className="jobs-empty">Belum ada pekerjaan. Tambahkan yang pertama di atas.</li>
          )}
        </ul>

        <p className="jobs-foot">Perubahan langsung berlaku untuk filter, formulir spreadsheet, dan KPI.</p>
      </div>

      {deleteTarget && (
        <ConfirmJobDeleteModal
          key={deleteTarget.id}
          job={deleteTarget}
          otherJobs={otherJobs}
          busy={deleteBusy}
          error={deleteError}
          onCancel={() => {
            if (deleteBusy) return;
            setDeleteTarget(null);
            setDeleteError(null);
          }}
          onConfirm={(moveTo) => void confirmDelete(moveTo)}
        />
      )}
    </div>
  );
}
