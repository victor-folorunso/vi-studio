/** Quick fixes for compiler diagnostics. */
import type { Loc } from '../ast';
import type { Diagnostic } from '../diagnostics';
import { ATTRIBUTES, BUILTINS, EVENT_NAMES } from '../vocab';
import { nestEdits, nestPlan } from './nest';
import { splitActions } from './split';
import { normalizeImportPath } from '../link';
import type { CodeAction, TextEdit, ViDocument } from './index';
import { stateOf, symbolsOf, type DocState } from './document';
import { logicalEnd } from './scan';
import type { SymbolTable } from './symbols';
import { closest, isIdentifier, loc, overlaps } from './util';

function diagLoc(d: Diagnostic): Loc {
  return loc(d.line, d.col, d.endLine, d.endCol);
}

function quoted(msg: string): string | null {
  return /'([^']+)'/.exec(msg)?.[1] ?? null;
}

/** Insertion point after the top-level block containing `line`, with blank-line padding. */
function afterTopLevelBlock(st: DocState, line: number, block: string): TextEdit {
  const s = st.scan;
  const n = st.lines.length;
  let start = Math.min(Math.max(line, 1), n);
  while (start > 1 && (s.info[start].blank || s.info[start].indent > 0 || s.info[start].logicalStart !== start)) start--;
  let last = start;
  for (let l = start + 1; l <= n; l++) {
    const inf = s.info[l];
    if (inf.blank) continue;
    if (inf.indent === 0 && inf.logicalStart === l && !inf.inString && !inf.inComment) break;
    last = l;
  }
  last = Math.max(last, logicalEnd(s, last));
  const endCol = (st.lines[last - 1] ?? '').length + 1;
  const nextBlank = last >= n || (st.lines[last] ?? '').trim() === '';
  const eol = st.eol;
  const text = eol + eol + block.split('\n').join(eol) + (nextBlank ? '' : eol);
  return { range: loc(last, endCol, last, endCol), newText: text };
}

/** Delete whole lines [from, to]. */
function deleteLines(st: DocState, from: number, to: number): TextEdit {
  const n = st.lines.length;
  if (to < n) return { range: loc(from, 1, to + 1, 1), newText: '' };
  if (from > 1) return { range: loc(from - 1, st.lines[from - 2].length + 1, to, st.lines[to - 1].length + 1), newText: '' };
  return { range: loc(from, 1, to, st.lines[to - 1].length + 1), newText: '' };
}

function containerFix(st: DocState, t: SymbolTable, d: Diagnostic, out: CodeAction[]): void {
  const name = quoted(d.message);
  if (!name || !isIdentifier(name)) return;
  if (/is a function, not a container/.test(d.message)) return;
  const hidden = /is defined inside '([^']+)'/.exec(d.message);
  if (hidden) {
    out.push({
      title: `Use '${hidden[1]}.${name}'`,
      fixes: [d.code!],
      edits: [{ range: diagLoc(d), newText: `${hidden[1]}.${name}` }],
    });
    return;
  }
  for (const c of closest(name, [...t.containers.keys()], 2)) {
    out.push({ title: `Change to '${c}'`, fixes: [d.code!], edits: [{ range: diagLoc(d), newText: c }] });
  }
  out.push({
    title: `Create container '${name}'`,
    fixes: [d.code!],
    isPreferred: out.length === 0,
    edits: [afterTopLevelBlock(st, d.line, `${name}:\n  width: max\n  height: 10`)],
  });
}

function functionFix(st: DocState, t: SymbolTable, d: Diagnostic, out: CodeAction[]): void {
  const name = quoted(d.message);
  if (!name || !isIdentifier(name)) return;
  // argument names from the call
  const params: string[] = [];
  const call = findCallArgs(t, d);
  call.forEach((a, i) => {
    let p = a && isIdentifier(a) ? a : `arg${i + 1}`;
    while (params.includes(p)) p += '_';
    params.push(p);
  });
  const near = closest(name, [...t.functions.values()].filter((f) => f.kind === 'function').map((f) => f.name).concat(BUILTINS.map((b) => b.name)), 2);
  for (const c of near) out.push({ title: `Change to '${c}'`, fixes: [d.code!], edits: [{ range: diagLoc(d), newText: c }] });
  out.push({
    title: `Create function '${name}()'`,
    fixes: [d.code!],
    isPreferred: near.length === 0,
    edits: [afterTopLevelBlock(st, d.line, `${name}(${params.join(', ')}):\n  <# TODO #>`)],
  });
}

