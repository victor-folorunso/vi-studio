/**
 * Cursor context: where is the cursor, syntactically? Works from the tolerant
 * scanner only (never the AST), so it gives the right answer on the line being
 * typed even when the file doesn't parse.
 */
import type { Loc } from '../ast';
import { COLOR_NAMES } from '../vocab';
import type { DocState } from './document';
import { logicalEnd, rangeTokens, scan, type SToken } from './scan';
import { loc } from './util';

export type BlockKind = 'container' | 'function' | 'control' | 'modify' | 'config' | 'splash' | 'screens' | 'configBlock';

export interface Block {
  kind: BlockKind;
  /** Header line. */
  line: number;
  indent: number;
  name: string;
  /** Header tokens. */
  tokens: SToken[];
  /** for-loop variable (control blocks). */
  forVar?: string;
  /** Modify target path (`a.b.c:`). */
  target?: string[];
}

export type ContextKind =
  | 'none'
  | 'top'
  | 'attrName'
  | 'statement'
  | 'value'
  | 'expr'
  | 'member'
  | 'shade'
  | 'eventKey'
  | 'styleKey'
  | 'operator'
  | 'newName'
  | 'mainName'
  | 'forIn';

export interface CursorContext {
  kind: ContextKind;
  /** The partial word before the cursor. */
  prefix: string;
  /** Range of the partial word (start → cursor). */
  range: Loc;
  /** Enclosing blocks, innermost first. */
  blocks: Block[];
  /** value: the attribute (or config/splash/style key). */
  attr?: string;
  /** value: where the attribute line is. */
  attrIn?: 'container' | 'modify' | 'function' | 'config' | 'splash' | 'style' | 'event_listeners';
  /** value: tokens after the colon, before the cursor. */
  valueTokens?: SToken[];
  /** member: the object expression's tokens (before the dot). */
  object?: SToken[];
  /** shade: the colour word. */
  colour?: string;
  /** Cursor is inside a string (not in a placeholder). */
  inString?: boolean;
  /** Inside a `{…}` placeholder of a string. */
  inPlaceholder?: boolean;
  /** Inside call arguments. */
  inCall?: boolean;
  /** The logical line's tokens before the cursor (prefix excluded). */
  tokens: SToken[];
}

const NAME_KW = new Set(['event_listeners', 'all', 'range']);
const isNameTok = (t: SToken | undefined): boolean => !!t && (t.type === 'ident' || (t.type === 'keyword' && NAME_KW.has(t.text)));
const VALUE_END = new Set(['ident', 'number', 'string', 'path']);

function indentOf(s: string): number {
  let i = 0;
  while (i < s.length && (s[i] === ' ' || s[i] === '\t')) i++;
  return i;
}

/** Enclosing header blocks of a line with the given indentation, innermost first. */
export function blockChain(st: DocState, fromLine: number, indent: number): Block[] {
  const s = st.scan;
  const raw: Array<{ line: number; indent: number; tokens: SToken[] }> = [];
  let cur = indent;
  for (let l = fromLine - 1; l >= 1 && cur > 0; l--) {
    const inf = s.info[l];
    if (!inf || inf.blank || inf.logicalStart !== l || inf.inString || inf.inComment) continue;
    if (inf.indent >= cur) continue;
    cur = inf.indent;
    const toks = rangeTokens(s, l, logicalEnd(s, l));
    if (toks.length > 0 && toks[toks.length - 1].text === ':') raw.push({ line: l, indent: inf.indent, tokens: toks });
  }
  // classify from the outside in
  const out: Block[] = [];
  let parent: Block | null = null;
  for (let i = raw.length - 1; i >= 0; i--) {
    const b = classify(raw[i].tokens, parent, raw[i].line, raw[i].indent);
    out.unshift(b);
    parent = b;
  }
  return out;
}

