// Container instances, overrides (vi.modify) and Ref handles.
//
// Every rendered Box registers its full path, e.g.
//   'main_screen.game_container.game_board.grid/X1Y0'
// (parent path + '.' + name; repeat instances get '/X{x}Y{y}').
// A Ref path such as 'grid', 'grid/X1Y0' or 'parent.child' matches every
// registered path that equals it or ends with '.' + it.

import { commit } from './store';
import type { Attrs, Ref } from './types';

export interface Entry {
  attrs: Attrs;          // last computed attrs (overrides included)
  base: string;          // path without the '/X..Y..' instance suffix
  parent: string | null; // full path of the parent Box
  x: number; y: number; z: number;
  repeated: boolean;
}

const registry = new Map<string, Entry>();
const overrides = new Map<string, Attrs>();

const INSTANCE = /^X\d+Y\d+(Z\d+)?$/;

// ── paths ───────────────────────────────────────────────
export const joinPath = (parent: string | null, name: string): string => (parent ? `${parent}.${name}` : name);

export const instanceName = (x: number, y: number, z = 0): string => `X${x}Y${y}${z ? `Z${z}` : ''}`;

/** True when `full` is `key` or ends with '.' + key. */
export function matches(full: string, key: string): boolean {
  return full === key || full.endsWith(`.${key}`);
}

// ── registry ────────────────────────────────────────────
export function register(full: string, entry: Entry): void {
  registry.set(full, entry);
}

/** Forget an instance (only if `entry` is still the registered one, so a remount is not lost). */
export function unregister(full: string, entry?: Entry): void {
  if (!entry || registry.get(full) === entry) registry.delete(full);
}

/** Overrides that apply to this instance: group ones first, then the instance's own. */
export function overridesFor(full: string, base: string = full): Attrs {
  const ranked: Array<[number, Attrs]> = [];
  for (const [key, attrs] of overrides) {
    if (key === full) ranked.push([3, attrs]);
    else if (full !== base && matches(full, key)) ranked.push([2, attrs]);
    else if (key === base) ranked.push([1, attrs]);
    else if (matches(base, key)) ranked.push([0, attrs]);
  }
  ranked.sort((a, b) => a[0] - b[0]);
  return Object.assign({}, ...ranked.map((r) => r[1]));
}

function instancesOf(key: string): string[] {
  const out: string[] = [];
  for (const full of registry.keys()) if (matches(full, key)) out.push(full);
  return out;
}

function groupOf(key: string): Array<[string, Entry]> {
  const out: Array<[string, Entry]> = [];
  for (const [full, e] of registry) if (e.repeated && matches(e.base, key)) out.push([full, e]);
  return out.sort(([, a], [, b]) => a.z - b.z || a.y - b.y || a.x - b.x);
}

// ── modify / get ────────────────────────────────────────
function mergeInto(key: string, attrs: Attrs): void {
  overrides.set(key, { ...overrides.get(key), ...attrs });
}

/** Drop `attrs` keys from instance overrides under `base`, so a later group modify wins. */
function clearInstances(base: string, attrs: Attrs): void {
  for (const [key, o] of overrides) {
    if (!key.startsWith(`${base}/`)) continue;
    const rest = { ...o };
    for (const k of Object.keys(attrs)) delete rest[k];
    overrides.set(key, rest);
  }
}

export function modify(target: Ref | string, attrs: Attrs): void {
  const key = typeof target === 'string' ? target : target?.path;
  if (!key || !attrs || typeof attrs !== 'object') return;
  const own = instancesOf(key);
  if (own.length) {
    for (const full of own) mergeInto(full, attrs);
  } else {
    const bases = [...new Set(groupOf(key).map(([, e]) => e.base))];
    for (const base of bases.length ? bases : [key]) {
      mergeInto(base, attrs);
      clearInstances(base, attrs);
    }
  }
  commit();
}

export function getAttr(key: string, attr: string): unknown {
  const full = instancesOf(key)[0];
  if (full !== undefined) {
    const e = registry.get(full)!;
    const o = overridesFor(full, e.base);
    const v = attr in o ? o[attr] : e.attrs[attr];
    // a text field nobody has typed in yet holds empty text, not nothing
    if (v === undefined && attr === 'text' && (e.attrs.type === 'input' || e.attrs.type === 'search_bar')) return '';
    return v;
  }
  const group = groupOf(key);
  if (group.length) {
    const o = overrides.get(group[0][1].base);
    if (o && attr in o) return o[attr];
    return getAttr(group[0][0], attr);
  }
  return overrides.get(key)?.[attr];
}

function childrenOf(key: string): Ref[] {
  const group = groupOf(key);
  if (group.length) return group.map(([full]) => ref(full));
  const parents = instancesOf(key);
  const out: Ref[] = [];
  for (const [full, e] of registry) {
    if (e.parent !== null && parents.includes(e.parent)) {
      const p = e.repeated ? e.base : full; // a repeated child is listed once, as its group
      if (!out.some((r) => r.path === p)) out.push(ref(p));
    }
  }
  return out;
}

// ── Ref ─────────────────────────────────────────────────
class RefImpl implements Ref {
  constructor(private readonly resolve: () => string) {}
  get path(): string { return this.resolve(); }
  child(name: string): Ref {
    const p = this.path;
    return ref(INSTANCE.test(name) ? `${p}/${name}` : `${p}.${name}`);
  }
  get children(): Ref[] { return childrenOf(this.path); }
  get(attr: string): unknown { return getAttr(this.path, attr); }
  set(attrs: Attrs): void { modify(this.path, attrs); }
  at(x: number, y?: number): Ref {
    if (y !== undefined) return this.child(instanceName(Math.floor(Number(x)), Math.floor(Number(y))));
    const p = this.path;
    return new RefImpl(() => {
      const group = groupOf(p);
      const hit = group[Math.floor(Number(x))];
      return hit ? hit[0] : `${p}/#${x}`;
    });
  }
  toString(): string { return `Ref(${this.path})`; }
}

export function ref(path: string): Ref {
  const p = String(path);
  return new RefImpl(() => p);
}

export const isRef = (v: unknown): v is Ref => v instanceof RefImpl;

/** Test helper: forget all instances and overrides. */
export function resetRefs(): void {
  registry.clear();
  overrides.clear();
}
