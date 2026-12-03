/** Context-aware completions (docs/ARCHITECTURE.md §5). */
import { KEYWORD_ATTRS } from '../codegen/names';
import {
  ARRAY_METHODS,
  ATTRIBUTES,
  BUILTINS,
  COLOR_PALETTE,
  COLOR_ALIASES,
  COLOR_NAMES,
  COLOR_SHADES,
  CONFIG_KEYS,
  DIRECTIONS,
  EVENT_NAMES,
  FONTS,
  ICONS,
  KEYWORDS,
  SHAPES,
  SPECIAL_VALUES,
  SPLASH_KEYS,
  colorHex,
  type AttributeEntry,
  type ValueKind,
  type VocabEntry,
  ARRANGE_WORDS,
} from '../vocab';
import type { CompletionItem, Position, SymbolKind } from './index';
import { getContext, type Block, type CursorContext } from './context';
import { stateOf, symbolsOf, type DocState } from './document';
import {
  ancestorsOf,
  ATTR_BY_NAME,
  attrMarkdown,
  CONFIG_BY_NAME,
  containerAt,
  fnSignature,
  repeatDims,
  kindLabel,
  scopeAt,
  scopeNames,
  SPLASH_BY_NAME,
  symDetail,
  visibleContainers,
} from './info';
import type { ViDocument } from './index';
import { lineTokens, rangeTokens, logicalEnd } from './scan';
import { inferExpr, inferSym, resolveIn, type Sym, type SymbolTable, type VType, type WCtx } from './symbols';
import { attrLesson, BUILTIN_LESSON, KEYWORD_LESSON, learn, rank } from './util';
import { loc } from './util';

// Rank bands (lower first)
const R = {
  top: 0,
  primary: 5,
  local: 10,
  variable: 20,
  fn: 30,
  container: 40,
  builtin: 50,
  keyword: 60,
  value: 70,
  snippet: 80,
  low: 90,
};

class Items {
  readonly list: CompletionItem[] = [];
  private readonly seen = new Set<string>();
  constructor(private readonly ctx: CursorContext) {}
  add(item: CompletionItem, r: number): void {
    const key = item.label + '|' + item.kind;
    if (this.seen.has(key)) return;
    this.seen.add(key);
    item.sortText = rank(r, item.label);
    if (!item.range) item.range = this.ctx.range;
    this.list.push(item);
  }
}

function vocabDoc(e: VocabEntry, lesson?: string): string {
  return e.doc + learn(lesson);
}

function symKind(s: Sym): SymbolKind {
  switch (s.kind) {
    case 'screen':
      return 'variable';
    default:
      return s.kind;
  }
}

function symDoc(st: DocState, s: Sym): string {
  let md = `_${kindLabel(s)}_`;
  if (s.doc) md += `\n\n${s.doc}`;
  void st;
  return md;
}

function callSnippet(name: string, params: string[]): string {
  return `${name}(${params.map((p, i) => `\${${i + 1}:${p}}`).join(', ')})`;
}

// ── Building blocks ──────────────────────────────────────

function addAttributes(items: Items, st: DocState, t: SymbolTable, ctx: CursorContext, block: Block | undefined, rankBase = 0): void {
  const existing = blockAttributes(st, block, ctx.range.line);
  const inModify = block?.kind === 'modify';
  for (const a of ATTRIBUTES) {
    if (inModify && a.name === 'children') continue;
    let r = R.primary + rankBase;
    if (a.forType) r = existing.has(a.forType) || (a.forType === 'input' && existing.has('search')) ? R.top + rankBase : R.value + rankBase;
    if (a.unsupported) r = R.low;
    if (existing.has(a.name)) r = R.low + 5;
    items.add(
      {
        label: a.name,
        kind: a.value === 'event' ? 'event' : 'attribute',
        insertText: `${a.name}: `,
        detail: a.detail,
        documentation: attrMarkdown(a) + learn(attrLesson(a.name)),
        retrigger: true,
      },
      r,
    );
  }
  void t;
  if (block?.kind === 'container') {
    items.add(
      {
        label: 'child container',
        kind: 'snippet',
        insertText: '${1:child}:\n  size: ${2:max}, ${3:auto}\n  $0',
        isSnippet: true,
        detail: 'nested (local) container',
        documentation: 'A container defined inside this one: only visible here, reachable from outside as `parent.child`.' + learn('reaching-containers'),
      },
      R.snippet,
    );
  }
}