function classify(toks: SToken[], parent: Block | null, line: number, indent: number): Block {
  const base = { line, indent, tokens: toks };
  const t0 = toks[0];
  if (t0.type === 'keyword' && ['if', 'else', 'for', 'while'].includes(t0.text)) {
    return { ...base, kind: 'control', name: t0.text, forVar: t0.text === 'for' && toks[1]?.type === 'ident' ? toks[1].text : undefined };
  }
  if (t0.type === 'keyword' && t0.text === 'main') return { ...base, kind: 'container', name: toks[1]?.text ?? '' };
  if (isNameTok(t0) && toks[1]?.text === '(') return { ...base, kind: 'function', name: t0.text };
  if (isNameTok(t0) && toks[1]?.text === '.') {
    const target: string[] = [];
    for (let i = 0; i < toks.length - 1; i += 2) target.push(toks[i].text);
    return { ...base, kind: 'modify', name: target.join('.'), target };
  }
  const name = t0.text;
  if (!parent) return { ...base, kind: name === 'config' && toks.length === 2 ? 'config' : 'container', name };
  switch (parent.kind) {
    case 'container':
      return { ...base, kind: 'container', name };
    case 'function':
    case 'control':
    case 'modify':
      return { ...base, kind: 'modify', name, target: [name] };
    case 'config':
      return { ...base, kind: name === 'splash' ? 'splash' : name === 'screens' ? 'screens' : 'configBlock', name };
    default:
      return { ...base, kind: 'configBlock', name };
  }
}

/** Index in `text` of the unmatched `{` that opens the placeholder containing `idx`, or -1. */
function openPlaceholder(text: string, idx: number): number {
  let open = -1;
  for (let i = 0; i < idx; i++) {
    const ch = text[i];
    if (ch === '\\') {
      i++;
      continue;
    }
    if (ch === '{') {
      if (open < 0 && text[i + 1] === '{') {
        i++;
        continue;
      }
      if (open < 0) open = i;
    } else if (ch === '}' && open >= 0) open = -1;
  }
  return open;
}

export function getContext(st: DocState, line: number, colIn: number): CursorContext {
  const s = st.scan;
  const text = st.lines[line - 1] ?? '';
  const col = Math.max(1, Math.min(colIn, text.length + 1));
  const empty = loc(line, col, line, col);
  const none = (blocks: Block[] = []): CursorContext => ({ kind: 'none', prefix: '', range: empty, blocks, tokens: [] });
  if (!s.info[line]) return none();

  const start = s.info[line].logicalStart;
  const all = rangeTokens(s, start, line);
  // comments
  const inf = s.info[line];
  for (let k = Math.max(0, inf.firstTok - 1); k < inf.endTok && k < s.tokens.length; k++) {
    const t = s.tokens[k];
    if (t.type !== 'comment') continue;
    const afterStart = t.line < line || (t.line === line && col > t.col);
    const beforeEnd = t.endLine > line || (t.endLine === line && (col < t.endCol || t.open));
    if (afterStart && beforeEnd) return none();
  }

  // tokens before the cursor
  const toks: SToken[] = [];
  let prefix = '';
  let range = empty;
  for (const t of all) {
    if (t.line > line || (t.line === line && t.col >= col)) break;
    const endsBefore = t.endLine < line || (t.endLine === line && t.endCol <= col);
    if (t.type === 'string' && !(endsBefore && !t.open)) {
      return stringContext(st, t, line, col, all);
    }
    if (endsBefore) toks.push(t);
    else if (t.type === 'ident' || t.type === 'keyword' || t.type === 'number') {
      prefix = t.text.slice(0, col - t.col);
      range = loc(line, t.col, line, col);
    } else toks.push(t);
  }
  // a word ending exactly at the cursor is the prefix
  if (!prefix) {
    const last = toks[toks.length - 1];
    if (last && (last.type === 'ident' || last.type === 'keyword') && last.endLine === line && last.endCol === col) {
      toks.pop();
      prefix = last.text;
      range = loc(line, last.col, line, col);
    }
  }

  const startText = st.lines[start - 1] ?? '';
  const lineIndent = start === line && indentOf(startText) === startText.length ? Math.min(col - 1, startText.length) : indentOf(startText);
  const blocks = lineIndent === 0 ? [] : blockChain(st, start, lineIndent);
  return classifyTokens(toks, prefix, range, blocks);
}

