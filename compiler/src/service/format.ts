/**
 * Formatter: 2-space indentation, `name: value` spacing, one blank line around
 * top-level blocks (at most one blank line anywhere), no trailing whitespace,
 * one final newline. String contents and comment interiors are never touched.
 * Safety net: if the re-lexed result's tokens differ from the original's (or the
 * file doesn't lex), no edits are returned.
 */
import type { Token } from '../token';
import { tokenize } from '../lexer';
import type { TextEdit, ViDocument } from './index';
import { stateOf } from './document';
import { lineTokens } from './scan';
import { loc } from './util';

type RowKind = 'blank' | 'code' | 'comment' | 'cont' | 'raw';
interface Row {
  text: string;
  kind: RowKind;
  indent: number;
  /** Starts a top-level item (indent 0 code or comment). */
  top: boolean;
  /** Comment row (or interior row of one) at the top level: attaches to the next item. */
  attach?: boolean;
}

function sameTokens(a: Token[], b: Token[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i].type !== b[i].type || a[i].value !== b[i].value) return false;
  }
  return true;
}

const NAME_KW = new Set(['event_listeners', 'all', 'range']);

export function formatEdits(doc: ViDocument): TextEdit[] {
  const st = stateOf(doc);
  const source = doc.source;
  let before: Token[];
  try {
    before = tokenize(source);
  } catch {
    return [];
  }
  const s = st.scan;
  const n = st.lines.length;
  const rows: Row[] = [];
  const delta = new Map<number, number>();
  const stack: number[] = [0];

  // indentation of each code logical line
  const levelIndent = new Map<number, number>();
  for (let l = 1; l <= n; l++) {
    const inf = s.info[l];
    if (inf.blank || inf.logicalStart !== l || inf.inString || inf.inComment) continue;
    while (stack.length > 1 && stack[stack.length - 1] > inf.indent) stack.pop();
    if (inf.indent > stack[stack.length - 1]) stack.push(inf.indent);
    const ni = 2 * (stack.length - 1);
    levelIndent.set(l, ni);
    delta.set(l, ni - inf.indent);
  }
  const nextCodeIndent = (from: number): number => {
    for (let l = from; l <= n; l++) if (levelIndent.has(l)) return levelIndent.get(l)!;
    return 0;
  };

  for (let l = 1; l <= n; l++) {
    const text = st.lines[l - 1];
    const inf = s.info[l];
    const trimmed = text.trim();
    if (inf.inComment) {
      const prevRow = rows[rows.length - 1];
      rows.push({ text, kind: 'raw', indent: inf.indent, top: false, attach: !!prevRow?.attach });
      continue;
    }
    if (inf.inString || (inf.inBracket && inf.logicalStart !== l)) {
      // continuation: shift with its logical line
      const d = delta.get(inf.logicalStart) ?? 0;
      if (trimmed === '') {
        rows.push({ text: inf.inString ? text : '', kind: inf.inString ? 'cont' : 'blank', indent: 0, top: false });
        continue;
      }
      const ni = Math.max(0, inf.indent + d);
      const body = text.slice(inf.indent);
      rows.push({ text: ' '.repeat(ni) + (endsInString(st, l) ? body : body.trimEnd()), kind: 'cont', indent: ni, top: false });
      continue;
    }
    if (trimmed === '') {
      rows.push({ text: '', kind: 'blank', indent: 0, top: false });
      continue;
    }
    if (inf.blank) {
      // comment-only line: indent like the next code line
      const ni = nextCodeIndent(l + 1);
      const body = text.slice(inf.indent);
      const keepEnd = commentContinues(st, l);
      rows.push({ text: ' '.repeat(ni) + (keepEnd ? body : body.trimEnd()), kind: 'comment', indent: ni, top: ni === 0, attach: ni === 0 });
      continue;
    }
    const ni = levelIndent.get(l) ?? inf.indent;
    let body = text.slice(inf.indent);
    // `name: value` spacing
    const toks = lineTokens(s, l);
    const t0 = toks[0];
    const t1 = toks[1];
    if (t0 && t1 && (t0.type === 'ident' || (t0.type === 'keyword' && NAME_KW.has(t0.text))) && t1.text === ':' && t1.line === l && body.startsWith(t0.text)) {
      const t2 = toks[2];
      const rest = t2 && t2.line === l ? text.slice(t2.col - 1) : text.slice(t1.endCol - 1).trimStart();
      body = t0.text + ':' + (rest.length ? ' ' + rest : '');
    }
    if (!endsInString(st, l) && !commentContinues(st, l)) body = body.trimEnd();
    rows.push({ text: ' '.repeat(ni) + body, kind: 'code', indent: ni, top: ni === 0 });
  }

  // ── blank lines ──
  interface Item { rows: Row[]; block: boolean; blanksBefore: number }
  const items: Item[] = [];
  let pendingBlanks = 0;
  let prevNonBlank: Row | null = null;
  for (const r of rows) {
    if (r.kind === 'blank') {
      pendingBlanks++;
      continue;
    }
    const attached = prevNonBlank && prevNonBlank.attach && pendingBlanks === 0;
    if (r.top && !attached) {
      items.push({ rows: [r], block: false, blanksBefore: pendingBlanks });
    } else if (items.length === 0) {
      items.push({ rows: [r], block: false, blanksBefore: pendingBlanks });
    } else {
      const cur = items[items.length - 1];
      if (pendingBlanks > 0) cur.rows.push({ text: '', kind: 'blank', indent: 0, top: false });
      cur.rows.push(r);
    }
    pendingBlanks = 0;
    prevNonBlank = r;
  }
  for (const it of items) it.block = it.rows.some((r) => (r.kind === 'code' && r.indent > 0) || r.kind === 'cont');
  const out: string[] = [];
  items.forEach((it, i) => {
    if (i > 0) {
      const prev = items[i - 1];
      const blanks = prev.block || it.block ? 1 : Math.min(it.blanksBefore, 1);
      for (let k = 0; k < blanks; k++) out.push('');
    }
    const starts = nestedStarts(it.rows);
    it.rows.forEach((r, k) => {
      // one blank line before each nested container (and the comment above it)
      if (starts.has(k) && k > 0 && it.rows[k - 1].kind !== 'blank') out.push('');
      out.push(r.text);
    });
  });
  const eol = st.eol;
  const formatted = out.length ? out.join(eol) + eol : '';
  if (formatted === source) return [];
  try {
    if (!sameTokens(before, tokenize(formatted))) return [];
  } catch {
    return [];
  }
  return [minimalEdit(source, formatted)];
}

