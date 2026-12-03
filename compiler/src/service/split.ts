/**
 * Refactors that split a file: move a container (with everything nested in it) into its own
 * file inside a folder named after the container that uses it. Every file of a project sees every
 * name, so nothing needs importing.
 *
 *   src/main.vi                      src/main.vi                 src/home/header.vi
 *     main home:                       main home:                  header:
 *       children:                  →     children:                   text: "Hi"
 *         header:                          header
 *           text: "Hi"                     body
 *         body
 *
 * A container written inline under `children:` leaves its name there. "Move out" does the same
 * inside this file: the inline block becomes its own top-level block right after the one it came
 * from. The edits never touch the disk: the host creates `newFiles` (refusing to overwrite) and
 * applies `edits` to this document.
 */
import type { DocState } from './document';
import type { Sym, SymbolTable } from './symbols';
import type { TextEdit } from './index';
import { loc } from './util';

export interface NewFile {
  /** Project-relative path ('main_screen/header.vi'). */
  path: string;
  text: string;
}

export interface SplitAction {
  title: string;
  edits: TextEdit[];
  newFiles: NewFile[];
}

const indentOf = (s: string) => s.length - s.trimStart().length;

/** Lines [start, end] (1-based) of the block whose header is `line`, trailing blank lines left out. */
function blockLines(st: DocState, line: number): [number, number] {
  const head = st.lines[line - 1] ?? '';
  const ind = indentOf(head);
  let end = line;
  for (let l = line + 1; l <= st.lines.length; l++) {
    const text = st.lines[l - 1];
    if (!text.trim()) continue;
    if (indentOf(text) <= ind) break;
    end = l;
  }
  return [line, end];
}

const dirOf = (p: string) => (p.includes('/') ? p.slice(0, p.lastIndexOf('/') + 1) : '');
const baseOf = (p: string) => p.slice(p.lastIndexOf('/') + 1).replace(/\.vi$/i, '');

/** The container that lists `s` in its children (or holds it nested), for the folder name. */
function ownerName(t: SymbolTable, s: Sym, fileName: string): string {
  if (s.parent && s.parent.kind !== 'function') return s.parent.name;
  for (const [sym, occs] of t.refs) {
    if (sym !== s) continue;
    for (const o of occs) if (o.role === 'children' && o.owner) return o.owner.name;
  }
  return baseOf(fileName) || 'components';
}

function containerAtLine(t: SymbolTable, line: number): Sym | null {
  for (const s of t.syms) if (s.kind === 'container' && s.decl.line === line && s.def) return s;
  return null;
}

interface Move { sym: Sym; path: string; range: [number, number]; text: string; inline: boolean }

/** The block at `line` sits under a `children:` line (written inline), not beside the attributes. */
function isInlineChild(st: DocState, line: number): boolean {
  const ind = indentOf(st.lines[line - 1] ?? '');
  for (let l = line - 1; l >= 1; l--) {
    const text = st.lines[l - 1]!;
    if (!text.trim() || indentOf(text) >= ind) continue;
    return /^\s*children\s*:\s*((<#.*#>|#.*)\s*)?$/.test(text);
  }
  return false;
}

function planMove(st: DocState, t: SymbolTable, s: Sym, folder: string, fileName: string): Move {
  const [a, b] = blockLines(st, s.decl.line);
  const ind = indentOf(st.lines[a - 1]);
  const body = st.lines.slice(a - 1, b).map((l) => (l.trim() ? l.slice(Math.min(ind, indentOf(l))) : ''));
  // A `main` header stays a plain container in its own file.
  body[0] = body[0].replace(/^main\s+/, '');
  void t;
  const path = `${dirOf(fileName)}${folder}/${s.name}.vi`;
  return { sym: s, path, range: [a, b], text: body.join('\n').replace(/\s+$/, '') + '\n', inline: isInlineChild(st, a) };
}

/** Edits for this document: remove the moved blocks (and one blank line after each). */
function applyMoves(st: DocState, moves: Move[]): TextEdit[] {
  const edits: TextEdit[] = [];
  for (const m of moves) {
    let [a, b] = m.range;
    if (m.inline) {
      // the child stays in the list, by name
      const ind = ' '.repeat(indentOf(st.lines[a - 1] ?? ''));
      edits.push({ range: loc(a, 1, b, (st.lines[b - 1] ?? '').length + 1), newText: `${ind}${m.sym.name}` });
      continue;
    }
    // take the blank line(s) before the block with it, so no gap is left behind
    while (a > 1 && !st.lines[a - 2].trim()) a--;
    const startCol = a > 1 ? (st.lines[a - 2].length + 1) : 1;
    const startLine = a > 1 ? a - 1 : 1;
    edits.push({ range: loc(startLine, startCol, b, (st.lines[b - 1] ?? '').length + 1), newText: a > 1 ? '' : '' });
  }
  return edits;
}

/** "Move out": an inline child becomes its own top-level block after the one it is in. */
function moveOut(st: DocState, s: Sym): SplitAction | null {
  const [a, b] = blockLines(st, s.decl.line);
  if (!isInlineChild(st, a)) return null;
  let root = a;
  while (root > 1 && (indentOf(st.lines[root - 1] ?? '') > 0 || !st.lines[root - 1]!.trim())) root--;
  const [, rootEnd] = blockLines(st, root);
  const ind = indentOf(st.lines[a - 1]!);
  const body = st.lines.slice(a - 1, b).map((l) => (l.trim() ? l.slice(Math.min(ind, indentOf(l))) : ''));
  const eol = st.eol;
  const end = (st.lines[rootEnd - 1] ?? '').length + 1;
  return {
    title: `Move '${s.name}' out (its own block in this file)`,
    edits: [
      { range: loc(a, 1, b, (st.lines[b - 1] ?? '').length + 1), newText: `${' '.repeat(ind)}${s.name}` },
      { range: loc(rootEnd, end, rootEnd, end), newText: eol + eol + body.join(eol).replace(/\s+$/, '') },
    ],
    newFiles: [],
  };
}

/** Refactors offered on a container header line. */
export function splitActions(st: DocState, t: SymbolTable, line: number, fileName: string): SplitAction[] {
  const s = containerAtLine(t, line);
  if (!s || s.file) return [];
  const out: SplitAction[] = [];
  const isRoot = !s.parent && (s.isMain || t.program.main === s.name);
  if (!isRoot) {
    const folder = ownerName(t, s, fileName);
    const m = planMove(st, t, s, folder, fileName);
    out.push({ title: `Move '${s.name}' to ${m.path}`, edits: applyMoves(st, [m]), newFiles: [{ path: m.path, text: m.text }] });
    const out1 = moveOut(st, s);
    if (out1) out.unshift(out1);
  }
  const kids = [...(s.locals?.values() ?? [])].filter((k) => k.kind === 'container' && k.def && k.decl.line > s.decl.line);
  if (kids.length >= 1) {
    const moves = kids.map((k) => planMove(st, t, k, s.name, fileName));
    out.push({
      title: kids.length === 1 ? `Move '${kids[0].name}' into ${dirOf(fileName)}${s.name}/` : `Split '${s.name}' into files (${kids.length} containers → ${dirOf(fileName)}${s.name}/)`,
      edits: applyMoves(st, moves),
      newFiles: moves.map((m) => ({ path: m.path, text: m.text })),
    });
  }
  return out;
}