/** Attribute names already set in the block (with the first word of each value), from the source lines. */
function blockAttributes(st: DocState, block: Block | undefined, skipLine: number): Map<string, string> {
  const out = new Map<string, string>();
  if (!block) return out;
  const s = st.scan;
  let bodyIndent = -1;
  for (let l = block.line + 1; l < s.info.length; l++) {
    const inf = s.info[l];
    if (!inf || inf.blank || inf.logicalStart !== l) continue;
    if (inf.indent <= block.indent) break;
    if (bodyIndent < 0) bodyIndent = inf.indent;
    if (inf.indent !== bodyIndent || l === skipLine) continue;
    const toks = lineTokens(s, l);
    if (toks.length >= 2 && toks[1].text === ':' && (toks[0].type === 'ident' || toks[0].type === 'keyword')) {
      out.set(toks[0].text, toks[2]?.text ?? '');
    }
  }
  return out;
}

function addExpressions(items: Items, st: DocState, t: SymbolTable, c: WCtx, ctx: CursorContext, opts: { bump?: number; calls?: boolean; colours?: boolean } = {}): void {
  const bump = opts.bump ?? 0;
  // scope: locals, params, bindings, loop variables
  for (const s of scopeNames(c.scope)) {
    items.add({ label: s.name, kind: symKind(s), insertText: s.name, detail: symDetail(st, s), documentation: symDoc(st, s) }, R.local + bump);
  }
  // loop variables of headers that didn't make it into the symbol table
  for (const b of ctx.blocks) {
    if (b.forVar) items.add({ label: b.forVar, kind: 'local', insertText: b.forVar, detail: 'loop variable' }, R.local + bump);
  }
  for (const s of t.vars.values()) {
    items.add({ label: s.name, kind: 'variable', insertText: s.name, detail: symDetail(st, s), documentation: symDoc(st, s) + learn('data') }, R.variable + bump);
  }
  // functions (nested first)
  const fns: Sym[] = [];
  for (let f = c.fn; f; f = f.parent ?? null) for (const n of f.nested?.values() ?? []) fns.push(n);
  for (const f of t.functions.values()) if (f.kind === 'function') fns.push(f);
  for (const f of fns) {
    const params = f.params?.map((p) => p.name) ?? f.fnDef?.params ?? [];
    items.add(
      {
        label: f.name,
        kind: 'function',
        insertText: opts.calls === false ? f.name : callSnippet(f.name, params),
        isSnippet: opts.calls !== false,
        detail: fnSignature(f),
        documentation: symDoc(st, f) + learn('functions'),
      },
      R.fn + bump,
    );
  }
  for (const s of visibleContainers(t, c.container)) {
    items.add({ label: s.name, kind: symKind(s), insertText: s.name, detail: symDetail(st, s), documentation: symDoc(st, s) }, R.container + bump);
  }
  for (const s of t.screens.values()) {
    items.add({ label: s.name, kind: 'variable', insertText: s.name, detail: 'screen size (true/false)', documentation: 'True when the screen width is in this range (from `config.screens`).' + learn('config') }, R.variable + bump);
  }
  items.add({ label: 'config', kind: 'config', insertText: 'config', detail: 'app configuration', documentation: 'Values from the `config:` block, e.g. `config.name`.' + learn('config') }, R.container + 5 + bump);
  for (const b of BUILTINS) {
    items.add({ label: b.name, kind: 'builtin', insertText: b.snippet, isSnippet: true, detail: b.signature, documentation: vocabDoc(b, BUILTIN_LESSON[b.name]) }, R.builtin + bump);
  }
  for (const k of ['true', 'false', 'not']) {
    const e = KEYWORDS.find((x) => x.name === k)!;
    items.add({ label: k, kind: 'keyword', insertText: k, documentation: vocabDoc(e, KEYWORD_LESSON[k]) }, R.keyword + bump);
  }
  if (opts.colours !== false) addColours(items, R.value + 5 + bump, false);
}

