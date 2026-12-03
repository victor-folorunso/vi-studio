/**
 * Document symbols (outline). Containers are nested the way the app is drawn:
 * a container's outline children are its local definitions and the global
 * containers it lists in `children` (each container appears once, under the
 * first parent that reaches it; ones nobody lists stay at the top). Functions
 * contain their nested functions; variables and config are listed too.
 */
import type { DocumentSymbol, ViDocument } from './index';
import { stateOf, symbolsOf, type DocState } from './document';
import { childSyms, short, textOf } from './info';
import type { Sym, SymbolTable } from './symbols';
import { cmpPos } from './util';

function containerDetail(st: DocState, s: Sym): string {
  const parts: string[] = [];
  if (s.isMain) parts.push('main');
  if (s.kind === 'parameterised_container') parts.push(`(${(s.fnDef?.params ?? []).join(', ')})`);
  const kind = (s.attributes ?? []).find((a) => ['button', 'input', 'search', 'icon', 'link', 'image', 'audio', 'video'].includes(a.name));
  if (kind) parts.push(kind.name);
  const rep = (s.attributes ?? []).find((a) => a.name === 'repeat');
  if (rep) parts.push(`× ${short(textOf(st, rep.value.loc), 20)}`);
  return parts.join(' ');
}

export function documentSymbols(doc: ViDocument): DocumentSymbol[] {
  const st = stateOf(doc);
  const t = symbolsOf(doc);
  const placed = new Set<Sym>();
  const listedByOther = new Set<Sym>();
  // only this file's own names: ones from other project files carry `file`
  const isContainer = (s: Sym) => !s.file && (s.kind === 'container' || s.kind === 'parameterised_container');
  for (const s of t.syms) {
    if (!isContainer(s)) continue;
    for (const ch of childSyms(t, s)) if (ch !== s && !ch.parent) listedByOther.add(ch);
  }

  const containerNode = (s: Sym): DocumentSymbol => {
    placed.add(s);
    const node: DocumentSymbol = {
      name: s.name,
      kind: s.kind === 'parameterised_container' ? 'parameterised_container' : 'container',
      detail: containerDetail(st, s) || undefined,
      range: s.full,
      selectionRange: s.decl,
      children: [],
    };
    const kids: Sym[] = [];
    for (const l of s.locals?.values() ?? []) kids.push(l);
    for (const ch of childSyms(t, s)) if (!ch.parent && !ch.file && !kids.includes(ch)) kids.push(ch);
    for (const k of kids) {
      if (placed.has(k)) continue;
      node.children.push(containerNode(k));
    }
    if (s.kind === 'parameterised_container') for (const n of s.nested?.values() ?? []) node.children.push(fnNode(n));
    return node;
  };
  const fnNode = (s: Sym): DocumentSymbol => ({
    name: s.name,
    kind: 'function',
    detail: `(${(s.fnDef?.params ?? []).join(', ')})`,
    range: s.full,
    selectionRange: s.decl,
    children: [...(s.nested?.values() ?? [])].map(fnNode),
  });

  const top: DocumentSymbol[] = [];
  const globalsInOrder = topLevel(t);
  // roots first: containers nobody lists (main is always a root)
  for (const s of globalsInOrder) {
    if (!isContainer(s) || placed.has(s)) continue;
    if (listedByOther.has(s) && !s.isMain) continue;
    top.push(containerNode(s));
  }
  // anything left (cycles, or only listed by containers that are themselves unplaced)
  for (const s of globalsInOrder) if (isContainer(s) && !placed.has(s)) top.push(containerNode(s));
  for (const s of t.functions.values()) if (s.kind === 'function' && !s.file) top.push(fnNode(s));
  for (const v of t.vars.values()) {
    if (v.file) continue;
    top.push({
      name: v.name,
      kind: 'variable',
      detail: v.value ? short(textOf(st, v.value.loc), 40) : undefined,
      range: v.full,
      selectionRange: v.decl,
      children: [],
    });
  }
  if (t.config && t.config.def) {
    const def = t.config.def;
    const kids: DocumentSymbol[] = [];
    for (const a of def.attributes) kids.push({ name: a.name, kind: 'config', detail: short(textOf(st, a.value.loc), 40), range: a.loc, selectionRange: a.nameLoc, children: [] });
    for (const c of def.children) {
      kids.push({
        name: c.name,
        kind: 'config',
        range: c.loc,
        selectionRange: c.nameLoc,
        children: c.attributes.map((a) => ({
          name: a.name,
          kind: c.name === 'screens' ? 'variable' : 'config',
          detail: short(textOf(st, a.value.loc), 40),
          range: a.loc,
          selectionRange: a.nameLoc,
          children: [],
        })),
      });
    }
    kids.sort((a, b) => cmpPos(a.range.line, a.range.col, b.range.line, b.range.col));
    top.push({ name: 'config', kind: 'config', range: def.loc, selectionRange: def.nameLoc, children: kids });
  }
  top.sort((a, b) => cmpPos(a.selectionRange.line, a.selectionRange.col, b.selectionRange.line, b.selectionRange.col));
  return top;
}

function topLevel(t: SymbolTable): Sym[] {
  const out = t.syms.filter((s) => !s.parent && !s.file && (s.kind === 'container' || s.kind === 'parameterised_container'));
  out.sort((a, b) => cmpPos(a.decl.line, a.decl.col, b.decl.line, b.decl.col));
  return out;
}
