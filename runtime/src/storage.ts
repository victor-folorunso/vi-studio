// saved and secret variables on the phone (piece 18), and on_update.
//
// `saved best = 0`: loaded when the app opens, saved after every change (AsyncStorage).
// `secret token = empty`: the same, kept encrypted in the phone's keychain (expo-secure-store; the
// web preview has no keychain and uses browser storage). The starting value is only used when
// nothing is stored yet. reset(x) puts it back and deletes the stored copy.

import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { revive } from './dates';
import { addKeeper, type Kept } from './kept';
import { commit, subscribe, warnOnce } from './store';

const KEY = (name: string) => `vi:saved:${name}`;
/** Vi warns once when a saved value gets this big (saved is for settings, scores and small lists). */
const BIG = 1_000_000;

const secure = Platform.OS !== 'web';
const store = {
  get: (v: Kept) => (v.kind === 'secret' && secure ? SecureStore.getItemAsync(KEY(v.name)) : AsyncStorage.getItem(KEY(v.name))),
  set: (v: Kept, s: string) => (v.kind === 'secret' && secure ? SecureStore.setItemAsync(KEY(v.name), s) : AsyncStorage.setItem(KEY(v.name), s)),
  del: (v: Kept) => (v.kind === 'secret' && secure ? SecureStore.deleteItemAsync(KEY(v.name)) : AsyncStorage.removeItem(KEY(v.name))),
};

let pending = 0;
const readyListeners = new Set<() => void>();
/** True once every saved variable has been loaded (the app waits for it before its first screen). */
export const storageReady = (): boolean => pending === 0;
export function onStorageReady(l: () => void): () => void {
  readyListeners.add(l);
  return () => { readyListeners.delete(l); };
}

let S: Record<string, unknown> | null = null;
let vars: Kept[] = [];
/** What was last written for each variable, so only changes are saved. */
const written = new Map<string, string>();
let unsubscribe: (() => void) | null = null;

function save(): void {
  if (!S || pending > 0) return;
  for (const v of vars) {
    let s: string;
    try {
      s = JSON.stringify(S[v.name] === undefined ? null : S[v.name]);
    } catch {
      continue;
    }
    if (written.get(v.name) === s) continue;
    written.set(v.name, s);
    if (s.length > BIG) warnOnce(`big:${v.name}`, `saved ${v.name} is very large (${Math.round(s.length / 1000)} kB); saved is for settings, scores and small lists`);
    store.set(v, s).catch((e: unknown) => warnOnce(`save:${v.name}`, `could not save ${v.name}: ${String(e)}`));
  }
}

addKeeper({
  start(state, all) {
    S = state;
    vars = all.filter((v) => v.kind === 'saved' || v.kind === 'secret');
    written.clear();
    if (vars.length === 0) return;
    pending++;
    Promise.all(vars.map(async (v) => {
      try {
        const s = await store.get(v);
        if (s !== null && s !== undefined) {
          state[v.name] = JSON.parse(s, revive);
          written.set(v.name, s);
        } else written.set(v.name, v.initial);
      } catch (e) {
        warnOnce(`load:${v.name}`, `could not load saved ${v.name}: ${String(e)}`);
      }
    })).finally(() => {
      pending--;
      for (const l of [...readyListeners]) l();
      commit();
    });
    unsubscribe ??= subscribe(save);
  },
  forget(v) {
    if (v.kind !== 'saved' && v.kind !== 'secret') return;
    written.set(v.name, v.initial);
    store.del(v).catch(() => {});
  },
});

/**
 * on_update: true once, the first time a new config version opens (not on a fresh install, where
 * there is nothing old to fix).
 */
export async function isNewVersion(version: unknown): Promise<boolean> {
  const v = String(version ?? '1.0.0');
  try {
    const before = await AsyncStorage.getItem('vi:version');
    await AsyncStorage.setItem('vi:version', v);
    return before !== null && before !== v;
  } catch {
    return false;
  }
}
