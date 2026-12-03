// saved / secret / cloud variables (pieces 18 and 19). Pure: no React Native.
//
// The generated code calls vi.keep(S, { best: 'saved', token: 'secret', tasks: 'cloud:tasks' }) once,
// after the starting values are set. This file remembers the starting values (for reset()) and hands
// the variables to a "keeper": storage.ts on the phone (AsyncStorage / the keychain), cloud.ts for
// cloud tables. Without a keeper (a console program) they act like ordinary variables.

import { revive } from './dates';
import { commit } from './store';

export type KeepKind = 'saved' | 'secret' | 'cloud';
export interface Kept { name: string; kind: KeepKind; table?: string; initial: string }

export interface Keeper {
  /** The variables to keep; load what is stored into S. */
  start(S: Record<string, unknown>, vars: Kept[]): void;
  /** reset(x) for a kept variable: forget what is stored. */
  forget(v: Kept): void;
}

const kept = new Map<string, Kept>();
const keepers: Keeper[] = [];
let state: Record<string, unknown> | null = null;

const snapshot = (v: unknown): string => {
  try {
    return JSON.stringify(v === undefined ? null : v);
  } catch {
    return 'null';
  }
};

/** Starting values of every top-level variable, for reset(x). */
const initials = new Map<string, string>();

export function keep(S: Record<string, unknown>, spec: Record<string, string>): void {
  state = S;
  kept.clear();
  initials.clear();
  for (const [name, v] of Object.entries(S)) initials.set(name, snapshot(v));
  for (const [name, how] of Object.entries(spec)) {
    const [kind, table] = how.split(':') as [KeepKind, string | undefined];
    kept.set(name, { name, kind, table: table || undefined, initial: snapshot(S[name]) });
  }
  if (kept.size) for (const k of keepers) k.start(S, [...kept.values()]);
}

export function addKeeper(k: Keeper): void {
  keepers.push(k);
  if (state && kept.size) k.start(state, [...kept.values()]);
}

export const keptVariables = (): Kept[] => [...kept.values()];

/** reset(x): the starting value comes back; a kept variable's stored copy is forgotten. */
export function reset(S: Record<string, unknown>, name: string): void {
  const k = kept.get(name);
  const start = k ? k.initial : initials.get(name) ?? 'null';
  S[name] = JSON.parse(start, revive);
  if (k) for (const keeper of keepers) keeper.forget(k);
  commit();
}
