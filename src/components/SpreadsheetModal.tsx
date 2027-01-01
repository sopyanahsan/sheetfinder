import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { Check, ChevronDown, CircleAlert, Flame, Link2, LoaderCircle, AlertTriangle, X } from 'lucide-react';
import { ApiError, createSpreadsheet, updateSpreadsheet } from '../lib/api';
import { formatDateTime } from '../lib/format';
import { useEscape, useFocusTrap } from '../lib/hooks';
import { ConfirmDiscardModal } from './ConfirmDiscardModal';
import { TodoListEditor } from './TodoListEditor';
import type { DraftInput, SpreadsheetItem, ToastKind } from '../lib/types';
import {
  EMPTY_FORM,
  cleanTodos,
  formFromItem,
  hasErrors,
  parseTagsClient,
  validateForm,
  type FormErrors,
  type FormValues,
} from '../lib/validation';

export interface SpreadsheetModalProps {
  mode: 'add' | 'edit';
  item?: SpreadsheetItem;
  jobs: string[];
  /** Prefills Pekerjaan when adding from a filtered view. */
  defaultJob?: string;
  /** Edit mode: put focus on the location field (used by "Perbaiki"). */
  focusLocation?: boolean;
  onClose: () => void;
  onSaved: (item: SpreadsheetItem, mode: 'add' | 'edit') => void;
}

type FieldKey = keyof FormErrors;

const FIELD_ORDER: FieldKey[] = ['name', 'job', 'location', 'tags', 'todos'];

