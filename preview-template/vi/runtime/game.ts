// Game helpers (piece 20): say what should happen, no maths.
//
//   move: arrows | tilt | finger | left | right | up | down | towards x | away from x
//   speed: slow | normal | fast | number        gravity: light | normal | strong
//   solid: true      bounces: true      stay_inside: parent | name      on_leave: …      starts_at: name
//   jump(box), jump(box, high | low), on_key:, pause() / play() with no box, shake(box, t), flash(box, colour)
//
// Every container that moves is a "mover": it keeps an offset from where the layout put it, and one
// loop (about 60 times a second) moves them all. Nothing moves, falls, lands or bounces unless the code
// says so. Rectangles come from the same measuring the on_hit check uses.

import { Animated, Platform } from 'react-native';
import { isPaused, onPause, setPaused } from './builtins';
import { overlaps, type Rect } from './collide';
import { onTilt } from './phone';
import { isRef, matches } from './refs';
import { commit, warnOnce } from './store';
import type { Attrs, Ref } from './types';

type Runner = (fn: unknown, what: string) => void;

export interface Mover {
  full: string;
  base: string;
  parent: string | null;
  attrs: () => Attrs;
  node: unknown;
  offset: Animated.ValueXY;
  x: number;
  y: number;
  vx: number;
  vy: number;
  grounded: boolean;
  /** The rectangle last measured, and the offset it was measured at. */
  rect: Rect | null;
  at: { x: number; y: number };
  /** When it was last measured (ms): layouts move (a page sliding in, a resize), so it is measured again often. */
  measured: number;
  placed: boolean;
  stopped: boolean;
  outside: boolean;
  finger: { x: number; y: number } | null;
  onPlaced?: () => void;
}

/** Every container: its node and name, so movers can find solids, targets and parents. */
interface Thing { full: string; base: string; node: unknown; solid: boolean }

const movers = new Map<string, Mover>();
const things = new Map<string, Thing>();
let runner: Runner = () => {};
export const setGameRunner = (r: Runner): void => { runner = r; };

// ── measuring ───────────────────────────────────────────
type Measurable = { measureInWindow?: (cb: (x: number, y: number, w: number, h: number) => void) => void };
type DomLike = { getBoundingClientRect?: () => { left: number; top: number; width: number; height: number } };
const rects = new Map<unknown, Rect>();

function measureNode(node: unknown, done?: (r: Rect) => void): Rect | null {
  const n = node as DomLike & Measurable;
  if (!n) return null;
  if (typeof n.getBoundingClientRect === 'function') {
    const b = n.getBoundingClientRect();
    const r = { x: b.left, y: b.top, w: b.width, h: b.height };
    rects.set(node, r);
    done?.(r);
    return r;
  }
  if (typeof n.measureInWindow === 'function') {
    n.measureInWindow((x, y, w, h) => {
      const r = { x, y, w, h };
      rects.set(node, r);
      done?.(r);
    });
  }
  return rects.get(node) ?? null;
}

/** A mover's rectangle now: the last measurement moved on by what it moved since. */
function moverRect(m: Mover): Rect | null {
  if (!m.rect) return null;
  return { x: m.rect.x + (m.x - m.at.x), y: m.rect.y + (m.y - m.at.y), w: m.rect.w, h: m.rect.h };
}

function remeasure(m: Mover): void {
  const atX = m.x, atY = m.y;
  m.measured = Date.now();
  measureNode(m.node, (r) => { m.rect = r; m.at = { x: atX, y: atY }; });
}

const named = (full: string, base: string, key: string) => matches(full, key) || matches(base, key) || full.split('.').pop()?.replace(/\/.*$/, '') === key;

function find(key: string): Thing[] {
  return [...things.values()].filter((t) => named(t.full, t.base, key));
}

function rectOf(key: string, self?: Mover): Rect | null {
  const mv = [...movers.values()].find((m) => m !== self && named(m.full, m.base, key));
  if (mv) return moverRect(mv) ?? measureNode(mv.node);
  const t = find(key)[0];
  return t ? measureNode(t.node) : null;
}

// ── registry (Box calls these) ──────────────────────────
export function registerThing(full: string, base: string, node: unknown, solid: boolean): void {
  if (node) things.set(full, { full, base, node, solid });
  else things.delete(full);
}

export function addMover(m: Mover): () => void {
  movers.set(m.full, m);
  schedule();
  return () => {
    if (movers.get(m.full) === m) movers.delete(m.full);
  };
}