function classifyTokens(toks: SToken[], prefix: string, range: Loc, blocks: Block[], inPlaceholder = false): CursorContext {
  const ctx = (kind: ContextKind, extra: Partial<CursorContext> = {}): CursorContext => ({
    kind,
    prefix,
    range,
    blocks,
    tokens: toks,
    inPlaceholder: inPlaceholder || undefined,
    ...extra,
  });
  const inner = blocks[0];
  const last = toks[toks.length - 1];

  if (inPlaceholder) {
    if (last?.text === '.') return ctx('member', { object: objectTokens(toks, toks.length - 1) });
    return ctx('expr');
  }

  if (toks.length === 0) {
    if (!inner) return ctx('top');
    switch (inner.kind) {
      case 'container':
      case 'modify':
        return ctx('attrName');
      case 'config':
      case 'configBlock':
        return ctx('attrName');
      case 'splash':
        return ctx('attrName');
      case 'screens':
        return ctx('newName');
      default:
        return ctx('statement');
    }
  }

  // member access
  if (last.text === '.') {
    if (toks.length >= 2 && toks[toks.length - 2].type === 'number') return ctx('none');
    return ctx('member', { object: objectTokens(toks, toks.length - 1) });
  }
  // colour shade
  if (last.text === '[' && toks.length >= 2) {
    const before = toks[toks.length - 2];
    if (before.type === 'ident' && COLOR_NAMES.includes(before.text) && before.endCol === last.col) return ctx('shade', { colour: before.text });
  }

  const t0 = toks[0];
  if (t0.type === 'keyword' && t0.text === 'main') {
    if (toks.length === 1) return ctx('mainName');
    return ctx('none');
  }
  if (t0.type === 'keyword' && t0.text === 'for') {
    if (toks.length === 1) return ctx('newName');
    if (toks.length === 2) return ctx('forIn');
  }
  if (t0.type === 'keyword' && (t0.text === 'from' || t0.text === 'import')) return ctx('none');
  // a definition header being typed: name(params
  if (!inner && isNameTok(t0) && toks[1]?.text === '(' && !toks.some((t) => t.text === ')')) return ctx('newName');
  // bracket analysis
  const stack: number[] = [];
  for (let i = 0; i < toks.length; i++) {
    const tx = toks[i].text;
    if (toks[i].type !== 'op') continue;
    if (tx === '(' || tx === '[' || tx === '{') stack.push(i);
    else if (tx === ')' || tx === ']' || tx === '}') stack.pop();
  }
  const innermost = stack.length ? stack[stack.length - 1] : -1;
  const inCall = innermost >= 0 && toks[innermost].text === '(' && innermost > 0 && (toks[innermost - 1].type === 'ident' || toks[innermost - 1].type === 'keyword');

  // `name: …` attribute-style line
  const isAttrLine = isNameTok(t0) && toks[1]?.text === ':' && toks[1].depth === 0;
  if (isAttrLine) {
    const attr = t0.text;
    const attrIn: CursorContext['attrIn'] = !inner
      ? 'container'
      : inner.kind === 'config' || inner.kind === 'configBlock' || inner.kind === 'screens'
        ? 'config'
        : inner.kind === 'splash'
          ? 'splash'
          : inner.kind === 'modify'
            ? 'modify'
            : inner.kind === 'container'
              ? 'container'
              : 'function';
    const valueTokens = toks.slice(2);
    if (!inner) {
      // top-level `name:` with something after it isn't valid; treat as expression
      return ctx('expr');
    }
    if (innermost >= 2) {
      const open = toks[innermost];
      const sinceOpen = toks.slice(innermost + 1);
      const atElementStart = sinceOpen.length === 0 || sinceOpen[sinceOpen.length - 1].text === ',';
      if (stack.length === 1 && open.text === '[' && innermost === 2) {
        if (attr === 'children') {
          if (atElementStart) return ctx('value', { attr, attrIn, valueTokens });
        }
        if (attr === 'event_listeners') {
          if (atElementStart) return ctx('eventKey', { attr, attrIn });
          const kv = elementKv(sinceOpen);
          if (kv) return ctx('value', { attr: kv, attrIn: 'event_listeners', valueTokens: kv ? sinceOpen.slice(sinceOpen.findIndex((x) => x.text === ':') + 1) : [] });
        }
        if (attr === 'text_content_style') {
          if (atElementStart) return ctx('styleKey', { attr, attrIn });
          const kv = elementKv(sinceOpen);
          if (kv) return ctx('value', { attr: kv, attrIn: 'style', valueTokens: [] });
        }
      }
      return ctx('expr', { attr, attrIn, inCall: inCall || undefined });
    }
    const prev = valueTokens[valueTokens.length - 1];
    if (prev && (VALUE_END.has(prev.type) || prev.text === ')' || prev.text === ']' || (prev.type === 'keyword' && (prev.text === 'true' || prev.text === 'false')))) {
      return ctx('operator', { attr, attrIn });
    }
    return ctx('value', { attr, attrIn, valueTokens });
  }

  if (innermost >= 0) return ctx('expr', { inCall: inCall || undefined });

  if (last && (VALUE_END.has(last.type) || last.text === ')' || last.text === ']' || last.text === '}' || (last.type === 'keyword' && (last.text === 'true' || last.text === 'false')))) {
    // `x = a |` → operators / ternary keywords; a statement line `foo |` too
    if (toks.length === 1 && last.type === 'ident' && !prefix) return ctx('none');
    return ctx('operator');
  }
  return ctx('expr');
}

