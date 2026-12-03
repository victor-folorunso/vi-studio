// Pure built-in functions (no React Native imports, unit-tested).

import { isDate } from './dates';
import { pickLanguage } from './look';
import { isRef } from './refs';
import { commit, warnOnce } from './store';
import { helper } from './values';

/** Display formatting used for "{...}" interpolation. */
export function str(v: unknown): string {
  if (v === undefined || v === null) return '';
  if (typeof v === 'string') return v;
  if (typeof v === 'number') return Number.isInteger(v) || !Number.isFinite(v) ? String(v) : String(parseFloat(v.toFixed(10)));
  if (typeof v === 'boolean') return v ? 'true' : 'false';
  if (isRef(v)) return str(v.get('text_content'));
  if (Array.isArray(v)) return v.map(str).join(', ');
  if (isDate(v)) return v.toString();
  if (typeof v === 'object') {
    // { english: "Hi", yoruba: "Bawo" }: the language in use
    const t = pickLanguage(v);
    if (t !== undefined) return str(t);
  }
  try { return JSON.stringify(v); } catch { return String(v); }
}

/** `x == empty`: no value, "", [] and {} are empty; 0 and false are not. */
export function isEmpty(v: unknown): boolean {
  if (v === undefined || v === null) return true;
  if (typeof v === 'string') return v.length === 0;
  if (Array.isArray(v)) return v.length === 0;
  if (isRef(v)) return false;
  if (typeof v === 'object') return Object.keys(v as object).length === 0;
  return false;
}

/** `x.field`: a Ref gives the attribute, anything else the property. Never throws. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function get(obj: unknown, field: string): any { // any: generated code assigns it to typed state
  if (obj === undefined || obj === null) return undefined;
  if (isRef(obj)) return field === 'count' ? obj.children.length : obj.get(field);
  // an object's own field wins over a helper word (task.date is the task's date)
  if (typeof obj === 'object' && !Array.isArray(obj) && field in (obj as object)) return (obj as Record<string, unknown>)[field];
  if (Array.isArray(obj) || typeof obj === 'string') {
    // list helpers: items.count, items.first, items.last
    if (field === 'count') return obj.length;
    if (field === 'first') return obj[0];
    if (field === 'last') return obj[obj.length - 1];
  }
  const h = helper(obj, field);
  if (h) return h.value;
  return (obj as Record<string, unknown>)[field];
}

/** `a == b` where one side is a container: containers compare by name (pages.page == home_page). */
export function sameThing(a: unknown, b: unknown): boolean {
  const name = (x: unknown): unknown => {
    if (!isRef(x)) return x;
    const last = x.path.split('.').pop() ?? x.path;
    return last.replace(/\/.*$/, '');
  };
  return same(name(a), name(b));
}

/** Python-style range: [a, b) step 1; range(n) = [0, n). */
export function range(a: number, b?: number): number[] {
  let lo = Math.ceil(Number(a)), hi = Math.ceil(Number(b));
  if (b === undefined) { hi = lo; lo = 0; }
  if (!Number.isFinite(lo) || !Number.isFinite(hi)) return [];
  const n = Math.min(Math.max(0, hi - lo), 100_000);
  return Array.from({ length: n }, (_, i) => lo + i);
}

/** Integer in [min, max). random(n) = [0, n). */
export function random(min: number, max?: number): number {
  let lo = Math.ceil(Number(min)), hi = Math.ceil(Number(max));
  if (max === undefined) { hi = lo; lo = 0; }
  if (!Number.isFinite(lo) || !Number.isFinite(hi)) return 0;
  if (hi <= lo) return lo;
  return lo + Math.floor(Math.random() * (hi - lo));
}

const same = (a: unknown, b: unknown): boolean => {
  if (a === b) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || !a || !b) return false;
  try { return JSON.stringify(a) === JSON.stringify(b); } catch { return false; }
};

function isArray(arr: unknown, fn: string): arr is unknown[] {
  if (Array.isArray(arr)) return true;
  warnOnce(`${fn}:not-array`, `.${fn}() needs a list, got ${typeof arr}`);
  return false;
}

export function indexOf<T>(arr: T[], item: T): number {
  // text.has("@"): a text has a part
  if (typeof arr === 'string') return (arr as string).indexOf(String(item ?? ''));
  if (!isArray(arr, 'index')) return -1;
  const i = arr.indexOf(item);
  return i >= 0 ? i : arr.findIndex((x) => same(x, item));
}

export function add<T>(arr: T[], item: T): void {
  if (isArray(arr, 'add')) arr.push(item);
}

/** items.clear(): remove every item. */
export function clear(arr: unknown[]): void {
  if (isArray(arr, 'clear')) arr.length = 0;
}

export function remove<T>(arr: T[], item: T): void {
  if (!isArray(arr, 'remove')) return;
  const i = indexOf(arr, item);
  if (i >= 0) arr.splice(i, 1);
}

/** wait_sec(n): commits before and after waiting. */
export async function wait(seconds: number): Promise<void> {
  commit();
  const ms = Math.max(0, Number(seconds) * 1000 || 0);
  await new Promise<void>((resolve) => setTimeout(resolve, ms));
  commit();
}

