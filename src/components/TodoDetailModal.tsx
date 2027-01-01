import { useCallback, useMemo, useRef, useState, type FormEvent } from 'react';
import { ArrowUpRight, Check, CircleAlert, Flame, LoaderCircle, X } from 'lucide-react';
import { ApiError, updateSpreadsheet } from '../lib/api';
import { formatDateTime } from '../lib/format';
import { useEscape, useFocusTrap } from '../lib/hooks';
import { shortLocation } from '../lib/selectors';
import { cleanTodos } from '../lib/validation';
import { linkKindLabel, detectLinkKind } from '../lib/link';
import type { Priority, SpreadsheetItem, TodoItem } from '../lib/types';
import { ConfirmDiscardModal } from './ConfirmDiscardModal';
import { TodoListEditor } from './TodoListEditor';
import { PriorityBadge, SourceBadge, StatusBadge } from './atoms';

export interface TodoDetailModalProps {
  item: SpreadsheetItem;
  onClose: () => void;
  onSaved: (item: SpreadsheetItem) => void;
  /** Opens the spreadsheet link in a new tab (counts as an open via the API). */
  onOpenLink?: (item: SpreadsheetItem) => void;
}

/**
 * Detail popup shown when a card/row is clicked: displays the entry summary plus its editable
 * todolist (add, toggle done, edit text, delete). Saving PATCHes only this entry's fields.
 */