function addColours(items: Items, r: number, withRgb: boolean): void {
  for (const name of COLOR_NAMES) {
    const hex = colorHex(name) ?? '';
    const alias = COLOR_ALIASES[name];
    items.add(
      {
        label: name,
        kind: 'value',
        insertText: name,
        detail: hex,
        documentation: `Colour **${name}** ${hex}${alias ? ` (same as ${alias})` : ''}.\n\nShades: \`${name}[50]\` … \`${name}[900]\`.` + learn('colour-shape-images'),
      },
      r,
    );
  }
  if (withRgb) {
    items.add(
      {
        label: 'rgb',
        kind: 'builtin',
        insertText: 'rgb(${1:r}, ${2:g}, ${3:b})',
        isSnippet: true,
        detail: 'rgb(red, green, blue)',
        documentation: 'A colour from red, green and blue values (0–255).' + learn('colour-shape-images'),
      },
      r + 1,
    );
  }
}

function addWords(items: Items, words: VocabEntry[], r: number, kind: SymbolKind = 'value', lesson?: string): void {
  for (const w of words) items.add({ label: w.name, kind, insertText: w.name, documentation: vocabDoc(w, lesson) }, r);
}

function numberHint(items: Items, detail: string, sample = '50'): void {
  items.add({ label: 'number', kind: 'snippet', insertText: '${1:' + sample + '}', isSnippet: true, detail }, R.snippet);
}

// ── Values ───────────────────────────────────────────────

function valueKindFor(ctx: CursorContext): { kind: ValueKind; entry?: AttributeEntry } {
  const attr = ctx.attr ?? '';
  if (ctx.attrIn === 'config') {
    const e = CONFIG_BY_NAME.get(attr);
    return { kind: e?.value ?? 'any', entry: e };
  }
  if (ctx.attrIn === 'splash') {
    const e = SPLASH_BY_NAME.get(attr);
    return { kind: e?.value ?? 'any', entry: e };
  }
  const e = ATTR_BY_NAME.get(attr);
  if (e) return { kind: e.value, entry: e };
  if (attr.startsWith('on_')) return { kind: 'event' };
  return { kind: 'any' };
}

