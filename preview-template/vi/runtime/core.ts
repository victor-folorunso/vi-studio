// The parts of the `vi` object that need no React Native: data, maths, print, refs.
// Vi Studio runs console programs (main name():) with this alone, without Expo.

import { rgb, shade } from './attrs/colors';
import * as b from './builtins';
import * as d from './dates';
import { keep, reset } from './kept';
import { setAppConfig, setLanguages, setThemes, useLanguage, useTheme } from './look';
import { lastError, load, send } from './net';
import { modify, ref } from './refs';
import { commit, state, warnOnce } from './store';
import * as v from './values';

/** A phone feature in a program with no screen (console): says so once and gives back empty. */
const appOnly = (what: string) => (..._args: unknown[]): null => {
  warnOnce(`app:${what}`, `${what}() works only in an app (with a screen)`);
  return null;
};

/** vi.config(CONFIG): the settings other parts read (languages). */
function config<T extends object>(c: T): T {
  const cfg = c as Record<string, unknown>;
  setAppConfig(c);
  if (cfg.languages !== undefined) setLanguages(cfg.languages);
  return c;
}

export const viCore = {
  state,
  commit,
  config,
  ref,
  modify,
  get: b.get,
  str: b.str,
  isEmpty: b.isEmpty,
  rgb,
  shade,
  add: b.add,
  remove: b.remove,
  clear: b.clear,
  device: b.device,
  indexOf: b.indexOf,
  range: b.range,
  random: b.random,
  wait: b.wait,
  every: b.every,
  stop: b.stop,
  stopTimers: b.stopTimers,
  print: b.print,
  screen: b.screen,
  visit: (url: string): void => warnOnce(`visit:${url}`, `visit("${url}") opens a browser only in an app`),
  play: (url: unknown, _loop?: unknown): void => warnOnce('play', `play(${String(url)}) plays sound only in an app`),
  stopSounds: (): void => {},
  pause: (_box: unknown): void => {},
  goTo: (screen: string, _how?: unknown, _props?: object): void => warnOnce('nav', `go_to(${String(screen)}) needs an app screen`),
  goBack: (): void => {},
  goToPage: (page: string, _how?: unknown): void => warnOnce('page', `go_to(${page}) needs an app screen`),
  // ── saved data, the internet ──
  keep,
  reset,
  load,
  send,
  lastError,
  // ── dates, text and numbers, places ──
  now: d.now,
  date: d.date,
  timeUntil: d.timeUntil,
  timeSince: d.timeSince,
  timeMath: d.timeMath,
  months: d.months,
  number: v.number,
  call: v.call,
  location: v.location,
  same: b.sameThing,
  after: b.after,
  // ── themes and languages ──
  themes: setThemes,
  useTheme,
  useLanguage,
  phoneLanguage: (): string => 'english',
  darkMode: (): boolean => false,
  // ── phone features (the app's vi object replaces these) ──
  takePhoto: appOnly('take_photo'),
  choosePhoto: appOnly('choose_photo'),
  takeVideo: appOnly('take_video'),
  chooseVideo: appOnly('choose_video'),
  recordSound: appOnly('record_sound'),
  chooseSound: appOnly('choose_sound'),
  myLocation: appOnly('my_location'),
  battery: appOnly('battery'),
  vibrate: appOnly('vibrate'),
  notify: appOnly('notify'),
  cancelNotifications: appOnly('cancel_notifications'),
  connect: appOnly('connect'),
  signIn: appOnly('sign_in'),
  signUp: appOnly('sign_up'),
  signOut: appOnly('sign_out'),
  currentUser: (): null => null,
  upload: appOnly('upload'),
  jump: appOnly('jump'),
  shake: appOnly('shake'),
  flash: appOnly('flash'),
  chooseDate: appOnly('choose_date'),
  chooseTime: appOnly('choose_time'),
  focus: appOnly('focus'),
  closeKeyboard: appOnly('close_keyboard'),
  share: appOnly('share'),
  copy: appOnly('copy'),
  paste: appOnly('paste'),
  dial: appOnly('call'),
  writeEmail: appOnly('write_email'),
  writeSms: appOnly('write_sms'),
  openMap: appOnly('open_map'),
  openedLink: (): null => null,
  buy: appOnly('buy'),
  owns: (): boolean => false,
  priceOf: (): string => '',
  restorePurchases: appOnly('restore_purchases'),
  showAd: appOnly('show_ad'),
  watchAd: appOnly('watch_ad'),
  askAdConsent: appOnly('ask_ad_consent'),
  announce: (text: unknown): void => b.print(b.str(text)),
  screenReader: (): boolean => false,
  reduceMotion: (): boolean => false,
  textScale: (): number => 1,
};

export type ViCore = typeof viCore;