export function TodoDetailModal({ item, onClose, onSaved, onOpenLink }: TodoDetailModalProps) {
  const initialTodos = useMemo(() => item.todos.map((t) => ({ ...t })), [item.todos]);
  const initialPriority = item.priority ?? 'normal';
  const [todos, setTodos] = useState<TodoItem[]>(initialTodos);
  const [priority, setPriority] = useState<Priority>(initialPriority);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmClose, setConfirmClose] = useState(false);

  const dialogRef = useRef<HTMLDivElement | null>(null);
  const addRef = useRef<HTMLInputElement | null>(null);
  const savingRef = useRef(false);
  savingRef.current = saving;

  useFocusTrap(dialogRef, !confirmClose, addRef);
  const cleaned = useMemo(() => cleanTodos(todos), [todos]);
  const todosDirty = useMemo(() => {
    if (cleaned.length !== initialTodos.length) return true;
    return cleaned.some((t, i) => {
      const prev = initialTodos[i];
      return !prev || t.id !== prev.id || t.text !== prev.text || t.done !== prev.done;
    });
  }, [cleaned, initialTodos]);
  const dirty = todosDirty || priority !== initialPriority;

  useEscape(!confirmClose, () => {
    if (savingRef.current) return;
    if (dirty) setConfirmClose(true);
    else onClose();
  });

  const doneCount = cleaned.filter((t) => t.done).length;
  const titleId = 'sf-todo-detail-title';
  const isLink = item.sourceType === 'link';
  const kindLabel = isLink ? linkKindLabel(detectLinkKind(item.locationPath)) : 'File lokal';
  const missing = item.locationStatus === 'missing';

  const requestClose = useCallback(() => {
    if (savingRef.current) return;
    if (dirty) setConfirmClose(true);
    else onClose();
  }, [dirty, onClose]);

  const save = async (e?: FormEvent) => {
    e?.preventDefault();
    if (saving || !dirty) return;
    setSaving(true);
    setError(null);
    try {
      const saved = await updateSpreadsheet(item.id, {
        name: item.name,
        job: item.job,
        location_type: item.sourceType,
        location: item.locationPath,
        tags: item.tags,
        todos: cleaned,
        priority,
      });
      onSaved(saved);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Gagal menyimpan perubahan. Coba lagi.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="overlay overlay-modal"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) requestClose();
      }}
    >
      <div
        className="modal detail-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-hidden={confirmClose || undefined}
        ref={dialogRef}
        tabIndex={-1}
      >
        <button type="button" className="modal-close" onClick={requestClose} aria-label="Tutup detail" title="Tutup (Esc)">
          <X size={15} strokeWidth={1.8} aria-hidden="true" />
        </button>

        <div className="detail-head">
          <SourceBadge item={item} size={38} />
          <div className="detail-head-copy">
            <h2 className="detail-title" id={titleId} title={item.name}>{item.name}</h2>
            <p className="detail-sub" title={item.job}>{item.job}</p>
          </div>
          <div className="detail-head-badges">
            <StatusBadge status={item.locationStatus} size={9} height={20} />
            {priority === 'urgent' && <PriorityBadge priority="urgent" dark />}
          </div>
        </div>

        <div className="detail-link-row">
          <div className="detail-link-box" title={item.locationPath}>
            <span className="detail-link-kind">{kindLabel}</span>
            <span className="detail-link-text">{shortLocation(item)}</span>
          </div>
          {isLink && !missing && onOpenLink && (
            <button
              type="button"
              className="detail-open-btn"
              onClick={() => onOpenLink(item)}
              title="Buka link di tab baru"
            >
              <ArrowUpRight size={13} strokeWidth={2.3} aria-hidden="true" />
              Buka link
            </button>
          )}
        </div>

        {item.tags.length > 0 && (
          <div className="detail-tags">
            {item.tags.map((tag) => (
              <span key={tag} className="tag-chip" title={tag}>{tag}</span>
            ))}
          </div>
        )}

        <form className="detail-todo-form" onSubmit={save} noValidate autoComplete="off">
          <div className="detail-priority">
            <div className="detail-priority-head">
              <span className="detail-section-label" id="sf-detail-priority-label">Prioritas pekerjaan</span>
              <PriorityBadge priority={priority} dark />
            </div>
            <p className="detail-priority-hint">Tandai Urgent untuk pekerjaan penting, atau Biasa bila sudah tidak mendesak.</p>
            <div className="priority-toggle is-detail" role="group" aria-labelledby="sf-detail-priority-label">
              <button
                type="button"
                className={`type-btn priority-btn is-urgent${priority === 'urgent' ? ' is-active' : ''}`}
                aria-pressed={priority === 'urgent'}
                onClick={() => {
                  setPriority('urgent');
                  setError(null);
                }}
                disabled={saving}
              >
                <Flame size={13} strokeWidth={2} aria-hidden="true" />
                Urgent
              </button>
              <button
                type="button"
                className={`type-btn priority-btn is-normal${priority === 'normal' ? ' is-active' : ''}`}
                aria-pressed={priority === 'normal'}
                onClick={() => {
                  setPriority('normal');
                  setError(null);
                }}
                disabled={saving}
              >
                Biasa
              </button>
            </div>
          </div>

          <div className="detail-todo-head">
            <label className="detail-section-label" htmlFor="sf-detail-todo-add">Todolist</label>
            <span className="detail-todo-count" aria-live="polite">
              {cleaned.length === 0 ? 'Belum ada todo' : `${doneCount}/${cleaned.length} selesai`}
            </span>
          </div>
          <TodoListEditor
            todos={todos}
            onChange={(next) => {
              setTodos(next);
              setError(null);
            }}
            idPrefix="sf-detail-todo"
            inputRef={addRef}
            disabled={saving}
            placeholder="Tambah todo, tekan Enter…"
          />
          {error && (
            <p className="detail-error" role="alert">
              <CircleAlert size={13} strokeWidth={2} aria-hidden="true" />
              {error}
            </p>
          )}
          <div className="detail-meta">
            Dibuat {formatDateTime(item.createdAt)} · Diperbarui {formatDateTime(item.updatedAt)} · Dibuka {item.openCount}×
          </div>
          <div className="detail-actions">
            <button type="button" className="btn-ghost" onClick={requestClose} disabled={saving}>Tutup</button>
            <button type="submit" className="btn-lime" disabled={saving || !dirty} aria-busy={saving}>
              {saving ? (
                <LoaderCircle size={14} strokeWidth={2.2} className="spin" aria-hidden="true" />
              ) : (
                <Check size={14} strokeWidth={2.4} aria-hidden="true" />
              )}
              {saving ? 'Menyimpan...' : 'Simpan Perubahan'}
            </button>
          </div>
        </form>
      </div>

      {confirmClose && (
        <ConfirmDiscardModal
          mode="edit"
          name={item.name}
          onCancel={() => setConfirmClose(false)}
          onDiscard={onClose}
        />
      )}
    </div>
  );
}