function addValues(items: Items, st: DocState, t: SymbolTable, ctx: CursorContext, c: WCtx): void {
  const { kind } = valueKindFor(ctx);
  const attr = ctx.attr ?? '';
  const keywordAttr = KEYWORD_ATTRS.has(attr);
  const lesson = attrLesson(attr);
  switch (kind) {
    case 'boolean':
      for (const k of ['true', 'false']) items.add({ label: k, kind: 'value', insertText: k, documentation: KEYWORDS.find((x) => x.name === k)!.doc }, R.top);
      break;
    case 'size':
      addWords(items, SPECIAL_VALUES.filter((v) => v.name === 'max' || v.name === 'auto'), R.top, 'value', lesson);
      numberHint(items, '% of the parent');
      break;
    case 'color':
      addColours(items, R.top, true);
      break;
    case 'shape':
      addWords(items, SHAPES, R.top, 'value', lesson);
      break;
    case 'font':
      addWords(items, FONTS, R.top, 'value', lesson);
      break;
    case 'align':
      addWords(items, [...DIRECTIONS, ...SPECIAL_VALUES.filter((v) => ['center', 'left', 'right', 'top', 'bottom'].includes(v.name)), ...ARRANGE_WORDS], R.top, 'value', lesson);
      break;
    case 'position':
      addWords(items, SPECIAL_VALUES.filter((v) => ['center', 'left', 'right', 'top', 'bottom'].includes(v.name)), R.top, 'value', lesson);
      items.add({ label: 'x, y', kind: 'snippet', insertText: '${1:50}, ${2:50}', isSnippet: true, detail: 'a point out of 100 of the parent' }, R.primary);
      break;
    case 'icon':
      for (const icon of ICONS) {
        items.add({ label: icon, kind: 'icon', insertText: icon, documentation: `Icon \`${icon}\`; \`${icon}_filled\` is the solid one` + learn('kinds') }, R.top);
      }
      break;
    case 'children':
      addChildren(items, st, t, ctx);
      return;
    case 'event':
      addHandlers(items, st, t, c);
      return;
    case 'grid':
      items.add({ label: 'columns, rows', kind: 'snippet', insertText: '${1:3}, ${2:3}', isSnippet: true, detail: 'grid size' }, R.top);
      items.add({ label: 'item in list', kind: 'snippet', insertText: '${1:item} in ${2:items}', isSnippet: true, detail: 'one per item' }, R.top);
      break;
    case 'path':
      items.add({ label: '@', kind: 'snippet', insertText: '@', detail: 'a file in assets/', retrigger: true }, R.top);
      break;
    case 'string':
      if (!ctx.inString) items.add({ label: '""', kind: 'snippet', insertText: '"$1"', isSnippet: true, detail: 'text', documentation: 'Text. Use `{name}` to insert values.' + learn('text') }, R.top);
      break;
    case 'number':
    case 'spacing':
      numberHint(items, kind === 'spacing' ? 'dp' : 'number', kind === 'spacing' ? '8' : '16');
      break;
    default:
      break;
  }
  if (ctx.inString) return;
  if (ctx.attrIn === 'config' || ctx.attrIn === 'splash') return;
  // values may also be expressions (variables, functions, …), ranked after the attribute's own values
  addExpressions(items, st, t, c, ctx, { bump: keywordAttr ? 40 : 2, colours: kind !== 'color' && kind === 'any' });
}

function addChildren(items: Items, st: DocState, t: SymbolTable, ctx: CursorContext): void {
  const here = containerAt(t, ctx.blocks);
  const listed = new Set<string>();
  for (const tok of ctx.valueTokens ?? []) if (tok.type === 'ident' && tok.depth <= 1) listed.add(tok.text);
  // the other lines of the `children:` block
  const kids = here?.def?.attributes.find((a) => a.name === 'children')?.value;
  for (const e of kids?.kind === 'array' ? kids.elements : kids ? [kids] : []) {
    if (e.loc.line === ctx.range.line) continue;
    if (e.kind === 'var') listed.add(e.name);
    else if (e.kind === 'call' && e.callee.kind === 'var') listed.add(e.callee.name);
  }
  const exclude = here ? ancestorsOf(t, here) : new Set<Sym>();
  const ownName = ctx.blocks.find((b) => b.kind === 'container')?.name;
  // innermost container block chain names are ancestors too (even when not in the symbol table)
  const blockNames = new Set(ctx.blocks.filter((b) => b.kind === 'container').map((b) => b.name));
  for (const s of visibleContainers(t, here)) {
    if (exclude.has(s) || listed.has(s.name) || s.name === ownName || blockNames.has(s.name)) continue;
    const local = here && s.parent && s.parent === here;
    const params = s.kind === 'parameterised_container' ? (s.params?.map((p) => p.name) ?? s.fnDef?.params ?? []) : null;
    items.add(
      {
        label: s.name,
        kind: symKind(s),
        insertText: params ? callSnippet(s.name, params) : s.name,
        isSnippet: !!params,
        detail: symDetail(st, s),
        documentation: symDoc(st, s) + learn('containers'),
      },
      local ? R.top : s.isMain ? R.low : R.primary,
    );
  }
}

