/** Signature help: user functions, parameterised containers, built-ins and array methods. */
import { ARRAY_METHODS, BUILTINS } from '../vocab';
import type { Position, SignatureHelp, ViDocument } from './index';
import { blockChain } from './context';
import { stateOf, symbolsOf } from './document';
import { scopeAt } from './info';
import { rangeTokens, type SToken } from './scan';
import { resolveIn, type Sym } from './symbols';
import { BUILTIN_LESSON, learn } from './util';

function fromSym(s: Sym): SignatureHelp['signatures'][number] {
  const params = s.params && s.params.length ? s.params.map((p) => p.name) : (s.fnDef?.params ?? []);
  const label = `${s.name}(${params.join(', ')})${s.kind === 'parameterised_container' ? ' → container' : ''}`;
  return { label, documentation: s.doc, parameters: params.map((p) => ({ label: p })) };
}

export function signatureHelp(doc: ViDocument, pos: Position): SignatureHelp | null {
  const st = stateOf(doc);
  const s = st.scan;
  const inf = s.info[pos.line];
  if (!inf) return null;
  const start = inf.logicalStart;
  let toks = rangeTokens(s, start, pos.line).filter((t) => t.line < pos.line || (t.line === pos.line && t.col < pos.col));
  // inside a string: only a `{…}` placeholder counts, otherwise the string is just an argument
  const last = toks[toks.length - 1];
  if (last && last.type === 'string') {
    const inside = last.endLine > pos.line || (last.endLine === pos.line && pos.col < last.endCol) || last.open;
    if (inside) {
      const idx = last.line === pos.line ? pos.col - last.col - 1 : -1;
      const before = idx >= 0 ? last.text.slice(0, idx) : '';
      const open = before.lastIndexOf('{');
      if (open >= 0 && before.indexOf('}', open) < 0) {
        const inner = before.slice(open + 1);
        // tokens of the placeholder text (columns don't matter here)
        toks = tokenizeLoose(inner);
      }
    }
  }
  // find the innermost unclosed '('
  let depth = 0;
  let commas = 0;
  let open = -1;
  for (let i = toks.length - 1; i >= 0; i--) {
    const x = toks[i].text;
    if (toks[i].type !== 'op') continue;
    if (x === ')' || x === ']' || x === '}') depth++;
    else if (x === '(' || x === '[' || x === '{') {
      if (depth === 0) {
        if (x === '(') {
          open = i;
          break;
        }
        commas = 0; // inside a list: commas there don't count
        depth = 0;
        // keep looking outward
        continue;
      }
      depth--;
    } else if (x === ',' && depth === 0) commas++;
  }
  if (open <= 0) return null;
  const callee = toks[open - 1];
  if (callee.type !== 'ident' && callee.type !== 'keyword') return null;
  // `number in range(` and similar: fine. A function header `name(` at the top level is not a call.
  const isMethod = toks[open - 2]?.text === '.';
  if (!isMethod && open === 1 && callee.line === start && toks[0] === callee) {
    const lineText = st.lines[start - 1] ?? '';
    if (/^\S/.test(lineText) && /\)\s*:\s*$/.test(lineText)) return null;
    if (/^\S/.test(lineText) && !lineText.includes(')')) {
      // a header being typed at the top level
      const t = symbolsOf(doc);
      if (!t.functions.has(callee.text) && !BUILTINS.some((b) => b.name === callee.text)) return null;
    }
  }
  const name = callee.text;
  let sig: SignatureHelp['signatures'][number] | null = null;
  if (isMethod) {
    if (name === 'at') sig = { label: 'at(x, y)', documentation: 'One copy of a repeated container: column x and row y, from 0 (or just its number in a list).', parameters: [{ label: 'x' }, { label: 'y' }] };
    else {
      const m = ARRAY_METHODS.find((x) => x.name === name);
      if (m) sig = { label: m.signature, documentation: m.doc, parameters: m.params.map((p) => ({ label: p })) };
    }
  } else {
    const t = symbolsOf(doc);
    const text = st.lines[start - 1] ?? '';
    const ind = text.length - text.trimStart().length;
    const blocks = ind === 0 ? [] : blockChain(st, start, ind);
    const c = scopeAt(t, blocks);
    const sym = resolveIn(t, name, c) ?? t.functions.get(name) ?? t.containers.get(name) ?? null;
    if (sym && (sym.kind === 'function' || sym.kind === 'parameterised_container')) sig = fromSym(sym);
    else {
      const b = BUILTINS.find((x) => x.name === name);
      if (b) {
        sig = { label: b.signature, documentation: b.doc + learn(BUILTIN_LESSON[b.name]), parameters: b.params.map((p) => ({ label: p })) };
      }
    }
  }
  if (!sig) return null;
  const n = sig.parameters.length;
  return { signatures: [sig], activeSignature: 0, activeParameter: n === 0 ? 0 : Math.min(commas, n - 1) };
}

function tokenizeLoose(text: string): SToken[] {
  const out: SToken[] = [];
  const re = /\s*([A-Za-z_][A-Za-z0-9_]*|\d+(?:\.\d+)?|"[^"]*"?|'[^']*'?|>=|<=|==|!=|\S)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    const w = m[1];
    const type: SToken['type'] = /^[A-Za-z_]/.test(w) ? 'ident' : /^\d/.test(w) ? 'number' : /^["']/.test(w) ? 'string' : 'op';
    const col = m.index + m[0].length - w.length + 1;
    out.push({ type, text: w, line: 1, col, endLine: 1, endCol: col + w.length, depth: 0 });
  }
  return out;
}