/** Simple names of the arguments of the call whose callee is at the diagnostic. */
function findCallArgs(t: SymbolTable, d: Diagnostic): Array<string | null> {
  let found: Array<string | null> = [];
  const visit = (e: unknown): void => {
    if (!e || typeof e !== 'object') return;
    const x = e as { kind?: string; callee?: { loc: Loc }; args?: Array<{ kind: string; name?: string }> };
    if (x.kind === 'call' && x.callee && x.callee.loc.line === d.line && x.callee.loc.col === d.col) {
      found = (x.args ?? []).map((a) => (a.kind === 'var' ? (a.name ?? null) : null));
      return;
    }
    for (const v of Object.values(e as Record<string, unknown>)) {
      if (Array.isArray(v)) v.forEach(visit);
      else if (v && typeof v === 'object' && !('line' in (v as object) && 'endCol' in (v as object))) visit(v);
    }
  };
  visit(t.program);
  return found;
}

function attributeFix(d: Diagnostic, out: CodeAction[]): void {
  const name = quoted(d.message);
  if (!name) return;
  const events = /Unknown event/.test(d.message);
  const pool = events ? EVENT_NAMES : ATTRIBUTES.map((a) => a.name);
  closest(name, pool, 3).forEach((c, i) => {
    out.push({ title: `Change to '${c}'`, fixes: [d.code!], isPreferred: i === 0, edits: [{ range: diagLoc(d), newText: c }] });
  });
}

/** 'helper' is in widgets.vi but not imported → add it to that file's import line (or a new one). */
function importFix(st: DocState, d: Diagnostic, out: CodeAction[]): void {
  const m = /^'([^']+)' is in (\S+) but/.exec(d.message);
  if (!m) return;
  const [, name, path] = m;
  const IMPORT = /^from[ \t]+(.+?)[ \t]+import[ \t]+(.+?)[ \t]*(<#.*)?$/;
  let lastImport = 0;
  for (let i = 0; i < st.lines.length; i++) {
    const text = st.lines[i];
    if (/^(from|import)\b/.test(text)) lastImport = i + 1;
    const im = IMPORT.exec(text);
    if (!im || normalizeImportPath(im[1]) !== path || im[2].trim() === '*') continue;
    const end = text.indexOf(im[2]) + im[2].length;
    out.push({
      title: `Add '${name}' to the import from ${path}`,
      fixes: [d.code!],
      isPreferred: true,
      edits: [{ range: loc(i + 1, end + 1, i + 1, end + 1), newText: `, ${name}` }],
    });
    return;
  }
  out.push({
    title: `Import '${name}' from ${path}`,
    fixes: [d.code!],
    isPreferred: true,
    edits: [{ range: loc(lastImport + 1, 1, lastImport + 1, 1), newText: `from ${path} import ${name}${st.eol}` }],
  });
}

