/** Semantic tokens: what each name means (from the symbol table; token heuristics on broken lines). */
import { ATTRIBUTE_NAMES, BUILTINS, COLOR_NAMES } from '../vocab';
import type { SemanticToken, ViDocument } from './index';
import { stateOf, symbolsOf } from './document';
import { lineTokens } from './scan';
import type { Occ, Sym } from './symbols';
import { loc } from './util';

/** What a container can be read for besides its attributes: `tabs.page`, `map.tapped`, `map.center`. */
const READ_ONLY: ReadonlySet<string> = new Set(['page', 'tapped', 'center', 'count']);

type T = SemanticToken['type'];
type M = NonNullable<SemanticToken['modifiers']>;

function symType(s: Sym): { type: T; mods: M } {
  switch (s.kind) {
    case 'container':
    case 'parameterised_container':
      return { type: 'container', mods: [] };
    case 'function':
      return { type: 'function', mods: [] };
    case 'variable':
      return { type: 'variable', mods: [] };
    case 'parameter':
      return { type: 'parameter', mods: [] };
    case 'local':
      return { type: 'variable', mods: ['local'] };
    case 'config':
    case 'screen':
      return { type: 'variable', mods: ['readonly'] };
  }
}

function occToken(o: Occ): SemanticToken | null {
  let type: T;
  let mods: M = [];
  switch (o.role) {
    case 'symbol': {
      if (!o.sym) return null;
      const r = symType(o.sym);
      type = r.type;
      mods = [...r.mods];
      if (o.decl) mods.push('declaration');
      break;
    }
    case 'attribute':
      type = o.name.startsWith('on_') ? 'event' : 'attribute';
      if (!ATTRIBUTE_NAMES.has(o.name) && !READ_ONLY.has(o.name) && !o.name.startsWith('on_')) mods.push('unknown');
      break;
    case 'configKey':
    case 'splashKey':
    case 'children':
      type = 'attribute';
      break;
    case 'value':
      type = 'value';
      break;
    case 'builtin':
    case 'method':
    case 'repeat':
      type = 'builtin';
      break;
    case 'unknown':
      type = o.call ? 'function' : 'variable';
      mods = ['unknown'];
      break;
    default:
      return null;
  }
  const t: SemanticToken = { range: o.loc, type };
  if (mods.length) t.modifiers = mods;
  return t;
}

const BUILTIN_SET = new Set(BUILTINS.map((b) => b.name));

export function semanticTokens(doc: ViDocument): SemanticToken[] {
  const st = stateOf(doc);
  const t = symbolsOf(doc);
  const out: SemanticToken[] = [];
  for (const o of t.occs) {
    const tok = occToken(o);
    if (tok) out.push(tok);
  }
  // lines blanked during recovery: classify tokens by shape
  if (st.blanked.size > 0) {
    for (const l of [...st.blanked].sort((a, b) => a - b)) {
      const toks = lineTokens(st.scan, l);
      toks.forEach((tk, i) => {
        if (tk.type !== 'ident') return;
        const prev = toks[i - 1]?.text;
        const next = toks[i + 1]?.text;
        const range = loc(tk.line, tk.col, tk.endLine, tk.endCol);
        if (prev === '.') return;
        if (i === 0 && next === ':' && ATTRIBUTE_NAMES.has(tk.text)) out.push({ range, type: tk.text.startsWith('on_') ? 'event' : 'attribute' });
        else if (next === '(' && BUILTIN_SET.has(tk.text)) out.push({ range, type: 'builtin' });
        else if (t.functions.get(tk.text)?.kind === 'function') out.push({ range, type: 'function' });
        else if (t.containers.has(tk.text)) out.push({ range, type: 'container' });
        else if (t.vars.has(tk.text)) out.push({ range, type: 'variable' });
        else if (COLOR_NAMES.includes(tk.text)) out.push({ range, type: 'value' });
      });
    }
    out.sort((a, b) => a.range.line - b.range.line || a.range.col - b.range.col);
  }
  return out;
}
