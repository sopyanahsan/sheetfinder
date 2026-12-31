// Todo-list helpers shared by the browser bundle and the Node API. Plain ESM JavaScript so the
// same code runs in Vite, Node tests/local dev, and Vercel's serverless runtime; types live in
// shared/todos.d.ts.

export const TODO_MAX_ITEMS = 50;
export const TODO_TEXT_MAX = 200;

let todoSeq = 0;

/** Short unique id for a new checklist item (safe for React keys within a workspace). */
export function newTodoId(prefix = 'todo') {
  todoSeq += 1;
  return `${prefix}-${Date.now().toString(36)}-${todoSeq.toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

/**
 * Splits legacy "Catatan" free text into todo-sized chunks: one item per non-empty line, and
 * long lines are wrapped at spaces to fit TODO_TEXT_MAX characters. At most TODO_MAX_ITEMS.
 * @param {unknown} notes
 * @returns {string[]}
 */
export function splitNotesIntoTodoTexts(notes) {
  const raw = String(notes ?? '').replace(/\r\n?/g, '\n');
  const out = [];
  for (const line of raw.split('\n')) {
    let rest = line.trim();
    if (!rest) continue;
    while (rest.length > TODO_TEXT_MAX) {
      let cut = rest.lastIndexOf(' ', TODO_TEXT_MAX);
      if (cut < TODO_TEXT_MAX * 0.5) cut = TODO_TEXT_MAX;
      out.push(rest.slice(0, cut).trim());
      rest = rest.slice(cut).trim();
      if (out.length >= TODO_MAX_ITEMS) break;
    }
    if (rest && out.length < TODO_MAX_ITEMS) out.push(rest);
    if (out.length >= TODO_MAX_ITEMS) break;
  }
  return out;
}

/**
 * Converts legacy Catatan text into todo items (all unchecked). Empty notes → [].
 * @param {unknown} notes
 * @param {string} [prefix]
 * @returns {{ id: string, text: string, done: boolean }[]}
 */
export function todosFromNotes(notes, prefix = 'legacy') {
  return splitNotesIntoTodoTexts(notes).map((text, i) => ({ id: `${prefix}-${i + 1}`, text, done: false }));
}
