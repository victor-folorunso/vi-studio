// The parts of the `vi` object that need no React Native: data, maths, print, refs.
// Vi Studio runs console programs (main name():) with this alone, without Expo.

import { rgb, shade } from './attrs/colors';
import * as b from './builtins';
import { byId, modify, ref } from './refs';
import { commit, state, warnOnce } from './store';

export const viCore = {
  state,
  commit,
  config: <T extends object>(c: T): T => c,
  ref,
  byId,
  modify,
  get: b.get,
  str: b.str,
  rgb,
  shade,
  add: b.add,
  remove: b.remove,
  indexOf: b.indexOf,
  length: b.length,
  range: b.range,
  random: b.random,
  wait: b.wait,
  every: b.every,
  stop: b.stop,
  stopTimers: b.stopTimers,
  print: b.print,
  screen: b.screen,
  visit: (url: string): void => warnOnce(`visit:${url}`, `visit("${url}") opens a browser only in an app`),
  play: (url: string): void => warnOnce('play', `play(${String(url)}) plays sound only in an app`),
  goTo: (screen: string): void => warnOnce('nav', `go_to(${String(screen)}) needs an app screen`),
  goBack: (): void => {},
};

export type ViCore = typeof viCore;
