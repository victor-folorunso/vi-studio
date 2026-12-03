// Bluetooth on a phone (piece 17), with react-native-ble-plx. Needs a phone build (not Expo Go).
//
// connect(lamp, "ESP32-Lamp") finds a nearby device by name and links it to the box. Text goes both
// ways through the first characteristic that can be written / that notifies (the common serial-style
// setup of hobby boards). What the device sends becomes lamp.text and lamp's on_receive runs.

import { PermissionsAndroid, Platform } from 'react-native';
import { run } from './Box';
import { setLastError } from './net';
import { isRef, modify, ref as refOf } from './refs';
import { commit } from './store';
import type { Ref } from './types';

/* eslint-disable @typescript-eslint/no-explicit-any, @typescript-eslint/no-require-imports */
let manager: any = null;
function ble(): any | null {
  if (manager) return manager;
  try {
    const { BleManager } = require('react-native-ble-plx');
    manager = new BleManager();
    return manager;
  } catch {
    return null;
  }
}

interface Link { device: any; service: string; write: string | null; box: Ref }
const links = new Map<string, Link>();

// base64 for text, without Buffer
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
function toB64(s: string): string {
  const bytes = Array.from(unescape(encodeURIComponent(s)), (c) => c.charCodeAt(0));
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const [a, b = 0, c = 0] = [bytes[i]!, bytes[i + 1], bytes[i + 2]];
    const n = (a << 16) | (b << 8) | c;
    out += B64[(n >> 18) & 63]! + B64[(n >> 12) & 63]! + (i + 1 < bytes.length ? B64[(n >> 6) & 63]! : '=') + (i + 2 < bytes.length ? B64[n & 63]! : '=');
  }
  return out;
}
function fromB64(s: string): string {
  const clean = s.replace(/[^A-Za-z0-9+/]/g, '');
  let bin = '';
  for (let i = 0; i < clean.length; i += 4) {
    const n = (B64.indexOf(clean[i]!) << 18) | (B64.indexOf(clean[i + 1] ?? 'A') << 12) | (B64.indexOf(clean[i + 2] ?? 'A') << 6) | B64.indexOf(clean[i + 3] ?? 'A');
    bin += String.fromCharCode((n >> 16) & 255);
    if (clean[i + 2]) bin += String.fromCharCode((n >> 8) & 255);
    if (clean[i + 3]) bin += String.fromCharCode(n & 255);
  }
  try { return decodeURIComponent(escape(bin)); } catch { return bin; }
}

async function permitted(): Promise<boolean> {
  if (Platform.OS !== 'android') return true;
  const P = PermissionsAndroid.PERMISSIONS;
  const want = Number(Platform.Version) >= 31 ? [P.BLUETOOTH_SCAN, P.BLUETOOTH_CONNECT] : [P.ACCESS_FINE_LOCATION];
  const r = await PermissionsAndroid.requestMultiple(want);
  return want.every((p) => r[p] === PermissionsAndroid.RESULTS.GRANTED);
}

export async function connect(box: unknown, name: unknown): Promise<true | null> {
  if (!isRef(box)) {
    setLastError('connect() needs a box first: connect(lamp, "name")');
    return null;
  }
  const m = ble();
  if (!m) {
    setLastError('Bluetooth needs a phone build');
    return null;
  }
  if (!(await permitted())) {
    setLastError('Permission refused');
    return null;
  }
  const wanted = String(name ?? '');
  const device: any = await new Promise((resolve) => {
    const stop = setTimeout(() => { m.stopDeviceScan(); resolve(null); }, 15000);
    m.startDeviceScan(null, null, (err: any, d: any) => {
      if (err) { clearTimeout(stop); m.stopDeviceScan(); resolve(null); return; }
      if (d && (d.name === wanted || d.localName === wanted)) { clearTimeout(stop); m.stopDeviceScan(); resolve(d); }
    });
  });
  if (!device) {
    setLastError(`No device called "${wanted}" nearby`);
    return null;
  }
  try {
    const d = await device.connect();
    await d.discoverAllServicesAndCharacteristics();
    let link: Link | null = null;
    for (const s of await d.services()) {
      for (const c of await s.characteristics()) {
        if (!link && (c.isWritableWithResponse || c.isWritableWithoutResponse)) link = { device: d, service: s.uuid, write: c.uuid, box };
        if (c.isNotifiable || c.isIndicatable) {
          c.monitor((e: any, ch: any) => {
            if (e || !ch?.value) return;
            modify(box, { text: fromB64(ch.value) });
            const own = refOf(box.path).get('on_receive');
            run(own, 'on_receive');
            commit();
          });
        }
      }
    }
    links.set(box.path, link ?? { device: d, service: '', write: null, box });
    setLastError(null);
    return true;
  } catch (e: any) {
    setLastError(e?.message ?? 'Could not connect');
    return null;
  }
}

export async function sendToBox(box: unknown, data: unknown): Promise<true | null> {
  const l = isRef(box) ? links.get(box.path) : undefined;
  if (!l || !l.write) {
    setLastError('connect() the box first');
    return null;
  }
  try {
    await l.device.writeCharacteristicWithResponseForService(l.service, l.write, toB64(String(data ?? '')));
    return true;
  } catch (e: any) {
    setLastError(e?.message ?? 'Could not send');
    return null;
  }
}
