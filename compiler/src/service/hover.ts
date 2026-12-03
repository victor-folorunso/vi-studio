/** Hover: markdown for the word under the cursor. */
import type { Loc } from '../ast';
import {
  ARRAY_METHODS,
  BUILTINS,
  COLOR_ALIASES,
  COLOR_NAMES,
  ARRANGE_WORDS,
  DIRECTIONS,
  FONTS,
  ICONS,
  isIconName,
  KEYWORDS,
  SHAPES,
  SPECIAL_VALUES,
  colorHex,
} from '../vocab';
import type { Hover, Position, ViDocument } from './index';
import { stateOf, symbolsOf, type DocState } from './document';
import { ATTR_BY_NAME, attrMarkdown, CONFIG_BY_NAME, containerSummary, fnSignature, kindLabel, short, SPLASH_BY_NAME, textOf } from './info';
import { tokenAt } from './scan';
import { describeType, inferSym, occAt, type Occ, type Sym, type SymbolTable } from './symbols';
import { attrLesson, BUILTIN_LESSON, KEYWORD_LESSON, learn, loc } from './util';

const code = (s: string): string => '```vi\n' + s + '\n```';

export function symbolMarkdown(st: DocState, t: SymbolTable, s: Sym): string {
  const parts: string[] = [];
  switch (s.kind) {
    case 'container':
    case 'parameterised_container':
      parts.push(containerSummary(st, s));
      parts.push(`_${kindLabel(s)}_`);
      break;
    case 'function':
      parts.push(code(fnSignature(s)));
      parts.push(`_${kindLabel(s)}_`);
      break;
    case 'variable':
      if (s.wordOf) {
        const how = { theme: 'use_theme', language: 'use_language', product: 'buy' }[s.wordOf];
        parts.push(code(s.name));
        parts.push(`_${s.wordOf}${s.file ? ` · from ${s.file}` : ''}_ · \`${how}(${s.name})\``);
        break;
      }
      if (s.isThemeColour) {
        parts.push(code(s.name));
        parts.push(`_theme colour${s.file ? ` · from ${s.file}` : ''}_`);
        break;
      }
      parts.push(code(`${s.name} = ${s.value ? short(textOf(st, s.value.loc), 80) : '…'}`));
      parts.push(`_state variable_ · \`${describeType(inferSym(t, s))}\``);
      break;
    case 'screen':
      parts.push(code(`${s.name}: ${s.value ? short(textOf(st, s.value.loc), 40) : ''}`));
      parts.push('_screen size_: true when the screen width is in this range.');
      break;
    case 'config':
      parts.push(code('config'));
      parts.push('_config block_: app-wide settings, read with `config.key`.' + learn('config'));
      break;
    default: {
      const ty = inferSym(t, s);
      parts.push(code(`${s.name}${ty ? `: ${describeType(ty)}` : ''}`));
      let line = `_${kindLabel(s)}_`;
      if (s.value && !s.isForVar) line += ` · first set to \`${short(textOf(st, s.value.loc), 50)}\``;
      if (s.isForVar && s.iterable) line += ` · each item of \`${short(textOf(st, s.iterable.loc), 40)}\``;
      parts.push(line);
    }
  }
  if (s.doc) parts.push(s.doc);
  return parts.join('\n\n');
}

function wordDoc(name: string): string | null {
  if (COLOR_NAMES.includes(name)) {
    const hex = colorHex(name);
    const alias = COLOR_ALIASES[name];
    return `**${name}** _(colour)_ ${hex}${alias ? ` (same as ${alias})` : ''}` + learn('colour-shape-images');
  }
  for (const [list, what] of [
    [SPECIAL_VALUES, 'value'],
    [SHAPES, 'shape'],
    [FONTS, 'font'],
    [DIRECTIONS, 'direction'],
    [ARRANGE_WORDS, 'arrange'],
  ] as const) {
    const e = list.find((x) => x.name === name);
    if (e) return `**${name}** _(${what})_\n\n${e.doc}`;
  }
  if (isIconName(name)) return `**${name}** _(${name.endsWith('_filled') ? 'solid icon' : 'icon; add `_filled` for the solid one'})_` + learn('kinds');
  return null;
}