/** `on_click:` → 'on_click' for the element being typed in a kvpair list. */
function elementKv(sinceOpen: SToken[]): string | null {
  let i = sinceOpen.length - 1;
  // last element start
  let depth = 0;
  for (; i >= 0; i--) {
    const tx = sinceOpen[i].text;
    if (tx === ')' || tx === ']' || tx === '}') depth++;
    else if (tx === '(' || tx === '[' || tx === '{') depth--;
    else if (tx === ',' && depth === 0) break;
  }
  const el = sinceOpen.slice(i + 1);
  if (isNameTok(el[0]) && el[1]?.text === ':') return el[0].text;
  return null;
}

/** Tokens of the object expression ending just before `end` (a dotted path, maybe with calls/indexes). */
export function objectTokens(toks: SToken[], end: number): SToken[] {
  let i = end - 1;
  while (i >= 0) {
    const t = toks[i];
    if (t.text === ')' || t.text === ']') {
      // skip the bracket group
      const close = t.text;
      const open = close === ')' ? '(' : '[';
      let depth = 0;
      for (; i >= 0; i--) {
        if (toks[i].text === close) depth++;
        else if (toks[i].text === open && --depth === 0) break;
      }
      i--;
      continue;
    }
    if (t.type === 'ident' || t.type === 'keyword' || t.type === 'string' || t.type === 'number') {
      if (i > 0 && toks[i - 1].text === '.') {
        i -= 2;
        continue;
      }
      return toks.slice(i, end);
    }
    return toks.slice(i + 1, end);
  }
  return toks.slice(0, end);
}

function stringContext(st: DocState, t: SToken, line: number, col: number, all: SToken[]): CursorContext {
  const empty = loc(line, col, line, col);
  // character index of the cursor inside the string's raw text
  let idx: number;
  if (t.line === line) idx = col - t.col - 1;
  else {
    const parts = t.text.split('\n');
    idx = 0;
    for (let l = t.line; l < line && l - t.line < parts.length; l++) idx += parts[l - t.line].length + 1;
    idx += col - 1;
  }
  idx = Math.max(0, Math.min(idx, t.text.length));
  const startLine = st.scan.info[line]?.logicalStart ?? line;
  const lineText = st.lines[startLine - 1] ?? '';
  const ind = indentOf(lineText);
  const blocks = ind === 0 ? [] : blockChain(st, startLine, ind);
  const open = openPlaceholder(t.text, idx);
  if (open >= 0 && !t.text.slice(open, idx).includes('\n')) {
    const inner = t.text.slice(open + 1, idx);
    // re-scan the placeholder text with columns mapped back to the source
    const baseCol = col - inner.length;
    const sub = scan(inner).tokens.filter((x) => x.type !== 'comment');
    const shifted = sub.map((x) => ({ ...x, line, endLine: line, col: x.col + baseCol - 1, endCol: x.endCol + baseCol - 1 }));
    let prefix = '';
    let range = empty;
    const lastTok = shifted[shifted.length - 1];
    if (lastTok && (lastTok.type === 'ident' || lastTok.type === 'keyword') && lastTok.endCol === col) {
      shifted.pop();
      prefix = lastTok.text;
      range = loc(line, lastTok.col, line, col);
    }
    return classifyTokens(shifted, prefix, range, blocks, true);
  }
  // plain string: only the icon value cares
  const before = all.filter((x) => x.line < t.line || (x.line === t.line && x.col < t.col));
  if (isNameTok(before[0]) && before[1]?.text === ':') {
    const word = /[A-Za-z0-9_]*$/.exec(t.text.slice(0, idx))?.[0] ?? '';
    return {
      kind: 'value',
      attr: before[0].text,
      attrIn: 'container',
      prefix: word,
      range: loc(line, col - word.length, line, col),
      blocks,
      tokens: before,
      inString: true,
      valueTokens: before.slice(2),
    };
  }
  return { kind: 'none', prefix: '', range: empty, blocks, tokens: [], inString: true };
}
