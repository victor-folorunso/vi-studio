/**
 * Text-level container lookups for Inspect (editor ⇄ phone outline).
 * A container header is a line holding only `name:`, `main name:` or, for a container that takes
 * values, `name(params):`; its body is indented below it.
 */
import type { monaco } from './monaco';

const HEADER = /^(\s*)(?:main\s+)?([A-Za-z_][\w]*)\s*(?:\([^()]*\))?\s*:\s*(#.*)?$/;
const NOT_CONTAINERS = new Set(['children', 'width', 'height']);

/** Line number (1-based) of the container header `name:` in this text, or 0. */
export function headerIn(text: string, name: string): number {
  const lines = text.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const m = HEADER.exec(lines[i]);
    if (m && m[2] === name) return i + 1;
  }
  return 0;
}

/** Line of the container header `name:` in the model, or 0. */
export function headerLine(model: monaco.editor.ITextModel, name: string): number {
  if (NOT_CONTAINERS.has(name)) return 0;
  const n = model.getLineCount();
  for (let i = 1; i <= n; i++) {
    const m = HEADER.exec(model.getLineContent(i));
    if (m && m[2] === name) return i;
  }
  return 0;
}

/**
 * The container at a position: the container name under the cursor when it names one,
 * else the container whose body holds the line (walking up to a less-indented header).
 */
export function containerAt(model: monaco.editor.ITextModel, line: number, col: number): string | null {
  const w = model.getWordAtPosition({ lineNumber: line, column: col });
  if (w && headerLine(model, w.word)) return w.word;
  const text = model.getLineContent(line);
  let indent = text.trim() ? text.length - text.trimStart().length : Infinity;
  const own = HEADER.exec(text);
  if (own && !NOT_CONTAINERS.has(own[2]) && text.trim().endsWith(':')) return own[2];
  for (let i = line - 1; i >= 1; i--) {
    const t = model.getLineContent(i);
    if (!t.trim()) continue;
    const ind = t.length - t.trimStart().length;
    if (ind >= indent) continue;
    const m = HEADER.exec(t);
    if (m && !NOT_CONTAINERS.has(m[2])) return m[2];
    if (/^\s*(?:main\s+)?\w+\s*\(.*\)\s*:\s*$/.test(t)) return null; // inside a function
    indent = ind;
    if (ind === 0) return null;
  }
  return null;
}