function addHandlers(items: Items, st: DocState, t: SymbolTable, c: WCtx): void {
  for (const f of t.functions.values()) {
    if (f.kind !== 'function') continue;
    const params = f.params?.map((p) => p.name) ?? f.fnDef?.params ?? [];
    items.add(
      {
        label: `${f.name}()`,
        kind: 'function',
        insertText: callSnippet(f.name, params),
        isSnippet: true,
        detail: fnSignature(f),
        documentation: symDoc(st, f) + learn('events'),
      },
      R.top,
    );
  }
  for (const b of BUILTINS) {
    if (!['go_to', 'go_back', 'visit', 'play', 'wait_sec'].includes(b.name)) continue;
    items.add({ label: `${b.name}()`, kind: 'builtin', insertText: b.snippet, isSnippet: true, detail: b.signature, documentation: vocabDoc(b, BUILTIN_LESSON[b.name]) }, R.builtin);
  }
  items.add({ label: '[f(), g()]', kind: 'snippet', insertText: '[${1:first}(), ${2:second}()]', isSnippet: true, detail: 'run several actions' }, R.snippet);
  void c;
}

// ── Member access ────────────────────────────────────────

/** Evaluate the object tokens before a `.` to a type. */
function objectType(t: SymbolTable, c: WCtx, toks: CursorContext['object']): VType | null | 'config' {
  if (!toks || toks.length === 0) return null;
  const first = toks[0];
  if (toks.length === 1 && first.text === 'config' && !t.vars.has('config')) return 'config';
  if (first.type !== 'ident' && first.type !== 'keyword') return null;
  const s = resolveIn(t, first.text, c);
  let ty: VType | null = s ? inferSym(t, s) : null;
  let i = 1;
  while (i < toks.length && ty) {
    const tk = toks[i];
    if (tk.text === '.' && toks[i + 1]) {
      const field = toks[i + 1].text;
      if (ty.k === 'object') ty = ty.keys.get(field) ?? null;
      else if (ty.k === 'container') {
        if (field === 'children') ty = ty;
        else if (field === 'at' && toks[i + 2]?.text === '(') ty = ty; // one copy: the same container
        else {
          const local = ty.sym.locals?.get(field);
          ty = local ? { k: 'container', sym: local } : null;
        }
      } else ty = null;
      i += 2;
      continue;
    }
    if (tk.text === '(' || tk.text === '[') {
      // skip the group
      const open = tk.text;
      const close = open === '(' ? ')' : ']';
      let depth = 0;
      let j = i;
      for (; j < toks.length; j++) {
        if (toks[j].text === open) depth++;
        else if (toks[j].text === close && --depth === 0) break;
      }
      if (open === '[' && ty.k === 'array') ty = ty.elem;
      else if (open === '(' && ty.k !== 'container') ty = null;
      i = j + 1;
      continue;
    }
    i++;
  }
  void inferExpr;
  return ty;
}

function addMembers(items: Items, st: DocState, t: SymbolTable, ctx: CursorContext, c: WCtx): void {
  const ty = objectType(t, c, ctx.object);
  const last = ctx.object?.[ctx.object.length - 1]?.text;
  if (ty === 'config') {
    for (const k of CONFIG_KEYS) items.add({ label: k.name, kind: 'config', insertText: k.name, detail: k.detail, documentation: attrMarkdown(k, 'config') + learn('config') }, R.top);
    return;
  }
  if (!ty) return;
  if (ty.k === 'container') {
    const s = ty.sym;
    if (last === 'children') return;
    for (const [name, local] of s.locals ?? []) {
      items.add({ label: name, kind: 'container', insertText: name, detail: symDetail(st, local), documentation: `Local container of \`${s.name}\`.` + learn('reaching-containers') }, R.top);
    }
    items.add({ label: 'children', kind: 'keyword', insertText: 'children', detail: 'its child containers / instances', documentation: 'The rendered children (or repeated instances) of this container.' + learn('reaching-containers') }, R.primary);
    if (repeatDims(s) || (s.attributes ?? []).some((a) => a.name === 'repeat')) {
      items.add({ label: 'at', kind: 'builtin', insertText: 'at(${1:0}, ${2:0})', isSnippet: true, detail: 'at(x, y) → one copy', documentation: 'One copy of a repeated container: `cell.at(1, 1)` (column, row) or `row.at(4)`.' + learn('repeat') }, R.primary);
    }
    const set = new Set((s.attributes ?? []).map((a) => a.name));
    for (const a of ATTRIBUTES) {
      if (a.value === 'event' || a.name === 'children') continue;
      items.add({ label: a.name, kind: 'attribute', insertText: a.name, detail: a.detail, documentation: attrMarkdown(a) + learn(attrLesson(a.name)) }, set.has(a.name) ? R.primary + 1 : R.local);
    }
    return;
  }
  if (ty.k === 'array') {
    for (const m of ARRAY_METHODS) items.add({ label: m.name, kind: 'builtin', insertText: m.snippet, isSnippet: true, detail: m.signature, documentation: m.doc + learn('data') }, R.top);
    return;
  }
  if (ty.k === 'object') {
    for (const [k, v] of ty.keys) items.add({ label: k, kind: 'variable', insertText: k, detail: v ? v.k : 'property' }, R.top);
  }
}

