// Phone features (docs/REDESIGN.md pieces 17, 23, 25, 26, 29, 30): what the phone does for the app.
//
// Rules: Vi asks for permission on first use (the phone's own question) and shows nothing itself;
// a refused permission or a cancel gives back `empty` (null). A result lands where it would show:
// a photo in `image`, a video in `video`, a sound in `audio`.

import AsyncStorage from '@react-native-async-storage/async-storage';
import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync, useAudioRecorder } from 'expo-audio';
import * as Battery from 'expo-battery';
import * as Clipboard from 'expo-clipboard';
import * as DocumentPicker from 'expo-document-picker';
import * as Haptics from 'expo-haptics';
import * as ImagePicker from 'expo-image-picker';
import * as Linking from 'expo-linking';
import * as Localization from 'expo-localization';
import * as Location from 'expo-location';
import * as Notifications from 'expo-notifications';
import { Accelerometer } from 'expo-sensors';
import * as Sharing from 'expo-sharing';
import React, { useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo, Appearance, Keyboard, Modal, PixelRatio, Platform, Pressable, Share, Text, View,
} from 'react-native';
import { str } from './builtins';
import { ViDate } from './dates';
import { languageWord } from './look';
import { setLastError } from './net';
import { isRef, modify } from './refs';
import { commit, warnOnce } from './store';
import type { Ref } from './types';
import type { Place } from './values';

const fail = (why: string): null => {
  setLastError(why);
  return null;
};

// ── photos, videos and sounds ───────────────────────────
type Shooter = { photo(): Promise<string | null>; video(): Promise<string | null>; stopVideo(): void };
/** Live `camera:` boxes, by full path (CameraBox registers itself). */
export const cameras = new Map<string, Shooter>();

function cameraOf(box: Ref): Shooter | null {
  for (const [full, c] of cameras) if (full === box.path || full.endsWith(`.${box.path}`) || full.split('/')[0] === box.path) return c;
  return null;
}

async function pick(kind: 'camera' | 'library', media: 'images' | 'videos'): Promise<string | null> {
  try {
    const perm = kind === 'camera' ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return fail('Permission refused');
    const opts: ImagePicker.ImagePickerOptions = { mediaTypes: [media], quality: 0.9 };
    const r = kind === 'camera' ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
    if (r.canceled || !r.assets?.[0]) return fail('Cancelled');
    setLastError(null);
    return r.assets[0].uri;
  } catch (e) {
    return fail(e instanceof Error ? e.message : 'Could not open the camera');
  }
}

/** take_photo(): the phone's camera; take_photo(box): a photo from a `camera:` box, into its image. */
export async function takePhoto(box?: unknown): Promise<string | null> {
  if (isRef(box)) {
    const cam = cameraOf(box);
    if (!cam) return fail(`${box.path} is not a camera: box`);
    const uri = await cam.photo();
    if (uri) {
      modify(box, { image: uri });
      commit();
    }
    return uri;
  }
  return pick('camera', 'images');
}

export const choosePhoto = (): Promise<string | null> => pick('library', 'images');
export const chooseVideo = (): Promise<string | null> => pick('library', 'videos');

/** take_video(): the phone's camera; take_video(box): records from a `camera:` box until stop(box). */
export async function takeVideo(box?: unknown): Promise<string | null> {
  if (isRef(box)) {
    const cam = cameraOf(box);
    if (!cam) return fail(`${box.path} is not a camera: box`);
    const uri = await cam.video();
    if (uri) {
      modify(box, { video: uri });
      commit();
    }
    return uri;
  }
  return pick('camera', 'videos');
}

export async function chooseSound(): Promise<string | null> {
  try {
    const r = await DocumentPicker.getDocumentAsync({ type: 'audio/*', copyToCacheDirectory: true });
    if (r.canceled || !r.assets?.[0]) return fail('Cancelled');
    return r.assets[0].uri;
  } catch {
    return fail('Could not open the files');
  }
}

// record_sound(box) / stop(box): one recorder, kept by <PhoneHost>.
type Recorder = { start(): Promise<boolean>; stop(): Promise<string | null> };
let recorder: Recorder | null = null;
let recording: { box: Ref | null; done: (uri: string | null) => void } | null = null;

export async function recordSound(box?: unknown): Promise<string | null> {
  if (!recorder) return fail('Recording works in an app');
  if (recording) await stopRecording();
  const ok = await recorder.start();
  if (!ok) return fail('Permission refused');
  return new Promise((resolve) => {
    recording = { box: isRef(box) ? box : null, done: resolve };
  });
}

