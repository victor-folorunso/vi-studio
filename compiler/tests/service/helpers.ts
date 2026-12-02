import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createDocument, type Position, type TextEdit, type ViDocument } from '../../src/service';

const here = dirname(fileURLToPath(import.meta.url));

/** Build a document from source containing one `|` cursor marker. */
export function at(src: string): { doc: ViDocument; pos: Position; source: string } {
  const i = src.indexOf('|');
  if (i < 0) throw new Error('no cursor marker');
  const source = src.slice(0, i) + src.slice(i + 1);
  const before = source.slice(0, i).split('\n');
  return { doc: createDocument(source), pos: { line: before.length, col: before[before.length - 1].length + 1 }, source };
}

/** Position of the n-th (0-based) occurrence of `word` in `source` (cursor at its first char + offset). */
export function posOf(source: string, word: string, nth = 0, offset = 0): Position {
  let i = -1;
  for (let k = 0; k <= nth; k++) {
    i = source.indexOf(word, i + 1);
    if (i < 0) throw new Error(`'${word}' #${nth} not found`);
  }
  const before = source.slice(0, i).split('\n');
  return { line: before.length, col: before[before.length - 1].length + 1 + offset };
}

export function fixture(name: string): string {
  return readFileSync(join(here, '..', 'fixtures', name), 'utf8');
}

/** Apply edits (non-overlapping) to a source. */
export function applyEdits(source: string, edits: TextEdit[]): string {
  const lines = source.split('\n');
  const offset = (line: number, col: number): number => {
    let o = 0;
    for (let l = 1; l < line; l++) o += lines[l - 1].length + 1;
    return o + col - 1;
  };
  const sorted = edits
    .map((e) => ({ s: offset(e.range.line, e.range.col), e: offset(e.range.endLine, e.range.endCol), t: e.newText }))
    .sort((a, b) => b.s - a.s);
  let out = source;
  for (const e of sorted) out = out.slice(0, e.s) + e.t + out.slice(e.e);
  return out;
}

/** Text covered by a range. */
export function textAt(source: string, r: { line: number; col: number; endLine: number; endCol: number }): string {
  const lines = source.split('\n');
  if (r.line === r.endLine) return lines[r.line - 1].slice(r.col - 1, r.endCol - 1);
  const parts = [lines[r.line - 1].slice(r.col - 1)];
  for (let l = r.line + 1; l < r.endLine; l++) parts.push(lines[l - 1]);
  parts.push(lines[r.endLine - 1].slice(0, r.endCol - 1));
  return parts.join('\n');
}

export const labels = (items: Array<{ label: string }>): string[] => items.map((i) => i.label);
