/** Shared lookups: scope at a cursor, symbol descriptions, attribute/value vocabulary. */
import type { Attribute, Expr, Loc } from '../ast';
import {
  ATTRIBUTES,
  CONFIG_KEYS,
  SPLASH_KEYS,
  STYLE_KEYS,
  type AttributeEntry,
  type ValueKind,
} from '../vocab';
import type { Block } from './context';
import type { DocState } from './document';
import { type Scope, type Sym, type SymbolTable, type WCtx } from './symbols';

export const ATTR_BY_NAME = new Map<string, AttributeEntry>(ATTRIBUTES.map((a) => [a.name, a]));
export const CONFIG_BY_NAME = new Map<string, AttributeEntry>(CONFIG_KEYS.map((a) => [a.name, a]));
export const SPLASH_BY_NAME = new Map<string, AttributeEntry>(SPLASH_KEYS.map((a) => [a.name, a]));
export const STYLE_BY_NAME = new Map(STYLE_KEYS.map((a) => [a.name, a]));

/** Value kind of a style key inside `text_content_style: [ … ]`. */
export function styleKind(key: string): ValueKind {
  if (key === 'font') return 'font';
  if (key === 'color') return 'color';
  return 'number';
}

/** Source text of a range. */
export function textOf(st: DocState, l: Loc): string {
  const lines = l.file ? st.externalLines?.get(l.file) : st.lines;
  if (!lines) return '…';
  if (l.line === l.endLine) return (lines[l.line - 1] ?? '').slice(l.col - 1, l.endCol - 1);
  const parts: string[] = [(lines[l.line - 1] ?? '').slice(l.col - 1)];
  for (let i = l.line + 1; i < l.endLine; i++) parts.push(lines[i - 1] ?? '');
  parts.push((lines[l.endLine - 1] ?? '').slice(0, l.endCol - 1));
  return parts.join('\n');
}

export function short(s: string, max = 60): string {
  const one = s.replace(/\s*\n\s*/g, ' ');
  return one.length > max ? one.slice(0, max - 1) + '…' : one;
}

/** The scope the cursor is in, from its enclosing header blocks. */
export function scopeAt(t: SymbolTable, blocks: Block[]): WCtx {
  for (const b of blocks) {
    const s = t.scopeByLine.get(b.line);
    if (s) return { scope: s, fn: s.fn, container: s.container };
    if (b.kind === 'function') {
      const f = t.functions.get(b.name);
      if (f?.scope) return { scope: f.scope, fn: f, container: f.kind === 'parameterised_container' ? f : null };
    }
    if (b.kind === 'container') {
      const def = t.defByLine.get(b.line) ?? t.containers.get(b.name);
      if (def?.scope) return { scope: def.scope, fn: null, container: def };
    }
  }
  return { scope: null, fn: null, container: null };
}

/** The container the cursor's block belongs to (innermost container block). */
export function containerAt(t: SymbolTable, blocks: Block[]): Sym | null {
  for (const b of blocks) {
    if (b.kind === 'container') return t.defByLine.get(b.line) ?? t.containers.get(b.name) ?? null;
    if (b.kind === 'function') {
      const f = t.defByLine.get(b.line) ?? t.functions.get(b.name);
      return f && f.kind === 'parameterised_container' ? f : null;
    }
  }
  return null;
}

export function fnSignature(s: Sym): string {
  const params = s.params && s.params.length ? s.params.map((p) => p.name) : (s.fnDef?.params ?? []);
  return `${s.name}(${params.join(', ')})`;
}

export function kindLabel(s: Sym): string {
  if (s.file) return `${kindLabelHere({ ...s, file: undefined })} · from ${s.file}`;
  return kindLabelHere(s);
}

function kindLabelHere(s: Sym): string {
  switch (s.kind) {
    case 'container':
      return s.isMain ? 'main container' : s.parent ? `container (inside ${s.parent.name})` : 'container';
    case 'parameterised_container':
      return 'parameterised container';
    case 'function':
      return s.parent ? `function (inside ${s.parent.name})` : 'function';
    case 'variable':
      return 'variable';
    case 'parameter':
      return s.parent ? `parameter of ${s.parent.name}` : 'parameter';
    case 'local':
      return s.isBinding ? 'container binding' : s.isForVar ? 'loop variable' : 'local variable';
    case 'config':
      return 'config block';
    case 'screen':
      return 'screen size (true when the screen matches)';
  }
}

/** One-line detail for completion lists. */
export function symDetail(st: DocState, s: Sym): string {
  switch (s.kind) {
    case 'function':
      return fnSignature(s);
    case 'parameterised_container':
      return `${fnSignature(s)} → container`;
    case 'container':
      return kindLabel(s);
    case 'variable':
    case 'screen':
      return s.value ? `= ${short(textOf(st, s.value.loc), 40)}` : kindLabel(s);
    default:
      return kindLabel(s);
  }
}

const SUMMARY_ATTRS = ['type', 'width', 'height', 'color', 'shape', 'text_content', 'repeat_by', 'children', 'on_click', 'id'];

