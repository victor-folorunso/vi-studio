// load(url) and send(url, data) (piece 19). Pure: uses fetch, which phones, browsers and Node all have.
//
// Both wait for the answer and give back Vi data, or `empty` when something goes wrong;
// last_error() says what. Vi shows nothing by itself: no spinner, no message.

import { revive } from './dates';
import { isRef } from './refs';

// Typed loosely so this file also checks without DOM types (the compiler's tests import viCore).
interface Res { ok: boolean; status: number; text(): Promise<string> }
interface Ctrl { signal: unknown; abort(): void }
const g = globalThis as unknown as {
  fetch: (url: string, init: object) => Promise<Res>;
  AbortController?: new () => Ctrl;
};

let lastErr: string | null = null;
export const lastError = (): string | null => lastErr;
export function setLastError(e: string | null): void {
  lastErr = e;
}

const STATUS: Record<number, string> = {
  400: 'Bad request (400)', 401: 'Not signed in (401)', 403: 'Not allowed (403)', 404: 'Not found (404)',
  408: 'Timed out', 409: 'Conflict (409)', 429: 'Too many requests (429)',
};

function statusText(code: number): string {
  return STATUS[code] ?? (code >= 500 ? `Server error (${code})` : `Error (${code})`);
}

/** Keys an API needs: `{ key: "abc" }` → request headers. */
function headersOf(keys: unknown, json: boolean): Record<string, string> {
  const h: Record<string, string> = { Accept: 'application/json, text/plain, */*' };
  if (json) h['Content-Type'] = 'application/json';
  if (keys && typeof keys === 'object' && !Array.isArray(keys)) {
    for (const [k, v] of Object.entries(keys as Record<string, unknown>)) {
      if (v !== undefined && v !== null) h[k] = String(v);
    }
  }
  return h;
}

async function request(method: string, url: unknown, body: unknown, seconds: unknown, keys: unknown): Promise<unknown> {
  const u = String(url ?? '');
  if (!/^https?:\/\//i.test(u)) {
    lastErr = `Not a web address: ${u}`;
    return null;
  }
  const ms = Number(seconds) > 0 ? Number(seconds) * 1000 : 0;
  const ctrl = typeof g.AbortController === 'function' ? new g.AbortController() : null;
  let timedOut = false;
  const timer = ms && ctrl ? setTimeout(() => { timedOut = true; ctrl.abort(); }, ms) : null;
  try {
    const res = await g.fetch(u, {
      method,
      headers: headersOf(keys, body !== undefined),
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: ctrl?.signal,
    });
    const text = await res.text();
    if (!res.ok) {
      lastErr = statusText(res.status);
      return null;
    }
    lastErr = null;
    if (!text) return method === 'GET' ? null : true;
    try {
      return JSON.parse(text, revive);
    } catch {
      return text;
    }
  } catch {
    lastErr = timedOut ? 'Timed out' : 'No internet';
    return null;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/** load(url, seconds?, keys?) → the data, or empty. */
export function load(url: unknown, seconds?: unknown, keys?: unknown): Promise<unknown> {
  return request('GET', url, undefined, seconds, keys);
}

/** Bluetooth send(box, text), filled in by the phone layer. */
let boxSender: ((box: unknown, data: unknown) => Promise<unknown>) | null = null;
export function setBoxSender(f: typeof boxSender): void {
  boxSender = f;
}

/** send(url, data, seconds?, keys?) → the answer (true when there is none), or empty. send(box, text): Bluetooth. */
export function send(to: unknown, data?: unknown, seconds?: unknown, keys?: unknown): Promise<unknown> {
  if (isRef(to)) {
    if (boxSender) return boxSender(to, data);
    lastErr = 'Bluetooth needs a phone build';
    return Promise.resolve(null);
  }
  return request('POST', to, data ?? {}, seconds, keys);
}