// ── Statements and top level ─────────────────────────────

function addStatements(items: Items, st: DocState, t: SymbolTable, ctx: CursorContext, c: WCtx): void {
  const snip = (label: string, insertText: string, detail: string, doc: string, r = R.keyword): void =>
    items.add({ label, kind: 'snippet', insertText, isSnippet: true, detail, documentation: doc }, r);
  snip('if', 'if ${1:condition}:\n  $0', 'if …:', 'Run code only when a condition is true.' + learn('control-flow'));
  snip('if / else', 'if ${1:condition}:\n  ${2}\nelse:\n  $0', 'if …: else:', 'Two-way choice.' + learn('control-flow'));
  snip('for', 'for ${1:item} in ${2:items}:\n  $0', 'for … in …:', 'Repeat for each item.' + learn('control-flow'));
  snip('while', 'while ${1:condition}:\n  $0', 'while …:', 'Repeat while a condition is true.' + learn('control-flow'));
  snip('return', 'return ${0}', 'return value', 'Send a value back from a function.' + learn('functions'));
  snip('modify container', '${1:container}:\n  ${2:attr}: $0', 'change attributes', 'Change a container\'s attributes at run time.' + learn('changing-the-screen'), R.snippet);
  snip('function', '${1:name}(${2}):\n  $0', 'nested function', 'A function only visible inside this one.' + learn('functions'), R.snippet + 2);
  // `else` right after an if block
  const prev = previousSibling(st, ctx);
  if (prev && prev.type === 'keyword' && (prev.text === 'if' || prev.text === 'else')) {
    snip('else', 'else:\n  $0', 'else:', 'Otherwise.' + learn('control-flow'), R.top);
    snip('else if', 'else if ${1:condition}:\n  $0', 'else if …:', 'Another condition.' + learn('control-flow'), R.top);
  }
  for (const k of ['if', 'for', 'while', 'return', 'else']) {
    const e = KEYWORDS.find((x) => x.name === k)!;
    items.add({ label: k, kind: 'keyword', insertText: k, documentation: vocabDoc(e, KEYWORD_LESSON[k]) }, R.keyword + 1);
  }
  addExpressions(items, st, t, c, ctx, { colours: false });
  // attribute lines make the function a parameterised container
  const fnBlock = ctx.blocks[0];
  if (fnBlock?.kind === 'function' && ctx.blocks.length === 1) {
    const f = t.defByLine.get(fnBlock.line);
    if (f?.kind === 'parameterised_container') addAttributes(items, st, t, ctx, fnBlock, 3);
  }
}