function mainFix(st: DocState, t: SymbolTable, d: Diagnostic, out: CodeAction[]): void {
  if (!/Nothing to run|No main container/.test(d.message)) return;
  const first = [...t.containers.values()].find((c) => c.kind === 'container' && !c.parent);
  if (first) {
    out.push({
      title: `Mark '${first.name}' as the main container`,
      fixes: [d.code!],
      isPreferred: true,
      edits: [{ range: loc(first.decl.line, first.decl.col, first.decl.line, first.decl.col), newText: 'main ' }],
    });
  }
  const fn = !first
    ? [...t.functions.values()].find((f) => f.kind === 'function' && !f.parent && (f.params?.length ?? 0) === 0)
    : undefined;
  if (fn) {
    out.push({
      title: `Run '${fn.name}' as a console program (main ${fn.name}())`,
      fixes: [d.code!],
      isPreferred: true,
      edits: [{ range: loc(fn.decl.line, fn.decl.col, fn.decl.line, fn.decl.col), newText: 'main ' }],
    });
  }
  const eol = st.eol;
  const block = ['main main_screen:', `  children: [${first ? first.name : ''}]`].join(eol);
  if (first) {
    const line = first.decl.line;
    out.push({ title: 'Add main container', fixes: [d.code!], edits: [{ range: loc(line, 1, line, 1), newText: block + eol + eol }] });
  } else {
    const n = st.lines.length;
    const lastText = st.lines[n - 1] ?? '';
    const pad = st.lines.some((l) => l.trim() !== '') ? (lastText.trim() === '' ? eol : eol + eol) : '';
    out.push({ title: 'Add main container', fixes: [d.code!], isPreferred: true, edits: [{ range: loc(n, lastText.length + 1, n, lastText.length + 1), newText: pad + block + eol }] });
  }
}

function duplicateFix(st: DocState, d: Diagnostic, out: CodeAction[]): void {
  const s = st.scan;
  const start = s.info[d.line]?.logicalStart ?? d.line;
  if (start !== d.line) return;
  const end = logicalEnd(s, start);
  const name = quoted(d.message) ?? 'attribute';
  out.push({ title: `Remove duplicate '${name}'`, fixes: [d.code!], isPreferred: true, edits: [deleteLines(st, start, end)] });
}

function colonFix(st: DocState, d: Diagnostic, out: CodeAction[]): void {
  const text = st.lines[d.line - 1] ?? '';
  let i = Math.min(d.col - 1, text.length);
  while (i > 0 && (text[i - 1] === ' ' || text[i - 1] === '\t')) i--;
  if (i === 0) return;
  const after = text.slice(i);
  const needsSpace = after.length > 0 && !/^\s/.test(after);
  out.push({ title: "Add ':'", fixes: [d.code!], isPreferred: true, edits: [{ range: loc(d.line, i + 1, d.line, i + 1), newText: needsSpace ? ': ' : ':' }] });
}

export function codeActions(doc: ViDocument, range: Loc, diagnostics: Diagnostic[]): CodeAction[] {
  const st = stateOf(doc);
  const t = symbolsOf(doc);
  const diags = diagnostics.length > 0 ? diagnostics : doc.diagnostics.filter((d) => overlaps(diagLoc(d), range));
  const out: CodeAction[] = [];
  for (const d of diags) {
    const before = out.length;
    const acts: CodeAction[] = [];
    switch (d.code) {
      case 'codegen/unknown-container':
        containerFix(st, t, d, acts);
        break;
      case 'codegen/unknown-function':
        functionFix(st, t, d, acts);
        break;
      case 'codegen/unknown-attribute':
        attributeFix(d, acts);
        break;
      case 'codegen/missing-main':
        mainFix(st, t, d, acts);
        break;
      case 'link/not-imported':
        importFix(st, d, acts);
        break;
      case 'codegen/duplicate-attribute':
        duplicateFix(st, d, acts);
        break;
      case 'parse/expected-colon':
        colonFix(st, d, acts);
        break;
    }
    void before;
    for (const a of acts) if (!out.some((o) => o.title === a.title)) out.push(a);
  }
  // Source action: tidy single-use containers into their parent.
  const plan = nestPlan(stateOf(doc));
  if (plan.size > 0) {
    const names = [...plan.keys()];
    out.push({
      title: names.length === 1
        ? `Nest '${names[0]}' inside '${plan.get(names[0])}' (only used there)`
        : `Nest ${names.length} containers inside the one parent that uses each`,
      edits: nestEdits(doc),
    });
  }
  // Refactors on a container header: move it (or its nested containers) into files.
  if (range.line === range.endLine) {
    for (const a of splitActions(st, t, range.line, st.opts?.fileName ?? 'main.vi')) {
      out.push({ title: a.title, edits: a.edits, newFiles: a.newFiles, kind: 'refactor' });
    }
  }
  return out;
}
