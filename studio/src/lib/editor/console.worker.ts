/// <reference lib="webworker" />
/**
 * Runs a console program (`main name():`) off the UI thread, without Expo.
 * The compiler's plain-JS `console.js` gets the runtime's pure `viCore` (print, maths, data).
 * A run that loops forever is stopped by terminating this worker.
 *
 *   → { script }   run it
 *   ← { type: 'line', line } · { type: 'warn', line } · { type: 'done', ms } · { type: 'error', message }
 */
import { viCore } from '@vi/runtime/core';
import { clearPrinted, onPrint } from '@vi/runtime/builtins';

const scope = self as unknown as DedicatedWorkerGlobalScope;
const AsyncFunction = Object.getPrototypeOf(async () => {}).constructor as new (...a: string[]) => (...args: unknown[]) => Promise<unknown>;

// print() also calls console.log: keep that quiet; forward the runtime's warnings.
console.log = () => {};
console.warn = (...a: unknown[]) => scope.postMessage({ type: 'warn', line: a.map(String).join(' ').replace(/^\[vi\]\s*/, '') });

onPrint((line) => scope.postMessage({ type: 'line', line }));

scope.onmessage = async (e: MessageEvent<{ script: string }>) => {
  clearPrinted();
  const t0 = performance.now();
  try {
    await new AsyncFunction('vi', e.data.script)(viCore);
    scope.postMessage({ type: 'done', ms: Math.round(performance.now() - t0) });
  } catch (err) {
    scope.postMessage({ type: 'error', message: err instanceof Error ? err.message : String(err) });
  }
};
