// Pure built-in functions (no React Native imports, unit-tested).

import { isRef } from './refs';
import { commit, warnOnce } from './store';

/** Display formatting used for "{...}" interpolation. */
export function str(v: unknown): string {
  if (v === undefined || v === null) return '';
  if (typeof v === 'string') return v;
  if (typeof v === 'number') return Number.isInteger(v) || !Number.isFinite(v) ? String(v) : String(parseFloat(v.toFixed(10)));
  if (typeof v === 'boolean') return v ? 'true' : 'false';
  if (isRef(v)) return str(v.get('text_content'));
  if (Array.isArray(v)) return v.map(str).join(', ');
  try { return JSON.stringify(v); } catch { return String(v); }
}

/** `x.field`: a Ref gives the attribute, anything else the property. Never throws. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function get(obj: unknown, field: string): any { // any: generated code assigns it to typed state
  if (obj === undefined || obj === null) return undefined;
  if (isRef(obj)) return obj.get(field);
  if (field === 'length' && (Array.isArray(obj) || typeof obj === 'string')) return obj.length;
  return (obj as Record<string, unknown>)[field];
}

export function length(v: unknown): number {
  if (v === undefined || v === null) return 0;
  if (Array.isArray(v) || typeof v === 'string') return v.length;
  if (isRef(v)) return v.children.length;
  if (typeof v === 'object') return Object.keys(v).length;
  warnOnce(`length:${typeof v}`, `length() of a ${typeof v} is 0`);
  return 0;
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
  if (!isArray(arr, 'index')) return -1;
  const i = arr.indexOf(item);
  return i >= 0 ? i : arr.findIndex((x) => same(x, item));
}

export function add<T>(arr: T[], item: T): void {
  if (isArray(arr, 'add')) arr.push(item);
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
