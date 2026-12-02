/** Go to definition, references, document highlights and rename. */
import type { Loc } from '../ast';
import { ATTRIBUTE_NAMES } from '../vocab';
import type { Location, Position, TextEdit, ViDocument } from './index';
import { stateOf, symbolsOf } from './document';
import { lineTokens } from './scan';
import { occAt, type Occ, type Sym, type SymbolTable } from './symbols';
import { isIdentifier, isKeyword, loc } from './util';

function symAt(t: SymbolTable, pos: Position): { occ: Occ; sym: Sym } | null {
  const o = occAt(t, pos.line, pos.col);
  if (!o) return null;
  if (o.sym) return { occ: o, sym: o.sym };
  if ((o.role === 'instance' || o.role === 'children') && o.owner) return { occ: o, sym: o.owner };
  return null;
}

export function definition(doc: ViDocument, pos: Position): Location[] {
  const t = symbolsOf(doc);
  const hit = symAt(t, pos);
  if (!hit) return [];
  return [{ range: hit.sym.decl, ...(hit.sym.file ? { file: hit.sym.file } : {}) }];
}

function occurrences(t: SymbolTable, sym: Sym): Occ[] {
  return t.refs.get(sym) ?? [];
}

export function references(doc: ViDocument, pos: Position, includeDeclaration: boolean): Location[] {
  const t = symbolsOf(doc);
  const o = occAt(t, pos.line, pos.col);
  if (!o?.sym) return [];
  return occurrences(t, o.sym)
    .filter((x) => includeDeclaration || !x.decl)
    .map((x) => ({ range: x.loc }));
}

export function highlights(doc: ViDocument, pos: Position): Array<{ range: Loc; kind: 'read' | 'write' }> {
  const t = symbolsOf(doc);
  const o = occAt(t, pos.line, pos.col);
  if (!o) return [];
  if (o.sym) return occurrences(t, o.sym).map((x) => ({ range: x.loc, kind: x.write || x.decl ? 'write' : 'read' }));
  // attributes / values: highlight the same word with the same role on the same owner
  if (o.role === 'attribute' || o.role === 'value' || o.role === 'builtin' || o.role === 'configKey') {
    return t.occs
      .filter((x) => x.role === o.role && x.name === o.name && (o.role !== 'attribute' || x.owner === o.owner))
      .map((x) => ({ range: x.loc, kind: x.write ? 'write' : 'read' }));
  }
  return [];
}

export function prepare(doc: ViDocument, pos: Position): { range: Loc; placeholder: string } | null {
  const t = symbolsOf(doc);
  const o = occAt(t, pos.line, pos.col);
  if (!o?.sym || o.sym.kind === 'config' || o.sym.file) return null;
  return { range: o.loc, placeholder: o.sym.name };
}

function conflict(t: SymbolTable, sym: Sym, name: string): string | null {
  switch (sym.kind) {
    case 'variable':
    case 'function':
    case 'parameterised_container':
    case 'container':
    case 'screen': {
      if (sym.kind === 'container' && sym.parent) {
        const sib = sym.parent.locals?.get(name);
        if (sib && sib !== sym) return `'${sym.parent.name}' already has a local container named '${name}'.`;
        return null;
      }
      if (sym.kind === 'function' && sym.parent) {
        const sib = sym.parent.nested?.get(name);
        if (sib && sib !== sym) return `'${sym.parent.name}' already has a nested function named '${name}'.`;
        return null;
      }
      const other = t.vars.get(name) ?? t.functions.get(name) ?? t.containers.get(name) ?? t.screens.get(name);
      if (other && other !== sym) return `'${name}' is already used by the ${other.kind.replace('_', ' ')} on line ${other.decl.line}.`;
      return null;
    }
    case 'parameter':
    case 'local': {
      const owner = sym.parent;
      const scope = owner?.scope;
      if (scope) {
        for (let s: typeof scope | null = scope; s; s = s.parent) {
          const other = s.names.get(name);
          if (other && other !== sym) return `'${name}' is already defined in this scope (line ${other.decl.line}).`;
        }
      }
      if (t.vars.has(name)) return `'${name}' is a state variable: assigning to it here would change the state variable instead.`;
      return null;
    }
    default:
      return null;
  }
}

export function rename(doc: ViDocument, pos: Position, newName: string): TextEdit[] | { error: string } {
  const st = stateOf(doc);
  const t = symbolsOf(doc);
  const o = occAt(t, pos.line, pos.col);
  if (!o?.sym || o.sym.kind === 'config') return { error: "This can't be renamed." };
  const sym = o.sym;
  const name = newName.trim();
  if (!isIdentifier(name)) return { error: `'${newName}' is not a valid name. Use letters, digits and _, starting with a letter or _.` };
  if (isKeyword(name) || name === 'config') return { error: `'${name}' is a Vi keyword and can't be used as a name.` };
  if ((sym.kind === 'container' || sym.kind === 'parameterised_container') && ATTRIBUTE_NAMES.has(name)) {
    return { error: `'${name}' is an attribute name; a container with that name would be read as an attribute.` };
  }
  if (name === sym.name) return [];
  const c = conflict(t, sym, name);
  if (c) return { error: c };
  const edits: TextEdit[] = occurrences(t, sym).map((x) => ({ range: x.loc, newText: name }));
  // global names on lines that didn't parse (blanked during recovery): rename by token
  const global = !sym.parent && (sym.kind === 'variable' || sym.kind === 'function' || sym.kind === 'container' || sym.kind === 'parameterised_container');
  if (global && st.blanked.size > 0) {
    for (const l of st.blanked) {
      const toks = lineTokens(st.scan, l);
      toks.forEach((tk, i) => {
        if (tk.type === 'ident' && tk.text === sym.name && toks[i - 1]?.text !== '.' && (sym.kind === 'container' || toks[i + 1]?.text !== ':')) {
          edits.push({ range: loc(tk.line, tk.col, tk.endLine, tk.endCol), newText: name });
        }
      });
    }
  }
  return edits;
}