/** Add / Edit modal (480×662): client validation mirrored from the server, tag chips, inline confirmations. */
export function SpreadsheetModal({ mode, item, jobs, defaultJob, focusLocation, onClose, onSaved }: SpreadsheetModalProps) {
  const initialValues: FormValues = useMemo(() => {
    // Online-only form: legacy local entries open as links, keeping the old path visible
    // so the user can replace it with a public URL before saving.
    if (mode === 'edit' && item) return { ...formFromItem(item), location_type: 'link' };
    return { ...EMPTY_FORM, location_type: 'link', job: defaultJob ?? '' };
  }, [mode, item, defaultJob]);
  const initialTags = useMemo(() => (mode === 'edit' && item ? item.tags : []), [mode, item]);
  const legacyLocal = mode === 'edit' && item?.sourceType === 'local';

  const [values, setValues] = useState<FormValues>(initialValues);
  const [tags, setTags] = useState<string[]>(initialTags);
  const [tagDraft, setTagDraft] = useState('');
  const [errors, setErrors] = useState<FormErrors>({});
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [duplicate, setDuplicate] = useState<SpreadsheetItem | null>(null);
  const [missingConfirm, setMissingConfirm] = useState(false);
  const [dupOk, setDupOk] = useState(false);
  const [missingOk, setMissingOk] = useState(false);
  const [confirmClose, setConfirmClose] = useState(false);
  const [jobOpen, setJobOpen] = useState(false);
  const [jobHighlight, setJobHighlight] = useState(0);

  const dialogRef = useRef<HTMLDivElement | null>(null);
  const nameRef = useRef<HTMLInputElement | null>(null);
  const jobRef = useRef<HTMLInputElement | null>(null);
  const jobWrapRef = useRef<HTMLDivElement | null>(null);
  const jobOptionRefs = useRef<Array<HTMLLIElement | null>>([]);
  const locationRef = useRef<HTMLInputElement | null>(null);
  const tagInputRef = useRef<HTMLInputElement | null>(null);
  const todoAddRef = useRef<HTMLInputElement | null>(null);
  const confirmRef = useRef<HTMLButtonElement | null>(null);
  const savingRef = useRef(false);
  savingRef.current = saving;

  const fieldRefs: Record<FieldKey, React.RefObject<HTMLElement | null>> = {
    name: nameRef,
    job: jobRef,
    location: locationRef,
    tags: tagInputRef,
    todos: todoAddRef,
  };

  const jobQuery = values.job.trim().toLowerCase();
  const jobExactMatch = jobQuery.length > 0 && jobs.some((j) => j.toLowerCase() === jobQuery);
  // Empty or already-complete job text shows the full list; a partial query filters it.
  const jobSuggestions = useMemo(() => {
    if (!jobQuery || jobExactMatch) return jobs;
    return jobs.filter((j) => j.toLowerCase().includes(jobQuery));
  }, [jobs, jobQuery, jobExactMatch]);
  const showJobList = jobOpen && jobSuggestions.length > 0;
  const jobActiveIndex = showJobList ? Math.min(Math.max(jobHighlight, 0), jobSuggestions.length - 1) : -1;

  const initialFocus = focusLocation && mode === 'edit' ? locationRef : nameRef;
  // While the discard confirmation is stacked on top, it owns focus and Escape.
  useFocusTrap(dialogRef, !confirmClose, initialFocus);

  const dirty = useMemo(() => {
    const a = initialValues;
    const sameBase = values.name === a.name && values.job === a.job && values.location_type === a.location_type
      && values.location === a.location && values.priority === a.priority;
    const sameTags = tags.length === initialTags.length && tags.every((t, i) => t === initialTags[i]);
    const sameTodos = values.todos.length === a.todos.length && values.todos.every((t, i) => (
      t.id === a.todos[i].id && t.text === a.todos[i].text && t.done === a.todos[i].done
    ));
    return !(sameBase && sameTags && sameTodos && tagDraft.trim() === '');
  }, [values, tags, tagDraft, initialValues, initialTags]);

  const requestClose = useCallback(() => {
    if (savingRef.current) return;
    if (dirty) {
      setConfirmClose(true);
      return;
    }
    onClose();
  }, [dirty, onClose]);

  useEscape(!confirmClose, requestClose);
  // The suggestion list is a layer above the form: Escape closes only the list first.
  useEscape(showJobList, () => setJobOpen(false));

  useEffect(() => {
    if (!jobOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (jobWrapRef.current && !jobWrapRef.current.contains(e.target as Node)) setJobOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    return () => document.removeEventListener('pointerdown', onPointerDown, true);
  }, [jobOpen]);

  useEffect(() => {
    if (!showJobList) return;
    const el = jobOptionRefs.current[jobActiveIndex];
    if (el && typeof el.scrollIntoView === 'function') el.scrollIntoView({ block: 'nearest' });
  }, [showJobList, jobActiveIndex]);

  // When a 409 needs confirmation, move focus to the confirm button so Enter accepts it.
  useEffect(() => {
    if (duplicate || missingConfirm) confirmRef.current?.focus({ preventScroll: true });
  }, [duplicate, missingConfirm]);

  const setField = <K extends keyof FormValues>(key: K, value: FormValues[K]) => {
    setValues((prev) => ({ ...prev, [key]: value }));
    setFormError(null);
    const errKey: FieldKey | null = key === 'tagsInput' ? 'tags' : key === 'name' || key === 'job' || key === 'location' || key === 'todos' ? key : null;
    if (errKey) setErrors((prev) => (prev[errKey] ? { ...prev, [errKey]: undefined } : prev));
  };

  /** Validates the draft tag text and appends it to the chips. Returns the new list or null when invalid. */
  const commitTagText = (raw: string): string[] | null => {
    const parts = raw.split(',').map((p) => p.trim()).filter(Boolean);
    if (!parts.length) {
      setTagDraft('');
      return tags;
    }
    const parsed = parseTagsClient([...tags, ...parts]);
    if (parsed.error) {
      setErrors((prev) => ({ ...prev, tags: parsed.error }));
      return null;
    }
    setTags(parsed.tags);
    setTagDraft('');
    setErrors((prev) => (prev.tags ? { ...prev, tags: undefined } : prev));
    return parsed.tags;
  };

  const removeTag = (tag: string) => {
    setTags((prev) => prev.filter((t) => t !== tag));
    setErrors((prev) => (prev.tags ? { ...prev, tags: undefined } : prev));
  };

  const onTagKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      if (e.key === ',' || tagDraft.trim()) commitTagText(tagDraft);
    } else if (e.key === 'Backspace' && tagDraft === '' && tags.length > 0) {
      e.preventDefault();
      removeTag(tags[tags.length - 1]);
    }
  };

  const openJobList = () => {
    const idx = jobQuery ? jobs.findIndex((j) => j.toLowerCase() === jobQuery) : -1;
    setJobHighlight(idx >= 0 ? idx : 0);
    setJobOpen(true);
  };

  const toggleJobList = () => {
    if (jobOpen) {
      setJobOpen(false);
      return;
    }
    jobRef.current?.focus({ preventScroll: true });
    openJobList();
  };

  const onJobInput = (value: string) => {
    setField('job', value);
    const q = value.trim().toLowerCase();
    if (!q) {
      setJobOpen(jobs.length > 0);
      setJobHighlight(0);
      return;
    }
    const matches = jobs.filter((j) => j.toLowerCase().includes(q));
    // No match, or the text already names an existing job: nothing left to suggest.
    if (!matches.length || matches.some((j) => j.toLowerCase() === q)) {
      setJobOpen(false);
      return;
    }
    setJobOpen(true);
    setJobHighlight(0);
  };

  const pickJob = (job: string) => {
    setField('job', job);
    setJobOpen(false);
    setJobHighlight(0);
  };

  const onJobKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!showJobList) {
        if (!jobOpen) openJobList();
        return;
      }
      const count = jobSuggestions.length;
      setJobHighlight((prev) => {
        const from = Math.min(Math.max(prev, 0), count - 1);
        if (e.key === 'ArrowDown') return from >= count - 1 ? 0 : from + 1;
        return from <= 0 ? count - 1 : from - 1;
      });
    } else if (e.key === 'Home' && showJobList) {
      e.preventDefault();
      setJobHighlight(0);
    } else if (e.key === 'End' && showJobList) {
      e.preventDefault();
      setJobHighlight(jobSuggestions.length - 1);
    } else if (e.key === 'Enter' && showJobList) {
      e.preventDefault();
      const job = jobSuggestions[jobActiveIndex];
      if (job) pickJob(job);
    } else if (e.key === 'Tab' && showJobList) {
      setJobOpen(false);
    }
  };

  const submit = async (flags?: { dup?: boolean; missing?: boolean }) => {
    if (saving) return;
    // A pending tag draft counts as input; validate it before sending.
    let finalTags = tags;
    if (!flags && tagDraft.trim()) {
      const next = commitTagText(tagDraft);
      if (!next) return;
      finalTags = next;
    }
    const merged: FormValues = { ...values, tagsInput: finalTags.join(', ') };
    if (!flags) {
      const errs = validateForm(merged);
      if (hasErrors(errs)) {
        setErrors(errs);
        setDuplicate(null);
        setMissingConfirm(false);
        setFormError(null);
        const first = FIELD_ORDER.find((k) => errs[k]);
        if (first) fieldRefs[first].current?.focus({ preventScroll: true });
        return;
      }
    }
    const allowDup = flags?.dup ?? dupOk;
    const allowMissing = flags?.missing ?? missingOk;
    const payload: DraftInput = {
      name: values.name.trim(),
      job: values.job.trim(),
      location_type: 'link',
      location: values.location.trim(),
      tags: finalTags,
      todos: cleanTodos(values.todos),
      priority: values.priority,
      ...(allowDup ? { allow_duplicate: true } : {}),
      ...(allowMissing ? { allow_missing: true } : {}),
    };
    setSaving(true);
    setFormError(null);
    try {
      const saved = mode === 'edit' && item
        ? await updateSpreadsheet(item.id, payload)
        : await createSpreadsheet(payload);
      onSaved(saved, mode);
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.code === 'DUPLICATE_LOCATION') {
          const existing = (err.details.existing as SpreadsheetItem | undefined) ?? null;
          setDuplicate(existing);
          setMissingConfirm(false);
          setErrors({});
          if (!existing) setFormError(err.message);
        } else if (err.code === 'FILE_NOT_FOUND') {
          setMissingConfirm(true);
          setDuplicate(null);
          setErrors({});
        } else if (err.code === 'VALIDATION_ERROR' && err.details && typeof err.details === 'object') {
          const mapped: FormErrors = {};
          for (const key of FIELD_ORDER) {
            const msg = (err.details as Record<string, unknown>)[key];
            if (typeof msg === 'string') mapped[key] = msg;
          }
          setErrors(mapped);
          setFormError(Object.keys(mapped).length ? null : err.message);
          const first = FIELD_ORDER.find((k) => mapped[k]);
          if (first) fieldRefs[first].current?.focus({ preventScroll: true });
        } else if (err.status === 404) {
          setFormError('Spreadsheet ini sudah tidak ada di database. Tutup modal lalu muat ulang daftar.');
        } else {
          setFormError(err.message);
        }
      } else {
        setFormError('Terjadi kesalahan tak terduga. Coba lagi.');
      }
    } finally {
      setSaving(false);
    }
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    void submit();
  };

  const confirmDuplicate = () => {
    setDupOk(true);
    void submit({ dup: true, missing: missingOk });
  };
  const confirmMissing = () => {
    setMissingOk(true);
    void submit({ dup: dupOk, missing: true });
  };

  const titleId = 'sf-modal-title';
  const locId = 'sf-location';
  const isEdit = mode === 'edit' && item;
  const saveLabel = isEdit ? 'Simpan Perubahan' : 'Simpan Spreadsheet';

  return (
    <div
      className="overlay overlay-modal"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) requestClose();
      }}
    >
      <div
        className="modal is-form-tall"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-hidden={confirmClose || undefined}
        ref={dialogRef}
        tabIndex={-1}
      >
        <h2 className="modal-title" id={titleId}>{isEdit ? 'Edit Spreadsheet' : 'Tambah Spreadsheet'}</h2>
        <p className="modal-subtitle">Catat link spreadsheet dan tandai prioritas pekerjaan ini.</p>
        <button type="button" className="modal-close" onClick={requestClose} aria-label="Tutup formulir" title="Tutup (Esc)">
          <X size={15} strokeWidth={1.8} aria-hidden="true" />
        </button>

        <form className="modal-form" onSubmit={onSubmit} noValidate autoComplete="off">
          {/* Nama */}
          <label className="field-label" htmlFor="sf-name" style={{ top: 82 }}>Nama spreadsheet</label>
          <input
            ref={nameRef}
            id="sf-name"
            className={`field-input${errors.name ? ' has-error' : ''}`}
            style={{ top: 100 }}
            type="text"
            value={values.name}
            maxLength={200}
            placeholder="Contoh: Rekap Cuti 2027"
            aria-invalid={errors.name ? 'true' : undefined}
            aria-describedby={errors.name ? 'sf-name-err' : undefined}
            onChange={(e) => setField('name', e.target.value)}
          />
          {errors.name && <p className="field-error" id="sf-name-err" style={{ top: 141 }}>{errors.name}</p>}

          {/* Pekerjaan */}
          <label className="field-label" htmlFor="sf-job" style={{ top: 152 }}>Pekerjaan / proyek</label>
          <span className="field-helper" style={{ top: 153 }}>wajib</span>
          <div className="job-combobox" ref={jobWrapRef}>
            <input
              ref={jobRef}
              id="sf-job"
              className={`field-input has-chevron${errors.job ? ' has-error' : ''}`}
              style={{ top: 170 }}
              type="text"
              value={values.job}
              maxLength={160}
              placeholder="Pilih atau ketik pekerjaan"
              role="combobox"
              aria-autocomplete="list"
              aria-expanded={showJobList}
              aria-controls={showJobList ? 'sf-jobs-list' : undefined}
              aria-activedescendant={showJobList ? `sf-job-opt-${jobActiveIndex}` : undefined}
              aria-invalid={errors.job ? 'true' : undefined}
              aria-describedby={errors.job ? 'sf-job-err' : undefined}
              autoComplete="off"
              onChange={(e) => onJobInput(e.target.value)}
              onClick={() => {
                if (!jobOpen) openJobList();
              }}
              onKeyDown={onJobKeyDown}
            />
            <button
              type="button"
              className={`field-chevron-btn${showJobList ? ' is-open' : ''}`}
              style={{ top: 178 }}
              tabIndex={-1}
              aria-label="Tampilkan saran pekerjaan"
              aria-expanded={showJobList}
              onMouseDown={(e) => e.preventDefault()}
              onClick={toggleJobList}
            >
              <ChevronDown size={14} strokeWidth={1.8} aria-hidden="true" />
            </button>
            {showJobList && (
              <ul className="job-suggest" id="sf-jobs-list" role="listbox" aria-label="Saran pekerjaan">
                {jobSuggestions.map((j, i) => {
                  const isSelected = jobQuery.length > 0 && j.toLowerCase() === jobQuery;
                  return (
                    <li
                      key={j}
                      ref={(el) => {
                        jobOptionRefs.current[i] = el;
                      }}
                      id={`sf-job-opt-${i}`}
                      role="option"
                      aria-selected={isSelected}
                      className={`select-option job-suggest-option${i === jobActiveIndex ? ' is-active' : ''}${isSelected ? ' is-selected' : ''}`}
                      onMouseDown={(e) => e.preventDefault()}
                      onMouseEnter={() => setJobHighlight(i)}
                      onClick={() => pickJob(j)}
                    >
                      <span className="select-option-label">{j}</span>
                      {isSelected && <Check size={14} strokeWidth={2.4} aria-hidden="true" />}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
          {errors.job && <p className="field-error" id="sf-job-err" style={{ top: 211 }}>{errors.job}</p>}

          {/* Tipe lokasi: hanya link online (path lokal tidak bisa dibuka dari aplikasi web) */}
          <span className="field-label" id="sf-type-label" style={{ top: 222 }}>Tipe lokasi</span>
          <span className="field-helper" style={{ top: 223 }}>Drive / OneDrive / cloud publik</span>
          <div className="type-toggle" role="group" aria-labelledby="sf-type-label">
            <div className="type-btn is-active is-static">
              <Link2 size={13} strokeWidth={1.9} aria-hidden="true" />
              Link Online
            </div>
          </div>

          {/* Prioritas file: urgent untuk pekerjaan penting, atau biasa */}
          <span className="field-label" id="sf-priority-label" style={{ top: 292 }}>Prioritas file</span>
          <span className="field-helper" style={{ top: 293 }}>Urgent untuk pekerjaan penting</span>
          <div className="type-toggle priority-toggle" role="group" aria-labelledby="sf-priority-label" style={{ top: 310 }}>
            <button
              type="button"
              className={`type-btn priority-btn is-urgent${values.priority === 'urgent' ? ' is-active' : ''}`}
              aria-pressed={values.priority === 'urgent'}
              onClick={() => setField('priority', 'urgent')}
            >
              <Flame size={13} strokeWidth={2} aria-hidden="true" />
              Urgent
            </button>
            <button
              type="button"
              className={`type-btn priority-btn is-normal${values.priority === 'normal' ? ' is-active' : ''}`}
              aria-pressed={values.priority === 'normal'}
              onClick={() => setField('priority', 'normal')}
            >
              Biasa
            </button>
          </div>

          {/* URL */}
          <label className="field-label" htmlFor={locId} style={{ top: 362 }}>Link spreadsheet</label>
          <span className="field-helper" style={{ top: 363 }}>URL publik (http/https)</span>
          <input
            ref={locationRef}
            id={locId}
            className={`field-input is-mono${errors.location ? ' has-error' : ''}`}
            style={{ top: 380 }}
            type="text"
            value={values.location}
            spellCheck={false}
            placeholder="https://docs.google.com/spreadsheets/d/…"
            aria-invalid={errors.location ? 'true' : undefined}
            aria-describedby={errors.location ? 'sf-location-err' : undefined}
            onChange={(e) => {
              setField('location', e.target.value);
              setDuplicate(null);
              setMissingConfirm(false);
              setDupOk(false);
              setMissingOk(false);
            }}
          />
          {errors.location && <p className="field-error" id="sf-location-err" style={{ top: 421 }}>{errors.location}</p>}

          {/* Tag */}
          <label className="field-label" htmlFor="sf-tags" style={{ top: 432 }}>Tag</label>
          <span className="field-helper" style={{ top: 433 }}>Pisahkan dengan koma</span>
          <div
            className={`field-input tag-input${errors.tags ? ' has-error' : ''}`}
            style={{ top: 450 }}
            onClick={() => tagInputRef.current?.focus()}
          >
            {tags.map((tag) => (
              <span key={tag} className="tag-chip is-editable" title={tag}>
                <span className="tag-chip-text">{tag}</span>
                <button
                  type="button"
                  aria-label={`Hapus tag ${tag}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    removeTag(tag);
                  }}
                >
                  <X size={10} strokeWidth={2.4} aria-hidden="true" />
                </button>
              </span>
            ))}
            <input
              ref={tagInputRef}
              id="sf-tags"
              className="tag-entry"
              type="text"
              value={tagDraft}
              placeholder="Tambah tag…"
              maxLength={200}
              autoComplete="off"
              aria-invalid={errors.tags ? 'true' : undefined}
              aria-describedby={errors.tags ? 'sf-tags-err' : undefined}
              onChange={(e) => {
                const v = e.target.value;
                if (v.includes(',')) commitTagText(v);
                else {
                  setTagDraft(v);
                  setErrors((prev) => (prev.tags ? { ...prev, tags: undefined } : prev));
                }
              }}
              onKeyDown={onTagKeyDown}
              onBlur={() => {
                if (tagDraft.trim()) commitTagText(tagDraft);
              }}
            />
          </div>
          {errors.tags && <p className="field-error" id="sf-tags-err" style={{ top: 491 }}>{errors.tags}</p>}

          {/* Todolist */}
          <label className="field-label" htmlFor="sf-todo-add" style={{ top: 502 }}>Todolist</label>
          <span className="field-helper" style={{ top: 503 }}>Opsional · checklist</span>
          <div className="modal-todo">
            <TodoListEditor
              todos={values.todos}
              onChange={(next) => setField('todos', next)}
              idPrefix="sf-todo"
              inputRef={todoAddRef}
              error={errors.todos}
            />
          </div>

          {/* Status slot: inline confirmation > general error > callout */}
          <div className="modal-slot">
            {duplicate ? (
              <div className="slot-bar is-warn" role="alert">
                <AlertTriangle size={14} strokeWidth={1.9} className="slot-icon" aria-hidden="true" />
                <p className="slot-text">
                  Sudah tercatat sebagai <strong>{duplicate.name}</strong> untuk pekerjaan {duplicate.job}.
                </p>
                <div className="slot-actions">
                  <button type="button" className="slot-btn is-ghost" onClick={() => setDuplicate(null)} disabled={saving}>Batal</button>
                  <button ref={confirmRef} type="button" className="slot-btn is-warn" onClick={confirmDuplicate} disabled={saving}>
                    {saving ? 'Menyimpan…' : 'Tetap simpan'}
                  </button>
                </div>
              </div>
            ) : missingConfirm ? (
              <div className="slot-bar is-warn" role="alert">
                <AlertTriangle size={14} strokeWidth={1.9} className="slot-icon" aria-hidden="true" />
                <p className="slot-text">File tidak ditemukan di path ini. Tetap simpan walaupun belum ada di disk?</p>
                <div className="slot-actions">
                  <button
                    type="button"
                    className="slot-btn is-ghost"
                    onClick={() => {
                      setMissingConfirm(false);
                      locationRef.current?.focus({ preventScroll: true });
                    }}
                    disabled={saving}
                  >
                    Ubah link
                  </button>
                  <button ref={confirmRef} type="button" className="slot-btn is-warn" onClick={confirmMissing} disabled={saving}>
                    {saving ? 'Menyimpan…' : 'Tetap simpan'}
                  </button>
                </div>
              </div>
            ) : formError ? (
              <div className="slot-bar is-error" role="alert">
                <CircleAlert size={14} strokeWidth={1.9} className="slot-icon" aria-hidden="true" />
                <p className="slot-text">{formError}</p>
              </div>
            ) : (
              <div className={`modal-callout${isEdit ? ' is-edit' : ''}`}>
                <Check size={14} strokeWidth={2} className="callout-icon" aria-hidden="true" />
                <div className="callout-copy">
                  <p>
                    {legacyLocal
                      ? 'Path lokal tidak bisa dibuka online. Ganti dengan link publik.'
                      : 'Setelah disimpan, entri langsung terpilih dan siap dibuka.'}
                  </p>
                  {isEdit && item && (
                    <p className="callout-meta">
                      Dibuat {formatDateTime(item.createdAt)} · Diperbarui {formatDateTime(item.updatedAt)} · Dibuka {item.openCount}×
                    </p>
                  )}
                </div>
              </div>
            )}
          </div>

          <span className="modal-divider" aria-hidden="true" />
          <div className="modal-actions">
            <button type="button" className="btn-ghost" onClick={requestClose} disabled={saving}>Batal</button>
            <button type="submit" className="btn-lime" disabled={saving} aria-busy={saving}>
              {saving ? (
                <LoaderCircle size={14} strokeWidth={2.2} className="spin" aria-hidden="true" />
              ) : (
                <Check size={14} strokeWidth={2.4} aria-hidden="true" />
              )}
              {saving ? 'Menyimpan…' : saveLabel}
            </button>
          </div>
        </form>
      </div>
      {confirmClose && (
        <ConfirmDiscardModal
          mode={mode}
          name={values.name}
          onCancel={() => setConfirmClose(false)}
          onDiscard={onClose}
        />
      )}
    </div>
  );
}

/** Re-exported for tests that want to trigger the toast on saved. */
export type { ToastKind };