function occMarkdown(st: DocState, t: SymbolTable, o: Occ): string | null {
  switch (o.role) {
    case 'symbol':
      return o.sym ? symbolMarkdown(st, t, o.sym) : null;
    case 'attribute': {
      const a = ATTR_BY_NAME.get(o.name);
      const on = o.owner ? `\n\nOn \`${o.owner.name}\`.` : '';
      if (!a) return `**${o.name}** _(unknown attribute)_${on}`;
      return attrMarkdown(a) + on + learn(attrLesson(a.name));
    }
    case 'configKey': {
      const a = CONFIG_BY_NAME.get(o.name);
      return a ? attrMarkdown(a, 'config') + learn('config') : `**${o.name}** _(config)_`;
    }
    case 'splashKey': {
      const a = SPLASH_BY_NAME.get(o.name);
      return a ? attrMarkdown(a, 'splash') + learn('config') : `**${o.name}** _(splash)_`;
    }
    case 'value': {
      if (o.shade !== undefined && COLOR_NAMES.includes(o.name)) {
        const hex = colorHex(o.name, o.shade);
        return `**${o.name}[${o.shade}]** _(colour)_ ${hex ?? '(no such shade)'}` + learn('colour-shape-images');
      }
      return wordDoc(o.name) ?? `**${o.name}** _(value)_`;
    }
    case 'builtin': {
      const b = BUILTINS.find((x) => x.name === o.name);
      return b ? code(b.signature) + `\n\n_built-in function_\n\n${b.doc}` + learn(BUILTIN_LESSON[b.name]) : null;
    }
    case 'method': {
      if (o.name === 'at') return code('container.at(x, y)') + '\n\nOne copy of a repeated container: `cell.at(1, 1)` (column, row, from 0) or `row.at(4)`.' + learn('repeat');
      const m = ARRAY_METHODS.find((x) => x.name === o.name);
      return m ? code(m.signature) + `\n\n_array method_\n\n${m.doc}` + learn('data') : `**${o.name}** _(method)_`;
    }
    case 'children':
      return `**children** _(of ${o.owner?.name ?? 'container'})_\n\nIts child containers, or its repeated copies.` + learn('reaching-containers');
    case 'repeat':
      return `**${o.name}** _(number)_\n\n${o.name === 'index' ? 'Which copy this is, from 0 (row by row in a grid).' : o.name === 'x' ? 'The column of this copy in a `repeat: columns, rows` grid, from 0.' : 'The row of this copy in a `repeat: columns, rows` grid, from 0.'}` + learn('repeat');
    case 'property':
      return `**${o.name}** _(property)_`;
    case 'unknown':
      if (o.call) return `**${o.name}** _(unknown function)_`;
      return wordDoc(o.name);
  }
}

export function hover(doc: ViDocument, pos: Position): Hover | null {
  const st = stateOf(doc);
  const t = symbolsOf(doc);
  const o = occAt(t, pos.line, pos.col);
  if (o) {
    const md = occMarkdown(st, t, o);
    if (md) return { contents: md, range: o.loc };
  }
  // fall back to the raw token (broken lines, keywords)
  const k = tokenAt(st.scan, pos.line, pos.col);
  if (k < 0) return null;
  const tok = st.scan.tokens[k];
  const range: Loc = loc(tok.line, tok.col, tok.endLine, tok.endCol);
  if (tok.type === 'keyword') {
    const e = KEYWORDS.find((x) => x.name === tok.text);
    if (e) return { contents: `**${e.name}** _(keyword)_\n\n${e.doc}` + learn(KEYWORD_LESSON[e.name]), range };
    return null;
  }
  if (tok.type !== 'ident') return null;
  const next = st.scan.tokens[k + 1];
  const prev = st.scan.tokens[k - 1];
  if (next && next.text === ':' && next.line === tok.line) {
    const a = ATTR_BY_NAME.get(tok.text);
    if (a) return { contents: attrMarkdown(a) + learn(attrLesson(a.name)), range };
  }
  if (next && next.text === '(') {
    const b = BUILTINS.find((x) => x.name === tok.text);
    if (b) return { contents: code(b.signature) + `\n\n_built-in function_\n\n${b.doc}` + learn(BUILTIN_LESSON[b.name]), range };
  }
  if (!(prev && prev.text === '.')) {
    const s = t.vars.get(tok.text) ?? t.functions.get(tok.text) ?? t.containers.get(tok.text);
    if (s) return { contents: symbolMarkdown(st, t, s), range };
  }
  const w = wordDoc(tok.text);
  return w ? { contents: w, range } : null;
}
