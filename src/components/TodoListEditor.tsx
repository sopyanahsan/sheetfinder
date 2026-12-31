import { useState, type KeyboardEvent, type RefObject } from 'react';
import { Plus, X } from 'lucide-react';
import { TODO_MAX_ITEMS, TODO_TEXT_MAX, newTodoId } from '../lib/todos';
import type { TodoItem } from '../lib/types';

export interface TodoListEditorProps {
  todos: TodoItem[];
  onChange: (next: TodoItem[]) => void;
  /** Prefix for stable input ids (e.g. "sf-todo"). */
  idPrefix: string;
  inputRef?: RefObject<HTMLInputElement | null>;
  placeholder?: string;
  /** External validation message (e.g. from the form validator). */
  error?: string;
  disabled?: boolean;
}

/**
 * Editable checklist used by the Add/Edit form and the card detail popup: add new todos with
 * Enter or the + button, toggle done with the checkbox, edit text inline, and remove with X.
 */
export function TodoListEditor({
  todos,
  onChange,
  idPrefix,
  inputRef,
  placeholder = 'Tambah todo, tekan Enter…',
  error,
  disabled = false,
}: TodoListEditorProps) {
  const [draft, setDraft] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);

  const addTodo = () => {
    const text = draft.trim();
    if (!text) return;
    if (text.length > TODO_TEXT_MAX) {
      setLocalError(`Setiap todo maksimal ${TODO_TEXT_MAX} karakter.`);
      return;
    }
    if (todos.length >= TODO_MAX_ITEMS) {
      setLocalError(`Maksimal ${TODO_MAX_ITEMS} todo.`);
      return;
    }
    onChange([...todos, { id: newTodoId(), text, done: false }]);
    setDraft('');
    setLocalError(null);
  };

  const onAddKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      e.stopPropagation();
      addTodo();
    }
  };

  const update = (id: string, patch: Partial<TodoItem>) => {
    onChange(todos.map((t) => (t.id === id ? { ...t, ...patch } : t)));
  };

  const remove = (id: string) => {
    onChange(todos.filter((t) => t.id !== id));
  };

  const shownError = localError ?? error;

  return (
    <div className="todo-editor">
      <div className="todo-add">
        <input
          ref={inputRef}
          id={`${idPrefix}-add`}
          className={`todo-input${shownError ? ' has-error' : ''}`}
          type="text"
          value={draft}
          maxLength={TODO_TEXT_MAX}
          placeholder={placeholder}
          autoComplete="off"
          disabled={disabled}
          aria-label="Tambah todo"
          aria-invalid={shownError ? 'true' : undefined}
          aria-describedby={shownError ? `${idPrefix}-err` : undefined}
          onChange={(e) => {
            setDraft(e.target.value);
            setLocalError(null);
          }}
          onKeyDown={onAddKeyDown}
        />
        <button
          type="button"
          className="todo-add-btn"
          onClick={addTodo}
          disabled={disabled || !draft.trim()}
          aria-label="Tambahkan todo"
          title="Tambahkan todo"
        >
          <Plus size={16} strokeWidth={2.4} aria-hidden="true" />
        </button>
      </div>

      {todos.length === 0 ? (
        <p className="todo-empty">Belum ada todo.</p>
      ) : (
        <ul className="todo-list" aria-label="Daftar todo">
          {todos.map((todo, i) => (
            <li key={todo.id} className="todo-row" data-done={todo.done ? 'true' : 'false'}>
              <input
                type="checkbox"
                className="todo-check"
                checked={todo.done}
                disabled={disabled}
                aria-label={`Tandai selesai: ${todo.text || `todo ${i + 1}`}`}
                onChange={(e) => update(todo.id, { done: e.target.checked })}
              />
              <input
                type="text"
                className={`todo-text${todo.done ? ' is-done' : ''}`}
                value={todo.text}
                maxLength={TODO_TEXT_MAX}
                disabled={disabled}
                aria-label={`Teks todo ${i + 1}`}
                placeholder="Tulis todo…"
                onChange={(e) => update(todo.id, { text: e.target.value })}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    (e.target as HTMLInputElement).blur();
                  }
                }}
              />
              <button
                type="button"
                className="todo-del"
                onClick={() => remove(todo.id)}
                disabled={disabled}
                aria-label={`Hapus todo: ${todo.text || `todo ${i + 1}`}`}
                title="Hapus todo"
              >
                <X size={13} strokeWidth={2.2} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}

      {shownError && <p className="todo-error" id={`${idPrefix}-err`} role="alert">{shownError}</p>}
    </div>
  );
}