/** Key attributes of a container, as a code block. */
export function containerSummary(st: DocState, s: Sym): string {
  const attrs: Attribute[] = s.attributes ?? [];
  const lines: string[] = [];
  for (const name of SUMMARY_ATTRS) {
    const a = attrs.find((x) => x.name === name);
    if (a) lines.push(`  ${name}: ${short(textOf(st, a.value.loc), 50)}`);
  }
  const extra = attrs.length - lines.length;
  if (extra > 0) lines.push(`  <# … ${extra} more #>`);
  const head = s.kind === 'parameterised_container' ? `${fnSignature(s)}:` : `${s.isMain ? 'main ' : ''}${s.name}:`;
  return '```vi\n' + [head, ...lines].join('\n') + '\n```';
}

/** Constant `repeat_by: cols, rows` of a container. */
export function repeatDims(s: Sym): number[] | null {
  const a = (s.attributes ?? []).filter((x) => x.name === 'repeat_by').pop();
  if (!a) return null;
  const v: Expr = a.value;
  const els = v.kind === 'array' ? v.elements : [v];
  const out: number[] = [];
  for (const e of els) {
    if (e.kind === 'literal' && typeof e.value === 'number') out.push(Math.max(0, Math.floor(e.value)));
    else return null;
  }
  return out.length >= 2 ? out : null;
}

/** Instance names X{c}Y{r}(Z{z}) of a repeated container (capped). */
export function instanceNames(s: Sym, cap = 200): string[] {
  const d = repeatDims(s);
  if (!d) return [];
  const out: string[] = [];
  const [cols, rows, depth] = d;
  const zs = depth !== undefined ? depth : 1;
  for (let z = 0; z < zs; z++) {
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        out.push(`X${x}Y${y}` + (depth !== undefined ? `Z${z}` : ''));
        if (out.length >= cap) return out;
      }
    }
  }
  return out;
}

/** All names visible from a scope chain (innermost first, shadowed ones dropped). */
export function scopeNames(scope: Scope | null): Sym[] {
  const seen = new Set<string>();
  const out: Sym[] = [];
  for (let s = scope; s; s = s.parent) {
    for (const [n, sym] of s.names) {
      if (seen.has(n)) continue;
      seen.add(n);
      out.push(sym);
    }
  }
  return out;
}

/** Visible containers from a container (locals up the chain, then globals). */
export function visibleContainers(t: SymbolTable, from: Sym | null): Sym[] {
  const seen = new Set<string>();
  const out: Sym[] = [];
  for (let k = from; k; k = k.parent ?? null) {
    for (const [n, s] of k.locals ?? []) {
      if (seen.has(n)) continue;
      seen.add(n);
      out.push(s);
    }
  }
  for (const [n, s] of t.containers) {
    if (seen.has(n)) continue;
    seen.add(n);
    out.push(s);
  }
  return out;
}

/** Containers listed directly in a container's `children`. */
export function childSyms(t: SymbolTable, s: Sym): Sym[] {
  const a = (s.attributes ?? []).filter((x) => x.name === 'children').pop();
  if (!a) return [];
  const out: Sym[] = [];
  const lookup = (name: string): Sym | null => {
    for (let k: Sym | null = s; k; k = k.parent ?? null) {
      const hit = k.locals?.get(name);
      if (hit) return hit;
    }
    return t.containers.get(name) ?? null;
  };
  const one = (e: Expr): void => {
    if (e.kind === 'array') e.elements.forEach(one);
    else if (e.kind === 'var') {
      const c = lookup(e.name);
      if (c) out.push(c);
    } else if (e.kind === 'call' && e.callee.kind === 'var') {
      const c = lookup(e.callee.name);
      if (c) out.push(c);
    } else if (e.kind === 'inline_container') {
      const c = s.locals?.get(e.container.name);
      if (c) out.push(c);
    } else if (e.kind === 'ternary') {
      one(e.thenExpr);
      one(e.elseExpr);
    }
  };
  one(a.value);
  return out;
}

/** The container and every container that (transitively) lists it as a child, or encloses it. */
export function ancestorsOf(t: SymbolTable, s: Sym): Set<Sym> {
  const parents = new Map<Sym, Sym[]>();
  for (const c of t.syms) {
    if (c.kind !== 'container' && c.kind !== 'parameterised_container') continue;
    for (const ch of childSyms(t, c)) {
      const l = parents.get(ch) ?? [];
      l.push(c);
      parents.set(ch, l);
    }
  }
  const out = new Set<Sym>([s]);
  const queue = [s];
  while (queue.length) {
    const x = queue.pop()!;
    const ups = [...(parents.get(x) ?? []), ...(x.parent && (x.kind === 'container') ? [x.parent] : [])];
    for (const p of ups) {
      if (out.has(p)) continue;
      out.add(p);
      queue.push(p);
    }
  }
  return out;
}

/** Markdown for an attribute entry. */
export function attrMarkdown(a: AttributeEntry, heading = 'attribute'): string {
  let md = `**${a.name}** _(${heading})_ \`${a.detail}\`\n\n${a.doc}`;
  if (a.forType) md += `\n\nUsed with \`type: ${a.forType}\`.`;
  if (a.unsupported) md += '\n\n_Not supported in the preview yet._';
  return md;
}
