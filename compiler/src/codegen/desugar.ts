/**
 * `repeat:` is rewritten into the internal form the code generator works on:
 *
 *   repeat: task in tasks   → repeat_by: tasks.count  +  task: tasks[repeat_by.index]
 *   repeat: 3, 3            → repeat_by: 3, 3
 *   index / x / y           → repeat_by.index / .x / .y   (in a repeated container)
 *
 * Internal names written by hand (`repeat_by:`, `on_collide:`, `on_swipe_left:`) are renamed so
 * they count as unknown attributes. The parsed program is never changed: rewritten attributes are copies.
 */
import type { Attribute, Expr, Loc } from '../ast';
import { INTERNAL_ATTRS } from './names';

const REPEAT_WORDS = new Set(['index', 'x', 'y']);

/** Does this container repeat? */
export function repeats(attrs: Attribute[]): boolean {
  return attrs.some((a) => a.name === 'repeat');
}

/** An internal name the user wrote: keep what they wrote, under a name nothing reads. */
const handWritten = (a: Attribute): boolean => INTERNAL_ATTRS.has(a.name) && a.written === undefined;

/**
 * Rewrite a container's attributes. `taken` says whether a name already means something
 * else here (a state variable or a parameter), in which case `x` stays that.
 */
export function desugarAttributes(attrs: Attribute[], taken: (name: string) => boolean): Attribute[] {
  if (attrs.some(handWritten)) attrs = attrs.map((a) => (handWritten(a) ? { ...a, name: `%${a.name}`, written: a.name } : a));
  const rep = attrs.find((a) => a.name === 'repeat');
  if (!rep) return attrs;
  const out: Attribute[] = [];
  const bound = new Set<string>();
  if (rep) {
    const v = rep.value;
    if (v.kind === 'binary' && v.op === 'in' && v.left.kind === 'var') {
      const item = v.left.name;
      bound.add(item);
      const loc = rep.loc;
      const count: Expr = { kind: 'member', object: v.right, field: 'count', loc };
      out.push({ name: 'repeat_by', value: count, loc, nameLoc: rep.nameLoc, written: rep.name });
      const at: Expr = { kind: 'member', object: { kind: 'var', name: 'repeat_by', loc }, field: 'index', loc };
      out.push({ name: item, value: { kind: 'index', object: v.right, index: at, loc: v.loc }, loc, nameLoc: v.left.loc, binding: true });
    } else {
      out.push({ ...rep, name: 'repeat_by', written: rep.written ?? rep.name });
    }
  }
  const rewrite = (e: Expr): Expr => mapVars(e, (name, loc) =>
    REPEAT_WORDS.has(name) && !bound.has(name) && !taken(name)
      ? { kind: 'member', object: { kind: 'var', name: 'repeat_by', loc }, field: name, loc }
      : null);
  for (const a of attrs) {
    if (a === rep) continue;
    out.push({ ...a, value: rewrite(a.value) });
  }
  return out;
}

/**
 * A copy of `e` with some variables replaced (`fn` returns the replacement, or null to keep it).
 * Does not enter inline container definitions (their names belong to them).
 */
export function mapVars(e: Expr, fn: (name: string, loc: Loc) => Expr | null): Expr {
  const walk = (node: unknown): unknown => {
    if (Array.isArray(node)) return node.map(walk);
    if (!node || typeof node !== 'object') return node;
    const o = node as Record<string, unknown>;
    if (o.kind === 'inline_container') return node;
    if (o.kind === 'var' && typeof o.name === 'string') return fn(o.name, o.loc as Loc) ?? node;
    if (o.kind === 'function_def') return node;
    if (o.kind === 'call') {
      const args = (o.args as unknown[]).map(walk);
      return args.some((x, i) => x !== (o.args as unknown[])[i]) ? { ...o, args } : node;
    }
    let changed = false;
    const copy: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(o)) {
      const w = k === 'loc' || k === 'nameLoc' ? v : walk(v);
      if (w !== v) changed = true;
      copy[k] = w;
    }
    return changed ? copy : node;
  };
  return walk(e) as Expr;
}
