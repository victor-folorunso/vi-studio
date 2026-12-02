/** Attribute lists → object entries (`width: 30`, `on_click: () => f()`), with checks. */
import type { Attribute, Expr } from '../ast';
import { report, type ExprCtx, type Gen } from './context';
import { expr, gen, genHandler, P, quotedPath, wrap } from './expressions';
import { EVENTS, KEYWORD_ATTRS, PATH_ATTRS, KNOWN_ATTRS, UNSUPPORTED_ATTRS, jsString, objKey } from './names';

export interface AttrOptions {
  /** Where the attributes are, for messages ("container 'x'", "this modify block"). */
  where: string;
  /** Unknown attribute names used as container-local bindings (not passed as attrs). */
  bindings?: ReadonlySet<string>;
  /** In a modify block `children` cannot be changed. */
  inModify?: boolean;
  /** Earlier same-name attributes the parser already dropped (ContainerDef.duplicates). */
  duplicates?: Attribute[];
}

function warnDuplicate(g: Gen, dup: Attribute, winner: Attribute | undefined): void {
  const where = winner ? `is set again on line ${winner.loc.line}` : 'is set again later';
  report(g, 'warning', 'codegen/duplicate-attribute', `'${dup.name}' ${where}; this value is ignored`, dup.nameLoc);
}

/** The attributes that count: for a duplicated name only the last one, with a warning. */
export function effectiveAttrs(g: Gen, attrs: Attribute[], duplicates: Attribute[] = []): Attribute[] {
  const lastIndex = new Map<string, number>();
  attrs.forEach((a, i) => lastIndex.set(a.name, i));
  const out: Attribute[] = [];
  attrs.forEach((a, i) => {
    const last = lastIndex.get(a.name)!;
    if (last === i) out.push(a);
    else warnDuplicate(g, a, attrs[last]);
  });
  for (const d of duplicates) warnDuplicate(g, d, out.find((a) => a.name === d.name));
  return out;
}

function warnUnsupported(g: Gen, a: Attribute): void {
  const v = a.value;
  if (a.name === 'shape' && v.kind === 'var' && v.name === 'cube') {
    report(g, 'warning', 'codegen/unsupported', "'shape: cube' (3D) is not supported yet; drawn as a square", v.loc);
  }
  if ((a.name === 'position' || a.name === 'repeat_by') && v.kind === 'array' && v.elements.length === 3) {
    report(g, 'warning', 'codegen/unsupported', `3D '${a.name}' is not supported yet; Z is ignored`, v.loc);
  }
}

/** Object entries for a container's (or modify block's) attributes, in source order. */
export function attrEntries(g: Gen, attrs: Attribute[], c: ExprCtx, opts: AttrOptions): string[] {
  const out: string[] = [];
  for (const a of effectiveAttrs(g, attrs, opts.duplicates)) {
    const name = a.name;
    if (opts.bindings?.has(name)) continue;
    if (name === 'children') {
      if (opts.inModify) {
        report(g, 'warning', 'codegen/unsupported', "Changing 'children' at run time is not supported yet", a.nameLoc);
      }
      continue;
    }
    if (name === 'event_listeners') {
      out.push(...eventListeners(g, a, c));
      continue;
    }
    if (name.startsWith('on_')) {
      const h = handlerEntry(g, name, a, c);
      if (h) out.push(h);
      continue;
    }
    if (!KNOWN_ATTRS.has(name)) {
      report(g, 'warning', 'codegen/unknown-attribute', `Unknown attribute '${name}'`, a.nameLoc);
    }
    if (UNSUPPORTED_ATTRS.has(name)) {
      report(g, 'warning', 'codegen/unsupported', `'${name}' is not supported yet`, a.nameLoc);
    }
    warnUnsupported(g, a);
    if (name === 'id' && a.value.kind === 'var' && !c.scope?.lookup(a.value.name)) {
      out.push(`id: ${jsString(a.value.name)}`);
      continue;
    }
    const asset = PATH_ATTRS.has(name) ? quotedPath(g, a.value) : null;
    if (asset) {
      out.push(`${objKey(name)}: ${asset}`);
      continue;
    }
    const ctx = KEYWORD_ATTRS.has(name) ? { ...c, keywords: true } : c;
    out.push(valueEntry(g, objKey(name), a.value, ctx));
  }
  return out;
}