const HEADER = /^[A-Za-z_]\w*:\s*(<#.*)?$/;
const FN_HEADER = /^(main\s+)?[A-Za-z_]\w*\s*\(.*\)\s*:\s*(<#.*)?$/;

/**
 * Rows (of one top-level container) where a nested container block starts: its header,
 * or the comment lines directly above it. Function bodies are left alone (their `name:`
 * blocks change containers, they don't define them).
 */
function nestedStarts(rows: Row[]): Set<number> {
  const out = new Set<number>();
  const first = rows.find((r) => r.kind === 'code');
  if (!first || first.indent !== 0 || FN_HEADER.test(first.text.trim())) return out;
  for (let k = 1; k < rows.length; k++) {
    const r = rows[k];
    if (r.kind !== 'code' || r.indent === 0 || !HEADER.test(r.text.trim())) continue;
    const next = rows.slice(k + 1).find((x) => x.kind === 'code');
    if (!next || next.indent <= r.indent) continue;
    let s = k;
    while (s > 1 && rows[s - 1].kind === 'comment' && rows[s - 1].indent === r.indent) s--;
    out.add(s);
  }
  return out;
}

/** The line ends inside a string that continues on the next line. */
function endsInString(st: ReturnType<typeof stateOf>, l: number): boolean {
  return !!st.scan.info[l + 1]?.inString;
}
function commentContinues(st: ReturnType<typeof stateOf>, l: number): boolean {
  return !!st.scan.info[l + 1]?.inComment;
}

function posAt(text: string, offset: number): { line: number; col: number } {
  let line = 1;
  let last = -1;
  for (let i = text.indexOf('\n'); i >= 0 && i < offset; i = text.indexOf('\n', i + 1)) {
    line++;
    last = i;
  }
  return { line, col: offset - last };
}

function minimalEdit(a: string, b: string): TextEdit {
  let p = 0;
  const max = Math.min(a.length, b.length);
  while (p < max && a.charCodeAt(p) === b.charCodeAt(p)) p++;
  // don't split a \r\n pair
  if (p > 0 && a[p - 1] === '\r') p--;
  let s = 0;
  while (s < max - p && a.charCodeAt(a.length - 1 - s) === b.charCodeAt(b.length - 1 - s)) s++;
  // don't end the edit between \r and \n
  if (s > 0 && a[a.length - s] === '\n' && a[a.length - s - 1] === '\r') s--;
  const start = posAt(a, p);
  const end = posAt(a, a.length - s);
  return { range: loc(start.line, start.col, end.line, end.col), newText: b.slice(p, b.length - s) };
}
