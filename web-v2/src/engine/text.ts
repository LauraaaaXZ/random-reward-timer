// Batch import cleaning for the to-do pool. Pure: string in, list out.

export const MAX_TODO_LENGTH = 40;

// "- ", "* ", "+ ", "• ", "· ", "1. ", "1) ", "1、", "(1) ", "（1）"
// A number needs a following non-digit so "1.5 小时阅读" is left alone.
const BULLET = /^(?:[-*+•·▪◦‣]\s*|\d{1,3}(?:[.)．](?!\d)|、)\s*|[(（]\d{1,3}[)）]\s*)/;
const CHECKBOX = /^\[( |x|X)\]\s*/;

/** One raw line → a clean to-do, or null if it should be skipped. */
export function cleanTodoLine(line: string): string | null {
  let s = line.trim();
  if (!s) return null;
  if (/^#{1,6}\s/.test(s)) return null; // markdown heading = section title, not a task
  if (/^[-=*_—\s]{3,}$/.test(s)) return null; // horizontal rule
  s = s.replace(/^>\s*/, ''); // quote
  s = s.replace(BULLET, '');
  const box = CHECKBOX.exec(s);
  if (box) {
    if (box[1] !== ' ') return null; // "- [x]" is already done
    s = s.slice(box[0].length);
  }
  s = s.replace(/\s+/g, ' ').trim();
  if (!s) return null;
  return s.slice(0, MAX_TODO_LENGTH);
}

export function todoKey(text: string): string {
  return text.replace(/\s+/g, ' ').trim().toLowerCase();
}

export interface ImportResult {
  items: string[];
  /** Non-blank lines that were dropped: duplicates, headings, done boxes, over the cap. */
  skipped: number;
}

/** Multi-line paste / .txt / .md → new unique to-dos (blank lines are ignored, not counted). */
export function parseTodoImport(text: string, existing: readonly string[] = [], room = Infinity): ImportResult {
  const seen = new Set(existing.map(todoKey));
  const items: string[] = [];
  let skipped = 0;
  for (const raw of text.split(/\r?\n/)) {
    if (!raw.trim()) continue;
    const clean = cleanTodoLine(raw);
    if (!clean || seen.has(todoKey(clean)) || items.length >= room) {
      skipped += 1;
      continue;
    }
    seen.add(todoKey(clean));
    items.push(clean);
  }
  return { items, skipped };
}
