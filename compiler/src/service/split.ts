/**
 * Refactors that split a file: move a container (with everything nested in it) into its own
 * file inside a folder named after the container that uses it, and import it back.
 *
 *   main.vi                          main.vi                     main_screen/header.vi
 *     main main_screen:                from main_screen/header.vi    header:
 *       children: [header, body]  →     import header                 text_content: "Hi"
 *       header:                       main main_screen:
 *         text_content: "Hi"            children: [header, body]
 *       …                               …
 *
 * The new file imports what the moved code uses from this file. The edits never touch the disk:
 * the host creates `newFiles` (refusing to overwrite) and applies `edits` to this document.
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

/** Top-level names of this file that lines [a, b] use but don't define. */
function usedFromHere(t: SymbolTable, a: number, b: number, moved: Set<Sym>): string[] {
  const out = new Set<string>();
  const top = new Set<Sym>([...t.vars.values(), ...t.functions.values(), ...t.containers.values()]);
  for (const [sym, occs] of t.refs) {
    if (!top.has(sym) || moved.has(sym) || sym.file) continue;
    if (sym.decl.line >= a && sym.decl.line <= b) continue;
    if (occs.some((o) => !o.decl && o.loc.line >= a && o.loc.line <= b)) out.add(sym.name);
  }
  return [...out].sort();
}

function containerAtLine(t: SymbolTable, line: number): Sym | null {
  for (const s of t.syms) if (s.kind === 'container' && s.decl.line === line && s.def) return s;
  return null;
}

interface Move { sym: Sym; path: string; range: [number, number]; text: string }

function planMove(st: DocState, t: SymbolTable, s: Sym, folder: string, fileName: string): Move {
  const [a, b] = blockLines(st, s.decl.line);
  const ind = indentOf(st.lines[a - 1]);
  const body = st.lines.slice(a - 1, b).map((l) => (l.trim() ? l.slice(Math.min(ind, indentOf(l))) : ''));
  // A `main` header stays a plain container in its own file.
  body[0] = body[0].replace(/^main\s+/, '');
  const moved = new Set<Sym>([s]);
  const uses = usedFromHere(t, a, b, moved);
  const path = `${dirOf(fileName)}${folder}/${s.name}.vi`;
  const head = uses.length ? `from ${fileName} import ${uses.join(', ')}\n\n` : '';
  return { sym: s, path, range: [a, b], text: head + body.join('\n').replace(/\s+$/, '') + '\n' };
}

/** Edits for this document: remove the moved blocks (and one blank line after each), add imports. */
function applyMoves(st: DocState, moves: Move[]): TextEdit[] {
  const eol = st.eol;
  const edits: TextEdit[] = [];
  for (const m of moves) {
    let [a, b] = m.range;
    // take the blank line(s) before the block with it, so no gap is left behind
    while (a > 1 && !st.lines[a - 2].trim()) a--;
    const startCol = a > 1 ? (st.lines[a - 2].length + 1) : 1;
    const startLine = a > 1 ? a - 1 : 1;
    edits.push({ range: loc(startLine, startCol, b, (st.lines[b - 1] ?? '').length + 1), newText: a > 1 ? '' : '' });
  }
  // imports go after the existing import lines (or at the very top)
  let lastImport = 0;
  for (let i = 0; i < st.lines.length; i++) {
    if (/^(from|import)\b/.test(st.lines[i])) lastImport = i + 1;
    else if (st.lines[i].trim() && !/^\s*<#/.test(st.lines[i])) break;
  }
  const lines = moves.map((m) => `from ${m.path} import ${m.sym.name}`).join(eol);
  const at = lastImport + 1;
  const sep = lastImport ? '' : eol;
  edits.push({ range: loc(at, 1, at, 1), newText: lines + eol + sep });
  return edits;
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
