// Type declarations for shared/todos.js.

export interface TodoItem {
  id: string;
  text: string;
  done: boolean;
}

export const TODO_MAX_ITEMS: number;
export const TODO_TEXT_MAX: number;

export function newTodoId(prefix?: string): string;
export function splitNotesIntoTodoTexts(notes: unknown): string[];
export function todosFromNotes(notes: unknown, prefix?: string): TodoItem[];