/** First token of the previous statement line at the same indentation. */
function previousSibling(st: DocState, ctx: CursorContext): { type: string; text: string } | null {
  const s = st.scan;
  const line = ctx.range.line;
  const text = st.lines[line - 1] ?? '';
  const ind = text.length - text.trimStart().length;
  for (let l = line - 1; l >= 1; l--) {
    const inf = s.info[l];
    if (!inf || inf.blank || inf.logicalStart !== l) continue;
    if (inf.indent < ind) return null;
    if (inf.indent === ind) {
      const t = rangeTokens(s, l, logicalEnd(s, l))[0];
      return t ? { type: t.type, text: t.text } : null;
    }
  }
  return null;
}

function addTopLevel(items: Items, t: SymbolTable): void {
  const hasMain = t.program.main !== null;
  const snip = (label: string, insertText: string, detail: string, doc: string, r: number): void =>
    items.add({ label, kind: 'snippet', insertText, isSnippet: true, detail, documentation: doc }, r);
  snip('main container', 'main ${1:home}:\n  size: max\n  children:\n    $0', 'main …:', 'The container where the app starts.' + learn('first-app'), hasMain ? R.low : R.top);
  snip('container', '${1:name}:\n  size: ${2:max}, ${3:10}\n  $0', 'name: + attributes', 'A new container.' + learn('containers'), R.primary);
  snip('function', '${1:name}(${2}):\n  $0', 'name(params):', 'A new function.' + learn('functions'), R.primary);
  snip('container with values', '${1:card}(${2:data}):\n  size: max, ${4:10}\n  text: ${3:data}', 'name(value): + attributes', 'A container that takes values: list it under `children:` as `card(x)`.' + learn('containers-with-values'), R.primary + 1);
  snip('variable', '${1:name} = ${0:0}', 'name = value', 'A state variable: changing it redraws the app.' + learn('data'), R.primary);
  if (!t.config) {
    snip(
      'config',
      'config:\n  name: "${1:My App}"\n  version: "${2:1.0.0}"',
      'config:',
      'App-wide settings: name, version, icon, splash screen.' + learn('config'),
      R.snippet,
    );
  }
  for (const k of ['main', 'from', 'import']) {
    const e = KEYWORDS.find((x) => x.name === k)!;
    items.add({ label: k, kind: 'keyword', insertText: k, documentation: vocabDoc(e, KEYWORD_LESSON[k]) }, R.keyword);
  }
  if (!t.config) items.add({ label: 'config', kind: 'keyword', insertText: 'config:\n  ', documentation: KEYWORDS.find((x) => x.name === 'config')!.doc + learn('config') }, R.keyword);
}

// ── Entry ────────────────────────────────────────────────

const IMAGE_EXT = /\.(png|jpe?g|gif|webp|bmp|svg)$/i;
const SOUND_EXT = /\.(mp3|wav|m4a|aac|ogg)$/i;
const VIDEO_EXT = /\.(mp4|mov|m4v|webm)$/i;

/**
 * Asset paths: while typing `@…` (or right after `play(` / a path attribute's colon) → the files in
 * assets/, filtered to what fits there: sounds for play() and audio, videos for video, images
 * everywhere else. Null when the cursor isn't on an asset path.
 */
