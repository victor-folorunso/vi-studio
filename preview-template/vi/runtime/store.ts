// The global store: a plain object the generated code mutates directly,
// plus a version counter that `commit()` bumps to re-render the app.

type Listener = () => void;

const listeners = new Set<Listener>();
let version = 0;
let scheduled = false;

// Typed loosely so this file also checks without DOM types (the compiler's tests import viCore).
const raf = (globalThis as { requestAnimationFrame?: (cb: () => void) => unknown }).requestAnimationFrame;
const schedule: (fn: () => void) => void =
  typeof raf === 'function'
    ? (fn) => { raf.call(globalThis, fn); }
    : (fn) => { setTimeout(fn, 0); };

/** Ask for a re-render. Several commits in the same frame cause one render. */
export function commit(): void {
  if (scheduled) return;
  scheduled = true;
  schedule(flush);
}

/** Re-render now (used by tests and by commit's scheduled callback). */
export function flush(): void {
  scheduled = false;
  version++;
  for (const l of [...listeners]) l();
}

export function subscribe(l: Listener): () => void {
  listeners.add(l);
  return () => { listeners.delete(l); };
}

export const getVersion = (): number => version;

/** The app's top-level variables. Mutate the returned object directly. */
export function state<T extends object>(initial: T): T {
  return initial;
}

// ── warnings ────────────────────────────────────────────
const warned = new Set<string>();

/** console.warn once per key, so a bad value in a re-rendering container does not spam. */
export function warnOnce(key: string, message: string): void {
  if (warned.has(key)) return;
  warned.add(key);
  console.warn(`[vi] ${message}`);
}