/** stop(memo) / stop(sounds) end a recording. True when one was running. */
export function stopRecording(box?: Ref): Promise<boolean> {
  const r = recording;
  if (!r || !recorder || (box && r.box && r.box.path !== box.path)) return Promise.resolve(false);
  recording = null;
  return recorder.stop().then((uri) => {
    if (uri && r.box) modify(r.box, { audio: uri });
    r.done(uri);
    commit();
    return true;
  });
}

// ── where, battery, buzz, notifications ─────────────────
export async function myLocation(): Promise<Place | null> {
  try {
    const perm = await Location.requestForegroundPermissionsAsync();
    if (!perm.granted) return fail('Permission refused');
    const p = await Location.getCurrentPositionAsync({});
    const out: Place = { latitude: p.coords.latitude, longitude: p.coords.longitude };
    try {
      const [a] = await Location.reverseGeocodeAsync(out as { latitude: number; longitude: number });
      if (a) Object.assign(out, { city: a.city ?? a.subregion ?? null, street: a.street ?? a.name ?? null, country: a.country ?? null });
    } catch {
      // the place's name is extra: the coordinates are enough
    }
    setLastError(null);
    return out;
  } catch {
    return fail('Location is off');
  }
}

export async function battery(): Promise<{ level: number; charging: boolean } | null> {
  try {
    const [level, state] = await Promise.all([Battery.getBatteryLevelAsync(), Battery.getBatteryStateAsync()]);
    if (level < 0) return fail('No battery information');
    return {
      level: Math.round(level * 100),
      charging: state === Battery.BatteryState.CHARGING || state === Battery.BatteryState.FULL,
    };
  } catch {
    return fail('No battery information');
  }
}

export function vibrate(kind?: unknown): void {
  const k = String(kind ?? '').toLowerCase();
  const p = k === 'success' ? Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
    : k === 'error' ? Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error)
      : Haptics.impactAsync(k === 'strong' ? Haptics.ImpactFeedbackStyle.Heavy : Haptics.ImpactFeedbackStyle.Medium);
  p.catch(() => {});
}

let notifyReady: Promise<boolean> | null = null;
function notifications(): Promise<boolean> {
  notifyReady ??= (async () => {
    try {
      Notifications.setNotificationHandler({
        handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
      });
      const p = await Notifications.requestPermissionsAsync();
      return p.granted;
    } catch {
      return false;
    }
  })();
  return notifyReady;
}

/** notify(text) now, or notify(text, seconds) later (even with the app closed). */
export async function notify(text: unknown, seconds?: unknown): Promise<boolean | null> {
  if (Platform.OS === 'web') return fail('Notifications show on a phone');
  if (!(await notifications())) return fail('Permission refused');
  const s = Number(seconds);
  await Notifications.scheduleNotificationAsync({
    content: { title: str(text) },
    trigger: Number.isFinite(s) && s > 0 ? { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: Math.max(1, Math.round(s)) } : null,
  });
  return true;
}

export function cancelNotifications(): void {
  if (Platform.OS !== 'web') Notifications.cancelAllScheduledNotificationsAsync().catch(() => {});
}

// ── shake and tilt ──────────────────────────────────────
type Tilt = { x: number; y: number };
const tiltListeners = new Set<(t: Tilt) => void>();
const shakeListeners = new Set<() => void>();
let sensor: { remove(): void } | null = null;
let lastShake = 0;

function updateSensor(): void {
  const want = tiltListeners.size + shakeListeners.size > 0;
  if (want && !sensor) {
    try {
      Accelerometer.setUpdateInterval(33);
      sensor = Accelerometer.addListener(({ x, y, z }) => {
        for (const l of tiltListeners) l({ x, y });
        const g = Math.sqrt(x * x + y * y + z * z);
        if (g > 2.2 && Date.now() - lastShake > 800) {
          lastShake = Date.now();
          for (const l of [...shakeListeners]) l();
        }
      });
    } catch {
      warnOnce('sensor', 'this device has no motion sensor');
    }
  } else if (!want && sensor) {
    sensor.remove();
    sensor = null;
  }
}

export function onTilt(l: (t: Tilt) => void): () => void {
  tiltListeners.add(l);
  updateSensor();
  return () => { tiltListeners.delete(l); updateSensor(); };
}

export function onShake(l: () => void): () => void {
  shakeListeners.add(l);
  updateSensor();
  return () => { shakeListeners.delete(l); updateSensor(); };
}

// ── forms ───────────────────────────────────────────────
type Focusable = { focus(): void };
/** Inputs, by full path (Box registers each TextInput). */
export const inputs = new Map<string, Focusable>();