// ── timers: every(seconds, action) and stop(timer) ──────
type TimerId = ReturnType<typeof setInterval>;
const timers = new Set<TimerId>();
/** The fastest every() runs: about 60 times a second. */
const MIN_INTERVAL_MS = 16;

/**
 * every(seconds, action): run the action again and again (a game loop, a clock). The screen
 * redraws after each run. An action that throws is reported once and keeps running.
 * Returns the timer, for stop().
 */
export function every(seconds: number, action: () => unknown): TimerId | 0 {
  if (typeof action !== 'function') {
    warnOnce('every:action', 'every() needs an action, like every(0.5, tick())');
    return 0;
  }
  const ms = Math.max(MIN_INTERVAL_MS, Number(seconds) * 1000 || 0);
  const id = setInterval(() => {
    if (paused) return;
    try {
      const r = action();
      if (r && typeof (r as Promise<unknown>).then === 'function') (r as Promise<unknown>).then(commit, commit);
    } catch (e) {
      warnOnce(`every:${String(e)}`, `error in an every() action: ${e instanceof Error ? e.message : String(e)}`);
    }
    commit();
  }, ms);
  timers.add(id);
  return id;
}

/** after(seconds, action): run the action once, later. Returns the timer, for stop(). */
export function after(seconds: number, action: () => unknown): TimerId | 0 {
  if (typeof action !== 'function') {
    warnOnce('after:action', 'after() needs an action, like after(2 seconds, spawn())');
    return 0;
  }
  const fire = () => {
    if (paused) {
      // the game is paused: go off once it carries on
      const t = setTimeout(fire, 100);
      timers.add(t);
      return;
    }
    timers.delete(id);
    try {
      const r = action();
      if (r && typeof (r as Promise<unknown>).then === 'function') (r as Promise<unknown>).then(commit, commit);
    } catch (e) {
      warnOnce(`after:${String(e)}`, `error in an after() action: ${e instanceof Error ? e.message : String(e)}`);
    }
    commit();
  };
  const id = setTimeout(fire, Math.max(0, Number(seconds) * 1000 || 0));
  timers.add(id);
  return id;
}

// ── pause() / play() with no box: the whole game ────────
let paused = false;
const pauseListeners = new Set<(p: boolean) => void>();
export const isPaused = (): boolean => paused;
export function setPaused(p: boolean): void {
  if (paused === p) return;
  paused = p;
  for (const l of [...pauseListeners]) l(p);
  commit();
}
export function onPause(l: (p: boolean) => void): () => void {
  pauseListeners.add(l);
  return () => { pauseListeners.delete(l); };
}

/** stop(timer): stop a timer from every(). Anything else (0, undefined, a stopped timer) is ignored. */
export function stop(timer: unknown): void {
  if (timer === undefined || timer === null || timer === 0 || !timers.has(timer as TimerId)) return;
  clearInterval(timer as TimerId);
  timers.delete(timer as TimerId);
}

/** Stop every timer (a new version of the app is starting). */
export function stopTimers(): void {
  for (const t of timers) clearInterval(t);
  timers.clear();
}

/** How many every() timers are running (tests). */
export const runningTimers = (): number => timers.size;

// ── screens (config.screens breakpoints) ────────────────
let screenWidth = 0;
let screens: Record<string, unknown> = {};

export function setScreenEnv(width: number, config?: Record<string, unknown>): void {
  screenWidth = width;
  if (config) screens = config;
}

/** True when the screen width is inside config.screens[name] = [min, max) ('max' = no limit). */
export function screen(name: string): boolean {
  const r = screens[name];
  const [min, max] = Array.isArray(r) ? r : [r, undefined];
  const lo = Number(min);
  if (r === undefined || !Number.isFinite(lo)) {
    warnOnce(`screen:${name}`, `config.screens has no valid range for "${name}"`);
    return false;
  }
  const hi = typeof max === 'number' ? max : Infinity;
  return screenWidth >= lo && screenWidth < hi;
}

/** phone / tablet / desktop: the screen's width class (phone < 600 ≤ tablet < 1024 ≤ desktop). */
export function device(kind: string): boolean {
  const w = screenWidth || 390;
  if (kind === 'phone') return w < 600;
  if (kind === 'tablet') return w >= 600 && w < 1024;
  return w >= 1024;
}

// ── console output: print() ─────────────────────────────
type PrintListener = (line: string) => void;
const printListeners = new Set<PrintListener>();
/** Every line printed so far (newest last, capped), for a console that mounts late. */
export const printed: string[] = [];
const MAX_PRINTED = 5000;

/** print(a, b, …): one line, values separated by spaces. Also goes to console.log. */
export function print(...values: unknown[]): void {
  const line = values.map(str).join(' ');
  printed.push(line);
  if (printed.length > MAX_PRINTED) printed.splice(0, printed.length - MAX_PRINTED);
  console.log(line);
  for (const l of [...printListeners]) l(line);
}

export function onPrint(l: PrintListener): () => void {
  printListeners.add(l);
  return () => { printListeners.delete(l); };
}

export function clearPrinted(): void {
  printed.length = 0;
}