export function newMover(full: string, base: string, parent: string | null, attrs: () => Attrs): Mover {
  return {
    full, base, parent, attrs, node: null, offset: new Animated.ValueXY({ x: 0, y: 0 }),
    x: 0, y: 0, vx: 0, vy: 0, grounded: false, rect: null, at: { x: 0, y: 0 }, measured: 0,
    placed: false, stopped: false, outside: false, finger: null,
  };
}

/** Does this container move by itself (and so need a mover)? */
export const isMoving = (a: Attrs): boolean =>
  a.move !== undefined || a.gravity !== undefined || a.starts_at !== undefined;

// ── keys ────────────────────────────────────────────────
const held = new Set<string>();
const keyHandlers = new Set<{ current: Attrs }>();

export function keyName(k: string): string {
  const map: Record<string, string> = { ' ': 'space', ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down', Escape: 'escape', Enter: 'enter', Backspace: 'backspace', Tab: 'tab' };
  return map[k] ?? k.toLowerCase();
}

type Doc = { addEventListener(t: string, f: (e: { key: string; target?: { tagName?: string }; preventDefault(): void }) => void): void };
const doc = (globalThis as { document?: Doc }).document;
if (Platform.OS === 'web' && doc) {
  doc.addEventListener('keydown', (e) => {
    const tag = e.target?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    const k = keyName(e.key);
    const first = !held.has(k);
    held.add(k);
    if (!first) return;
    let used = false;
    for (const h of keyHandlers) {
      const map = h.current.on_key as Record<string, unknown> | undefined;
      if (map && map[k] !== undefined) {
        runner(map[k], `on_key ${k}`);
        used = true;
      }
    }
    if (used || ['space', 'up', 'down', 'left', 'right'].includes(k)) e.preventDefault();
  });
  doc.addEventListener('keyup', (e) => { held.delete(keyName(e.key)); });
}

export function addKeys(latest: { current: Attrs }): () => void {
  keyHandlers.add(latest);
  return () => { keyHandlers.delete(latest); };
}

// ── tilt ────────────────────────────────────────────────
let tilt = { x: 0, y: 0 };
let tiltOff: (() => void) | null = null;
function wantTilt(on: boolean): void {
  if (on && !tiltOff) tiltOff = onTilt((t) => { tilt = Platform.OS === 'android' ? { x: -t.x, y: t.y } : { x: t.x, y: -t.y }; });
  else if (!on && tiltOff) {
    tiltOff();
    tiltOff = null;
  }
}

// ── the loop ────────────────────────────────────────────
const SPEED: Record<string, number> = { slow: 1.5, normal: 3, fast: 6 };
const GRAVITY: Record<string, number> = { light: 0.25, normal: 0.5, strong: 0.9 };
const JUMP: Record<string, number> = { low: 8, normal: 11, high: 15 };
const MAX_FALL = 18;

let raf: number | null = null;
let last = 0;
const frame = (globalThis as { requestAnimationFrame?: (f: (t: number) => void) => number }).requestAnimationFrame
  ?? ((f: (t: number) => void) => setTimeout(() => f(Date.now()), 16) as unknown as number);

function schedule(): void {
  if (raf === null && movers.size) {
    last = 0;
    raf = frame(tick);
  }
}

const words = (v: unknown): string[] => (Array.isArray(v) ? v : v === undefined || v === null ? [] : [v]).map((x) => (isRef(x) ? x.path : String(x)));
const speedOf = (a: Attrs): number => {
  const s = a.speed;
  if (typeof s === 'number') return s;
  return SPEED[String(s ?? 'normal').toLowerCase()] ?? (Number(s) || SPEED.normal!);
};

function tick(t: number): void {
  raf = null;
  if (!movers.size) return;
  const dt = last ? Math.min(3, (t - last) / (1000 / 60)) : 1;
  last = t;
  if (!isPaused()) {
    let anyTilt = false;
    for (const m of movers.values()) {
      if (!m.node) continue;
      const a = m.attrs();
      const mv = words(a.move).map((w) => w.toLowerCase());
      if (mv[0] === 'tilt') anyTilt = true;
      step(m, a, mv, dt);
    }
    wantTilt(anyTilt);
  }
  raf = frame(tick);
}

function step(m: Mover, a: Attrs, mv: string[], dt: number): void {
  if (!m.rect || Date.now() - m.measured > 250) remeasure(m);
  const r0 = moverRect(m);
  // starts_at: a new copy starts where that container is
  if (!m.placed) {
    const at = a.starts_at;
    if (at === undefined) m.placed = true;
    else {
      const target = rectOf(words(at)[0] ?? '', m);
      if (!target || !r0) return;
      m.x += target.x + target.w / 2 - (r0.x + r0.w / 2);
      m.y += target.y + target.h / 2 - (r0.y + r0.h / 2);
      m.offset.setValue({ x: m.x, y: m.y });
      m.placed = true;
      m.onPlaced?.();
      return;
    }
  }
  const speed = speedOf(a) * dt;
  let dx = 0, dy = 0;
  const gravity = a.gravity !== undefined && a.gravity !== false ? (GRAVITY[String(a.gravity).toLowerCase()] ?? GRAVITY.normal!) : 0;
  if (!m.stopped) {
    switch (mv[0]) {
      case 'arrows':
        if (held.has('left')) dx -= speed;
        if (held.has('right')) dx += speed;
        if (!gravity) {
          if (held.has('up')) dy -= speed;
          if (held.has('down')) dy += speed;
        }
        break;
      case 'tilt':
        dx += tilt.x * speed * 3;
        if (!gravity) dy += tilt.y * speed * 3;
        break;
      case 'finger':
        if (m.finger) {
          dx = m.finger.x - m.x;
          dy = gravity ? 0 : m.finger.y - m.y;
        }
        break;
      case 'left': dx -= speed; break;
      case 'right': dx += speed; break;
      case 'up': dy -= speed; break;
      case 'down': dy += speed; break;
      case 'towards':
      case 'away': {
        const name = mv[mv[1] === 'from' ? 2 : 1];
        const target = name ? rectOf(name, m) : null;
        if (target && r0) {
          const ex = target.x + target.w / 2 - (r0.x + r0.w / 2), ey = target.y + target.h / 2 - (r0.y + r0.h / 2);
          const d = Math.hypot(ex, ey);
          if (d > 0.5) {
            const s = mv[0] === 'towards' ? Math.min(speed, d) : -speed;
            dx += (ex / d) * s;
            if (!gravity) dy += (ey / d) * s;
          }
        }
        break;
      }
      case undefined:
        break;
      default:
        warnOnce(`move:${mv[0]}`, `move: unknown word "${mv[0]}" (use arrows, tilt, finger, left, right, up, down, towards x, away from x)`);
    }
  }
  if (gravity) {
    m.vy = Math.min(MAX_FALL, m.vy + gravity * dt);
    dy += m.vy * dt;
  }
  if (!r0) {
    m.x += dx;
    m.y += dy;
    m.offset.setValue({ x: m.x, y: m.y });
    return;
  }

  // solids: land on them, stop at them, or bounce off them
  let nx = r0.x + dx, ny = r0.y + dy;
  const bounce = a.bounces === true;
  m.grounded = false;
  for (const s of things.values()) {
    if (!s.solid || s.full === m.full || m.full.startsWith(`${s.full}.`) || s.full.startsWith(`${m.full}.`)) continue;
    const sr = measureNode(s.node);
    if (!sr) continue;
    const me = { x: nx, y: ny, w: r0.w, h: r0.h };
    if (!overlaps(me, sr)) continue;
    // push out along the shorter way
    const pushUp = me.y + me.h - sr.y, pushDown = sr.y + sr.h - me.y;
    const pushLeft = me.x + me.w - sr.x, pushRight = sr.x + sr.w - me.x;
    const minY = Math.min(pushUp, pushDown), minX = Math.min(pushLeft, pushRight);
    if (minY <= minX) {
      if (pushUp < pushDown) {
        ny -= pushUp;
        if (m.vy > 0) m.grounded = true;
      } else ny += pushDown;
      m.vy = bounce ? -m.vy * 0.8 : 0;
      if (bounce && Math.abs(m.vy) < 1) m.vy = 0;
    } else {
      nx += pushLeft < pushRight ? -pushLeft : pushRight;
      if (bounce) flipDirection(m, a, 'x');
    }
  }

  // stay_inside: parent (or another container)
  const inside = a.stay_inside;
  const box = inside !== undefined ? boxRect(m, words(inside)[0] ?? 'parent') : null;
  if (box) {
    if (nx < box.x) { nx = box.x; if (bounce) flipDirection(m, a, 'x'); }
    if (nx + r0.w > box.x + box.w) { nx = box.x + box.w - r0.w; if (bounce) flipDirection(m, a, 'x'); }
    if (ny < box.y) { ny = box.y; if (bounce) { m.vy = Math.abs(m.vy); flipDirection(m, a, 'y'); } }
    if (ny + r0.h > box.y + box.h) {
      ny = box.y + box.h - r0.h;
      if (gravity && m.vy > 0) { m.grounded = true; m.vy = bounce ? -m.vy * 0.8 : 0; }
      else if (bounce) flipDirection(m, a, 'y');
    }
  }

  m.x += nx - r0.x;
  m.y += ny - r0.y;
  m.offset.setValue({ x: m.x, y: m.y });

  // on_leave: it left its parent
  if (a.on_leave !== undefined) {
    const p = boxRect(m, 'parent');
    const now = { x: nx, y: ny, w: r0.w, h: r0.h };
    const out = !!p && !overlaps(now, p);
    if (out && !m.outside) runner(a.on_leave, 'on_leave');
    m.outside = out;
  }
}

/** A drifting mover that bounces turns round: left ↔ right, up ↔ down. */
function flipDirection(m: Mover, a: Attrs, axis: 'x' | 'y'): void {
  const w = words(a.move)[0]?.toLowerCase();
  const flip: Record<string, string> = axis === 'x' ? { left: 'right', right: 'left' } : { up: 'down', down: 'up' };
  if (w && flip[w]) moveOverride(m, flip[w]!);
}

let modifyFn: ((r: unknown, attrs: Attrs) => void) | null = null;
export const setModify = (f: typeof modifyFn): void => { modifyFn = f; };
function moveOverride(m: Mover, word: string): void {
  modifyFn?.(m.full, { move: word });
}

function boxRect(m: Mover, key: string): Rect | null {
  if (key === 'parent') {
    if (!m.parent) return null;
    const t = things.get(m.parent);
    return t ? measureNode(t.node) : null;
  }
  return rectOf(key, m);
}

// ── what code calls ─────────────────────────────────────
function moversOf(box: unknown): Mover[] {
  const key = isRef(box) ? box.path : String(box ?? '');
  return [...movers.values()].filter((m) => named(m.full, m.base, key));
}

/** jump(player), jump(player, high | low). */
export function jump(box: unknown, how?: unknown): void {
  const list = moversOf(box);
  if (!list.length) warnOnce(`jump:${String(isRef(box) ? box.path : box)}`, 'jump() needs a container with gravity:');
  for (const m of list) {
    if (!m.grounded && m.attrs().gravity !== undefined) continue;
    m.vy = -(JUMP[String(how ?? 'normal').toLowerCase()] ?? JUMP.normal!);
    m.grounded = false;
  }
}

/** stop(enemy): it stops moving. True when it was a mover. */
export function stopMover(box: Ref): boolean {
  const list = moversOf(box);
  for (const m of list) {
    m.stopped = true;
    m.vx = 0;
  }
  return list.length > 0;
}

/** enemy.move = … starts a stopped mover again. */
export function moveChanged(full: string): void {
  const m = movers.get(full);
  if (m) m.stopped = false;
}

/** pause() / play() with no box: the whole game. */
export function pauseAll(): void {
  setPaused(true);
}
export function playAll(): void {
  setPaused(false);
  last = 0;
}
onPause(() => commit());

// ── shake and flash ─────────────────────────────────────
export interface Fx { shake(seconds: number): void; flash(color: unknown): void }
const fxs = new Map<string, Fx>();
export function addFx(full: string, base: string, fx: Fx): () => void {
  fxs.set(full, fx);
  void base;
  return () => {
    if (fxs.get(full) === fx) fxs.delete(full);
  };
}

function fxOf(box: unknown): Fx[] {
  const key = isRef(box) ? box.path : String(box ?? 'screen');
  if (key === 'screen') {
    const s = fxs.get('screen');
    return s ? [s] : [];
  }
  return [...fxs.entries()].filter(([full]) => named(full, full, key)).map(([, f]) => f);
}

/** shake(screen, 0.3 seconds), shake(player, 0.5 seconds). */
export function shake(box: unknown, seconds?: unknown): void {
  for (const f of fxOf(box)) f.shake(Number(seconds) > 0 ? Number(seconds) : 0.3);
}

/** flash(player, red): a quick colour over the container. */
export function flash(box: unknown, color?: unknown): void {
  for (const f of fxOf(box)) f.flash(color ?? 'white');
}
