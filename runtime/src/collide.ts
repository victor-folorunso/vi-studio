// on_collide: [[a, b]: action, …]
//
// Every rendered container is a "body" with its on-screen rectangle. While some container has an
// on_collide rule, a checker runs about 30 times a second: for each rule it looks at every pair of
// bodies whose names match `a` and `b`, and runs the action the moment a pair starts to overlap
// (once per touch: the pair must separate before it can fire again).
//
// `a` / `b` are container names ('comet', 'gate_top'), dotted paths ('field.gate_top'), or Refs
// (x.id(…), self). Every copy of a container counts: three gate_top pillars are three bodies.

import { matches } from './refs';

export interface Rect { x: number; y: number; w: number; h: number }

interface Body {
  id: number;
  full: string;
  base: string;
  node: unknown;
  rect: Rect | null;
}

interface Rule { a: unknown; b: unknown; run: unknown }

type Runner = (fn: unknown, what: string) => void;

const bodies = new Set<Body>();
const rules = new Map<object, Rule[]>();
let runner: Runner = () => {};
let timer: ReturnType<typeof setInterval> | null = null;
let nextId = 1;
/** Pairs touching on the last check: `${ruleIndex}:${owner}:${idA}:${idB}`. */
let touching = new Set<string>();

const TICK_MS = 30;

// ── bodies ──────────────────────────────────────────────
export function newBody(full: string, base: string): Body {
  return { id: nextId++, full, base, node: null, rect: null };
}

/** Called with the container's native view (or null when it unmounts or hides). */
export function setBodyNode(b: Body, node: unknown): void {
  b.node = node;
  b.rect = null;
  if (node) bodies.add(b);
  else bodies.delete(b);
}

// ── rules ───────────────────────────────────────────────
function keyOf(v: unknown): string | null {
  if (typeof v === 'string') return v;
  if (v && typeof v === 'object' && 'path' in v) return String((v as { path: unknown }).path);
  return null;
}

function parseRules(v: unknown): Rule[] {
  const list = Array.isArray(v) ? v : v ? [v] : [];
  return list.filter((r): r is Rule => !!r && typeof r === 'object' && 'a' in r && 'b' in r);
}

/** A container's current on_collide rules (owner = that container instance). */
export function setRules(owner: object, value: unknown, run: Runner): void {
  runner = run;
  const list = parseRules(value);
  if (list.length) rules.set(owner, list);
  else rules.delete(owner);
  schedule();
}

export function clearRules(owner: object): void {
  rules.delete(owner);
  schedule();
}

function schedule(): void {
  if (rules.size && !timer) timer = setInterval(check, TICK_MS);
  else if (!rules.size && timer) {
    clearInterval(timer);
    timer = null;
    touching = new Set();
  }
}

// ── geometry ────────────────────────────────────────────
type Measurable = { measureInWindow?: (cb: (x: number, y: number, w: number, h: number) => void) => void };
type DomLike = { getBoundingClientRect?: () => { left: number; top: number; width: number; height: number } };

/** Web reads the rectangle now; native measures asynchronously and uses it on the next check. */
function measure(b: Body): void {
  const n = b.node as DomLike & Measurable;
  if (typeof n?.getBoundingClientRect === 'function') {
    const r = n.getBoundingClientRect();
    b.rect = { x: r.left, y: r.top, w: r.width, h: r.height };
  } else if (typeof n?.measureInWindow === 'function') {
    n.measureInWindow((x, y, w, h) => {
      if (b.node === n) b.rect = { x, y, w, h };
    });
  }
}

/** True when two rectangles overlap by more than a hair (touching edges don't count). */
export function overlaps(p: Rect, q: Rect): boolean {
  const E = 0.5;
  return p.w > 0 && p.h > 0 && q.w > 0 && q.h > 0 &&
    p.x + E < q.x + q.w && q.x + E < p.x + p.w && p.y + E < q.y + q.h && q.y + E < p.y + p.h;
}

const named = (b: Body, key: string) => matches(b.full, key) || matches(b.base, key);

// ── the check ───────────────────────────────────────────
const ownerIds = new WeakMap<object, number>();
let nextOwner = 1;
const ownerId = (o: object) => {
  let id = ownerIds.get(o);
  if (id === undefined) ownerIds.set(o, (id = nextOwner++));
  return id;
};

export function check(): void {
  const measured = new Set<Body>();
  const now = new Set<string>();
  const fire: Array<[unknown]> = [];
  for (const [owner, list] of rules) {
    const oid = ownerId(owner);
    list.forEach((rule, i) => {
      const ka = keyOf(rule.a), kb = keyOf(rule.b);
      if (!ka || !kb) return;
      const as: Body[] = [], bs: Body[] = [];
      for (const b of bodies) {
        const inA = named(b, ka), inB = named(b, kb);
        if (!inA && !inB) continue;
        if (!measured.has(b)) {
          measure(b);
          measured.add(b);
        }
        if (inA) as.push(b);
        if (inB) bs.push(b);
      }
      // Only the outermost match counts: a container's own children are part of it.
      const outer = (xs: Body[]) => xs.filter((x) => !xs.some((y) => y !== x && x.full.startsWith(`${y.full}.`)));
      for (const p of outer(as)) {
        for (const q of outer(bs)) {
          if (p === q || !p.rect || !q.rect) continue;
          if (p.full.startsWith(`${q.full}.`) || q.full.startsWith(`${p.full}.`)) continue;
          if (!overlaps(p.rect, q.rect)) continue;
          const key = `${i}:${oid}:${Math.min(p.id, q.id)}:${Math.max(p.id, q.id)}`;
          now.add(key);
          if (!touching.has(key)) fire.push([rule.run]);
        }
      }
    });
  }
  touching = now;
  for (const [fn] of fire) runner(fn, 'on_collide');
}

/** Test helper. */
export function resetCollide(): void {
  bodies.clear();
  rules.clear();
  touching = new Set();
  if (timer) clearInterval(timer);
  timer = null;
}