export function focus(box: unknown, tries = 10): void {
  if (!isRef(box)) return;
  for (const [full, i] of inputs) {
    if (full === box.path || full.endsWith(`.${box.path}`) || full.split('.').pop() === box.path.split('.').pop()) {
      i.focus();
      return;
    }
  }
  // a field in a popup that was only just made visible appears a moment later
  if (tries > 0) {
    setTimeout(() => focus(box, tries - 1), 50);
    return;
  }
  warnOnce(`focus:${box.path}`, `focus(${box.path}): that container is not an input`);
}

export const closeKeyboard = (): void => Keyboard.dismiss();

// ── sharing and other apps ──────────────────────────────
const isFile = (v: unknown): v is string => typeof v === 'string' && /^(file|content|ph|assets-library):/.test(v);

export async function share(thing: unknown): Promise<boolean | null> {
  try {
    if (isFile(thing) && (await Sharing.isAvailableAsync())) {
      await Sharing.shareAsync(thing);
      return true;
    }
    const text = str(thing);
    const r = await Share.share(/^https?:\/\//.test(text) ? { message: text, url: text } : { message: text });
    return r.action === Share.sharedAction ? true : null;
  } catch {
    return fail('Could not share');
  }
}

export function copy(text: unknown): void {
  Clipboard.setStringAsync(str(text)).catch(() => {});
}

export async function paste(): Promise<string | null> {
  try {
    const t = await Clipboard.getStringAsync();
    return t ? t : null;
  } catch {
    return null;
  }
}

function open(url: string): void {
  Linking.openURL(url).catch(() => warnOnce(`open:${url}`, `could not open "${url}"`));
}

export const dial = (n: unknown): void => open(`tel:${str(n).replace(/[^\d+*#]/g, '')}`);
export const writeSms = (n: unknown, text?: unknown): void =>
  open(`sms:${str(n).replace(/[^\d+]/g, '')}${Platform.OS === 'ios' ? '&' : '?'}body=${encodeURIComponent(str(text))}`);
export const writeEmail = (to: unknown, subject?: unknown, text?: unknown): void =>
  open(`mailto:${encodeURIComponent(str(to))}?subject=${encodeURIComponent(str(subject))}&body=${encodeURIComponent(str(text))}`);

export function openMap(place: unknown): void {
  const p = place as Place | null;
  const q = p && typeof p === 'object' && p.latitude !== undefined ? `${p.latitude},${p.longitude}` : str(p?.address ?? place);
  const url = Platform.OS === 'ios' ? `http://maps.apple.com/?q=${encodeURIComponent(q)}` : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;
  open(url);
}

// links that open the app: config link: "myshop" → myshop://…
let opened: string | null = null;
const linkListeners = new Set<() => void>();
function gotLink(url: string | null): void {
  if (!url) return;
  const m = /^[a-z][\w+.-]*:\/\/(.*)$/i.exec(url);
  const rest = m ? m[1]! : url;
  if (/^expo-development-client|^[\d.]+:\d+\/?$/.test(rest)) return; // the preview's own address
  opened = rest.replace(/^--\//, '');
  for (const l of [...linkListeners]) l();
}
Linking.getInitialURL().then(gotLink).catch(() => {});
Linking.addEventListener('url', (e) => gotLink(e.url));
export const openedLink = (): string | null => opened;
export function onLink(l: () => void): () => void {
  linkListeners.add(l);
  return () => { linkListeners.delete(l); };
}

// ── accessibility, text size, dark mode, language ───────
let reader = false;
let calm = false;
AccessibilityInfo.isScreenReaderEnabled().then((v) => { reader = v; }).catch(() => {});
AccessibilityInfo.isReduceMotionEnabled().then((v) => { calm = v; }).catch(() => {});
AccessibilityInfo.addEventListener('screenReaderChanged', (v) => { reader = v; commit(); });
AccessibilityInfo.addEventListener('reduceMotionChanged', (v) => { calm = v; commit(); });

export const screenReader = (): boolean => reader;
export const reduceMotion = (): boolean => calm;
export const textScale = (): number => PixelRatio.getFontScale();
export const announce = (text: unknown): void => AccessibilityInfo.announceForAccessibility(str(text));

export const darkMode = (): boolean => Appearance.getColorScheme() === 'dark';
const darkListeners = new Set<() => void>();
Appearance.addChangeListener(() => {
  for (const l of [...darkListeners]) l();
  commit();
});
export function onDarkMode(l: () => void): () => void {
  darkListeners.add(l);
  return () => { darkListeners.delete(l); };
}

export function phoneLanguage(): string {
  try {
    return languageWord(Localization.getLocales()[0]?.languageCode ?? 'en');
  } catch {
    return 'english';
  }
}

// ── choose_date() / choose_time(): the phone's own picker ─
type Ask = { mode: 'date' | 'time'; done: (d: ViDate | null) => void };
let asking: ((a: Ask) => void) | null = null;

function choose(mode: 'date' | 'time'): Promise<ViDate | null> {
  if (Platform.OS === 'android') {
    return new Promise((resolve) => {
      DateTimePickerAndroid.open({
        value: new Date(), mode, is24Hour: true,
        onChange: (e, d) => resolve(e.type === 'set' && d ? new ViDate(d.getTime()) : null),
      });
    });
  }
  if (Platform.OS === 'web') return chooseOnWeb(mode);
  return new Promise((resolve) => {
    if (!asking) resolve(null);
    else asking({ mode, done: resolve });
  });
}

/** The web preview: the browser's own date / time field. */
function chooseOnWeb(mode: 'date' | 'time'): Promise<ViDate | null> {
  const doc = (globalThis as { document?: { createElement(t: string): HTMLLike; body: { appendChild(n: unknown): void; removeChild(n: unknown): void } } }).document;
  if (!doc) return Promise.resolve(null);
  return new Promise((resolve) => {
    const input = doc.createElement('input');
    input.type = mode;
    Object.assign(input.style, { position: 'fixed', opacity: '0', top: '50%', left: '50%' });
    doc.body.appendChild(input);
    const finish = (v: ViDate | null) => {
      try { doc.body.removeChild(input); } catch { /* gone already */ }
      resolve(v);
    };
    input.addEventListener('change', () => {
      if (!input.value) return finish(null);
      if (mode === 'date') {
        const [y, m, d] = input.value.split('-').map(Number);
        return finish(new ViDate(new Date(y!, m! - 1, d!).getTime()));
      }
      const [h, min] = input.value.split(':').map(Number);
      const t = new Date();
      t.setHours(h!, min!, 0, 0);
      finish(new ViDate(t.getTime()));
    });
    input.addEventListener('blur', () => setTimeout(() => { if (!input.value) finish(null); }, 300));
    try { input.showPicker?.(); } catch { input.focus(); }
  });
}
interface HTMLLike {
  type: string; value: string; style: object;
  addEventListener(e: string, f: () => void): void;
  showPicker?: () => void; focus(): void;
}

export const chooseDate = (): Promise<ViDate | null> => choose('date');
export const chooseTime = (): Promise<ViDate | null> => choose('time');

// ── <PhoneHost>: the parts that need to live on screen ──
/** Rendered once by ViApp: the recorder and the iPhone date picker. Draws nothing until asked. */
export function PhoneHost(): React.JSX.Element | null {
  const rec = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const recRef = useRef(rec);
  recRef.current = rec;
  useEffect(() => {
    recorder = {
      start: async () => {
        try {
          const p = await requestRecordingPermissionsAsync();
          if (!p.granted) return false;
          await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
          await recRef.current.prepareToRecordAsync();
          recRef.current.record();
          return true;
        } catch {
          return false;
        }
      },
      stop: async () => {
        try {
          await recRef.current.stop();
          await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
          return recRef.current.uri ?? null;
        } catch {
          return null;
        }
      },
    };
    return () => { recorder = null; };
  }, []);

  const [ask, setAsk] = useState<Ask | null>(null);
  const [value, setValue] = useState(new Date());
  useEffect(() => {
    asking = (a) => { setValue(new Date()); setAsk(a); };
    return () => { asking = null; };
  }, []);
  if (!ask || Platform.OS !== 'ios') return null;
  const finish = (v: ViDate | null) => { ask.done(v); setAsk(null); };
  // iPhone: the system picker inside a plain sheet with Cancel / Done (the phone's own controls).
  return (
    <Modal transparent animationType="slide" onRequestClose={() => finish(null)}>
      <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.2)' }}>
        <View style={{ backgroundColor: '#FFFFFF', paddingBottom: 24 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', padding: 12 }}>
            <Pressable onPress={() => finish(null)}><Text style={{ fontSize: 17, color: '#007AFF' }}>Cancel</Text></Pressable>
            <Pressable onPress={() => finish(new ViDate(value.getTime()))}><Text style={{ fontSize: 17, color: '#007AFF', fontWeight: '600' }}>Done</Text></Pressable>
          </View>
          <DateTimePicker value={value} mode={ask.mode} display="spinner" onChange={(_, d) => d && setValue(d)} />
        </View>
      </View>
    </Modal>
  );
}

// ── small storage for the runtime's own notes (on_update, purchases) ─
export const notes = {
  get: (k: string): Promise<string | null> => AsyncStorage.getItem(`vi:${k}`).catch(() => null),
  set: (k: string, v: string): Promise<void> => AsyncStorage.setItem(`vi:${k}`, v).catch(() => {}),
};