/** Long top-level ternaries are broken over three lines. */
const LONG_ENTRY = 80;
export function valueEntry(g: Gen, key: string, value: Expr, c: ExprCtx): string {
  const one = `${key}: ${expr(g, value, c)}`;
  if (one.length <= LONG_ENTRY || value.kind !== 'ternary') return one;
  const part = (e: Expr) => wrap(gen(g, e, c), P.OR);
  return `${key}: ${part(value.condition)}\n  ? ${part(value.thenExpr)}\n  : ${part(value.elseExpr)}`;
}

function handlerEntry(g: Gen, name: string, a: { value: Attribute['value']; nameLoc: Attribute['loc'] }, c: ExprCtx): string | null {
  if (name === 'on_collide') return collideEntry(g, a.value, c);
  if (UNSUPPORTED_ATTRS.has(name)) {
    report(g, 'warning', 'codegen/unsupported', `'${name}' is not supported yet`, a.nameLoc);
    return null;
  }
  if (!EVENTS.has(name)) report(g, 'warning', 'codegen/unknown-attribute', `Unknown event '${name}'`, a.nameLoc);
  return `${objKey(name)}: ${genHandler(g, a.value, c)}`;
}

/** One side of a collision pair: a container name ('comet'), a dotted path, or a Ref (x.id(…), self). */
function collideSide(g: Gen, e: Expr, c: ExprCtx): string {
  if (e.kind === 'var' && !c.scope?.lookup(e.name)) {
    if (!g.a.globals.has(e.name) && !g.a.nestedByName.has(e.name)) {
      report(g, 'warning', 'codegen/unknown-container', `on_collide: no container named '${e.name}'`, e.loc);
    }
    return jsString(e.name);
  }
  if (e.kind === 'member') {
    // field.gate_top → 'field.gate_top' (a path, matched like a Ref path)
    const parts: string[] = [];
    let x: Expr = e;
    while (x.kind === 'member') {
      parts.unshift(x.field);
      x = x.object;
    }
    if (x.kind === 'var' && !c.scope?.lookup(x.name)) return jsString([x.name, ...parts].join('.'));
  }
  return expr(g, e, c);
}

/**
 * `on_collide: [[a, b]: action, …]` → `on_collide: [{ a: 'a', b: 'b', run: () => … }, …]`.
 * The runtime runs the action when a container named a starts to overlap one named b.
 */
function collideEntry(g: Gen, value: Expr, c: ExprCtx): string | null {
  const items = value.kind === 'array' && !value.elements.every((el) => el.kind !== 'kvpair') ? value.elements : [value];
  const rules: string[] = [];
  for (const el of items) {
    const pair = el.kind === 'kvpair' && typeof el.key !== 'string' && el.key.kind === 'array' ? el.key.elements : null;
    if (el.kind !== 'kvpair' || !pair || pair.length !== 2) {
      report(g, 'warning', 'codegen/bad-collide', "Expected '[a, b]: action' in on_collide, e.g. on_collide: [[ball, wall]: bounce()]", el.loc);
      continue;
    }
    rules.push(`{ a: ${collideSide(g, pair[0], c)}, b: ${collideSide(g, pair[1], c)}, run: ${genHandler(g, el.value, c)} }`);
  }
  return rules.length ? `on_collide: [${rules.join(', ')}]` : null;
}

/** `event_listeners: [on_click: f(), …]` is flattened into individual `on_*` entries. */
function eventListeners(g: Gen, a: Attribute, c: ExprCtx): string[] {
  const v = a.value;
  const items = v.kind === 'array' ? v.elements : [v];
  const out: string[] = [];
  for (const el of items) {
    if (el.kind !== 'kvpair' || typeof el.key !== 'string') {
      report(g, 'warning', 'codegen/bad-event-listener', "Expected 'on_event: action' in event_listeners", el.loc);
      continue;
    }
    const h = handlerEntry(g, el.key, { value: el.value, nameLoc: el.loc }, c);
    if (h) out.push(h);
  }
  return out;
}
