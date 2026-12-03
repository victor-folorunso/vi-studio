// The `vi` object that generated code calls: viCore plus the React Native parts.

import { Linking } from 'react-native';
import { viCore } from './core';
import { warnOnce } from './store';
import { pause as pauseMedia, play as playMedia, resumeAll, pauseEverything, stopMedia, stopSounds } from './media';
import { stop as stopTimer } from './builtins';
import { isRef } from './refs';
import * as phone from './phone';
import * as cloud from './cloud';
import './storage';
import * as money from './money';
import * as bt from './bluetooth';
import * as game from './game';
import { backPage, goToPage, screenPushed } from './layers';
import { setBoxSender } from './net';
import { setThemes } from './look';

// ── navigation (ViApp installs the navigator) ───────────
export type Transition = 'slide' | 'fade' | 'none';
type Navigator = { push(screen: string, how: Transition, props?: object): void; pop(): void };
let navigator: Navigator | null = null;
export const setNavigator = (n: Navigator | null) => { navigator = n; };

/** go_to(screen, slide | fade | none); a screen that takes values gets them as `props`. */
function goTo(screen: string, how?: unknown, props?: object): void {
  const name = typeof screen === 'function' ? (screen as { name: string }).name.toLowerCase() : String(screen);
  const t = String(how ?? 'slide').toLowerCase();
  const transition: Transition = t === 'fade' || t === 'none' ? t : 'slide';
  if (navigator) {
    screenPushed();
    navigator.push(name, transition, props);
  } else warnOnce('nav', 'go_to() was called before the app started');
}

/** go_back(): the previous page or screen, in the order visited. */
function goBack(): void {
  if (!backPage()) navigator?.pop();
}

export function visit(url: string): void {
  Linking.openURL(String(url)).catch(() => warnOnce(`visit:${url}`, `could not open "${url}"`));
}

setBoxSender(bt.sendToBox);

/** vi.config(CONFIG): languages, the cloud and the store's products are read once, here. */
function config<T extends object>(c: T): T {
  viCore.config(c);
  const cfg = c as Record<string, unknown>;
  if (cfg.supabase) cloud.setCloud(cfg.supabase);
  if (cfg.products !== undefined) money.setProducts(cfg.products);
  return c;
}

export const vi = {
  ...viCore,
  config,
  themes: setThemes,
  visit,
  goTo,
  goToPage,
  goBack,
  /** play(@sound) / play(box); play() with no box carries on with a paused game. */
  play: (what?: unknown, mode?: unknown): void => {
    if (what === undefined) {
      game.playAll();
      resumeAll();
      return;
    }
    playMedia(what, mode);
  },
  /** pause(box); pause() with no box pauses the whole game: timers, movement and sounds. */
  pause: (what?: unknown): void => {
    if (what === undefined) {
      game.pauseAll();
      pauseEverything();
      return;
    }
    pauseMedia(what);
  },
  stopSounds: (): void => {
    stopSounds();
    void phone.stopRecording();
  },
  /** stop(timer); stop(box): its sound, video, recording or movement. stop(sounds) compiles to stopSounds(). */
  stop: (x: unknown): void => {
    if (isRef(x)) {
      stopMedia(x);
      void phone.stopRecording(x);
      for (const c of phone.cameras.values()) c.stopVideo();
      game.stopMover(x);
    } else stopTimer(x);
  },
  // ── the phone ──
  takePhoto: phone.takePhoto,
  choosePhoto: phone.choosePhoto,
  takeVideo: phone.takeVideo,
  chooseVideo: phone.chooseVideo,
  recordSound: phone.recordSound,
  chooseSound: phone.chooseSound,
  myLocation: phone.myLocation,
  battery: phone.battery,
  vibrate: phone.vibrate,
  notify: phone.notify,
  cancelNotifications: phone.cancelNotifications,
  connect: bt.connect,
  chooseDate: phone.chooseDate,
  chooseTime: phone.chooseTime,
  focus: phone.focus,
  closeKeyboard: phone.closeKeyboard,
  share: phone.share,
  copy: phone.copy,
  paste: phone.paste,
  dial: phone.dial,
  writeEmail: phone.writeEmail,
  writeSms: phone.writeSms,
  openMap: phone.openMap,
  openedLink: phone.openedLink,
  announce: phone.announce,
  screenReader: phone.screenReader,
  reduceMotion: phone.reduceMotion,
  textScale: phone.textScale,
  darkMode: phone.darkMode,
  phoneLanguage: phone.phoneLanguage,
  // ── the cloud ──
  signIn: cloud.signIn,
  signUp: cloud.signUp,
  signOut: cloud.signOut,
  currentUser: cloud.currentUser,
  upload: cloud.upload,
  // ── games ──
  jump: game.jump,
  shake: game.shake,
  flash: game.flash,
  // ── purchases and ads ──
  buy: money.buy,
  owns: money.owns,
  priceOf: money.priceOf,
  restorePurchases: money.restorePurchases,
  showAd: money.showAd,
  watchAd: money.watchAd,
  askAdConsent: money.askAdConsent,
};