function assetCompletions(st: DocState, pos: Position): CompletionItem[] | null {
  const list = st.opts?.listAssets;
  if (!list) return null;
  const line = st.lines[pos.line - 1] ?? '';
  const before = line.slice(0, pos.col - 1);
  // a path being typed (`@sp…`), or an empty value where a path goes
  const typed = /(?:^|[\s:(,[])(@[^\s,)\]"']*)$/.exec(before)?.[1]
    ?? (/(?:\b(?:audio|video|image|logo|icon)\s*:\s*|\bplay\(\s*)$/.test(before) ? '' : undefined);
  if (typed === undefined) return null;
  const attr = /^\s*([A-Za-z_]\w*)\s*:/.exec(line)?.[1] ?? '';
  const want = /\bplay\(\s*@?[^\s,)]*$/.test(before) || attr === 'audio' ? SOUND_EXT : attr === 'video' ? VIDEO_EXT : IMAGE_EXT;
  const range = loc(pos.line, pos.col - typed.length, pos.line, pos.col);
  const files = list().filter((f) => /^assets\//i.test(f) && want.test(f)).sort((a, b) => a.localeCompare(b));
  return files.map((f, i) => {
    const text = '@' + f.slice('assets/'.length);
    return {
      label: f.slice('assets/'.length),
      kind: 'file' as const,
      insertText: text,
      filterText: text,
      detail: want === SOUND_EXT ? 'sound' : want === VIDEO_EXT ? 'video' : 'image',
      documentation: `\`${text}\``,
      sortText: String(i).padStart(4, '0'),
      range,
    };
  });
}

export function completions(doc: ViDocument, pos: Position): CompletionItem[] {
  const st = stateOf(doc);
  const assets = assetCompletions(st, pos);
  if (assets && assets.length) return assets;
  const ctx = getContext(st, pos.line, pos.col);
  const items = new Items(ctx);
  if (ctx.kind === 'none' || ctx.kind === 'newName') return [];
  const t = symbolsOf(doc);
  const c = scopeAt(t, ctx.blocks);
  const inner = ctx.blocks[0];

  switch (ctx.kind) {
    case 'top':
      addTopLevel(items, t);
      break;
    case 'attrName':
      if (inner?.kind === 'config') {
        for (const k of CONFIG_KEYS) items.add({ label: k.name, kind: 'config', insertText: `${k.name}: `, detail: k.detail, documentation: attrMarkdown(k, 'config') + learn('config'), retrigger: k.value !== 'any' }, R.primary);
      } else if (inner?.kind === 'splash') {
        for (const k of SPLASH_KEYS) items.add({ label: k.name, kind: 'config', insertText: `${k.name}: `, detail: k.detail, documentation: attrMarkdown(k, 'splash') + learn('config'), retrigger: true }, R.primary);
      } else if (inner?.kind === 'configBlock') {
        // unknown config sub-block: no suggestions
      } else addAttributes(items, st, t, ctx, inner);
      break;
    case 'statement':
      addStatements(items, st, t, ctx, c);
      break;
    case 'value':
      addValues(items, st, t, ctx, c);
      break;
    case 'expr':
      addExpressions(items, st, t, c, ctx);
      if (ctx.attr === 'children') break;
      break;
    case 'member':
      addMembers(items, st, t, ctx, c);
      break;
    case 'shade': {
      const after = (st.lines[pos.line - 1] ?? '')[pos.col - 1];
      const key = COLOR_ALIASES[ctx.colour!] ?? ctx.colour!;
      const shades = COLOR_SHADES.filter((s) => COLOR_PALETTE[key]?.[s]);
      for (const s of shades) {
        items.add(
          { label: String(s), kind: 'value', insertText: after === ']' ? String(s) : `${s}]`, detail: colorHex(ctx.colour!, s) ?? '', documentation: `${ctx.colour}[${s}]` },
          R.top + (s === 500 ? 0 : 1),
        );
      }
      break;
    }
    case 'operator': {
      const hasIf = ctx.tokens.some((x) => x.type === 'keyword' && x.text === 'if');
      const words = hasIf ? ['else', 'and', 'or'] : ['if', 'and', 'or', 'to', 'in', 'else'];
      words.forEach((w, i) => {
        const e = KEYWORDS.find((x) => x.name === w)!;
        items.add({ label: w, kind: 'keyword', insertText: w, documentation: vocabDoc(e, KEYWORD_LESSON[w]) }, R.top + i);
      });
      break;
    }
    case 'mainName':
      for (const s of t.containers.values()) {
        if (s.kind === 'container' && !s.isMain) items.add({ label: s.name, kind: 'container', insertText: s.name, detail: symDetail(st, s) }, R.top);
      }
      break;
    case 'forIn':
      items.add({ label: 'in', kind: 'keyword', insertText: 'in ', retrigger: true, documentation: KEYWORDS.find((x) => x.name === 'in')!.doc }, R.top);
      break;
  }
  return items.list;
}
