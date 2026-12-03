// In-app purchases (expo-iap) and ads (react-native-google-mobile-ads) on a phone (piece 28).
//
// Both need a phone build: Expo Go has neither module. They are loaded only when first used, so the
// rest of the app works in Expo Go; there, purchases act as if they succeeded and ads show nothing.
// While developing (__DEV__) ads are always Google's test ads: real ads during development get AdMob
// accounts banned.

import React from 'react';
import { setLastError } from './net';
import { notes } from './phone';
import { warnOnce } from './store';

/* eslint-disable @typescript-eslint/no-explicit-any, @typescript-eslint/no-require-imports */
function load(name: 'iap' | 'ads'): any | null {
  try {
    return name === 'iap' ? require('expo-iap') : require('react-native-google-mobile-ads');
  } catch {
    return null;
  }
}

// ── purchases ───────────────────────────────────────────
let products: string[] = [];
const owned = new Set<string>();
const prices = new Map<string, string>();
let iapReady: Promise<any | null> | null = null;

notes.get('owned').then((s) => { for (const p of JSON.parse(s ?? '[]') as string[]) owned.add(p); }).catch(() => {});
const remember = () => notes.set('owned', JSON.stringify([...owned]));

/** config: products: remove_ads, coins_100 */
export function setProducts(list: unknown): void {
  products = (Array.isArray(list) ? list : list ? [list] : []).map(String);
  void iap();
}

function iap(): Promise<any | null> {
  iapReady ??= (async () => {
    const m = load('iap');
    if (!m) return null;
    try {
      await m.initConnection();
      if (products.length) {
        const found: any[] = [
          ...((await m.fetchProducts({ skus: products, type: 'in-app' }).catch(() => [])) ?? []),
          ...((await m.fetchProducts({ skus: products, type: 'subs' }).catch(() => [])) ?? []),
        ];
        for (const p of found) prices.set(String(p.id ?? p.productId), String(p.displayPrice ?? p.localizedPrice ?? ''));
      }
      const had: any[] = (await m.getAvailablePurchases().catch(() => [])) ?? [];
      for (const p of had) owned.add(String(p.productId ?? p.id));
      void remember();
      return m;
    } catch {
      return null;
    }
  })();
  return iapReady;
}

export async function buy(product: unknown): Promise<true | null> {
  const id = String(product ?? '');
  if (products.length && !products.includes(id)) warnOnce(`buy:${id}`, `buy(${id}): add ${id} to config: products:`);
  const m = await iap();
  if (!m) {
    // Expo Go / the preview: act as if it succeeded
    owned.add(id);
    setLastError(null);
    return true;
  }
  return new Promise((resolve) => {
    const done = (v: true | null, err?: string) => {
      ok.remove?.();
      bad.remove?.();
      setLastError(err ?? null);
      resolve(v);
    };
    const ok = m.purchaseUpdatedListener(async (p: any) => {
      if (String(p.productId ?? p.id) !== id) return;
      owned.add(id);
      void remember();
      try {
        await m.finishTransaction({ purchase: p, isConsumable: !/^(remove|pro|premium|no_ads|unlock)/.test(id) });
      } catch { /* finished later by the store */ }
      done(true);
    });
    const bad = m.purchaseErrorListener((e: any) => done(null, e?.message ?? 'Purchase failed'));
    m.requestPurchase({ request: { apple: { sku: id }, google: { skus: [id] } }, type: 'in-app' }).catch((e: any) => done(null, e?.message ?? 'Purchase failed'));
  });
}

export const owns = (product: unknown): boolean => owned.has(String(product ?? ''));
export const priceOf = (product: unknown): string => prices.get(String(product ?? '')) ?? '';

export async function restorePurchases(): Promise<boolean> {
  const m = await iap();
  if (!m) return true;
  try {
    await m.restorePurchases?.();
    const had: any[] = (await m.getAvailablePurchases()) ?? [];
    for (const p of had) owned.add(String(p.productId ?? p.id));
    void remember();
    return true;
  } catch (e: any) {
    setLastError(e?.message ?? 'Could not restore');
    return false;
  }
}

// ── ads ─────────────────────────────────────────────────
let adsReady: Promise<any | null> | null = null;
function ads(): Promise<any | null> {
  adsReady ??= (async () => {
    const m = load('ads');
    if (!m) return null;
    try {
      await m.default().initialize();
      return m;
    } catch {
      return null;
    }
  })();
  return adsReady;
}

const unitOf = (m: any, kind: 'BANNER' | 'INTERSTITIAL' | 'REWARDED', unit: unknown): string =>
  __DEV__ || !unit ? m.TestIds[kind] : String(unit);

/** show_ad(): a full-screen ad. */
export async function showAd(unit?: unknown): Promise<boolean | null> {
  const m = await ads();
  if (!m) {
    setLastError('Ads need a phone build');
    return null;
  }
  const ad = m.InterstitialAd.createForAdRequest(unitOf(m, 'INTERSTITIAL', unit));
  return new Promise((resolve) => {
    const offs: Array<() => void> = [];
    const end = (v: boolean | null) => { offs.forEach((f) => f()); resolve(v); };
    offs.push(ad.addAdEventListener(m.AdEventType.LOADED, () => ad.show()));
    offs.push(ad.addAdEventListener(m.AdEventType.CLOSED, () => end(true)));
    offs.push(ad.addAdEventListener(m.AdEventType.ERROR, (e: any) => { setLastError(e?.message ?? 'No ad'); end(null); }));
    ad.load();
  });
}

/** watch_ad(): a rewarded ad → true only when watched to the end. */
export async function watchAd(unit?: unknown): Promise<boolean | null> {
  const m = await ads();
  if (!m) {
    setLastError('Ads need a phone build');
    return null;
  }
  const ad = m.RewardedAd.createForAdRequest(unitOf(m, 'REWARDED', unit));
  return new Promise((resolve) => {
    let earned = false;
    const offs: Array<() => void> = [];
    const end = (v: boolean | null) => { offs.forEach((f) => f()); resolve(v); };
    offs.push(ad.addAdEventListener(m.RewardedAdEventType.LOADED, () => ad.show()));
    offs.push(ad.addAdEventListener(m.RewardedAdEventType.EARNED_REWARD, () => { earned = true; }));
    offs.push(ad.addAdEventListener(m.AdEventType.CLOSED, () => end(earned)));
    offs.push(ad.addAdEventListener(m.AdEventType.ERROR, (e: any) => { setLastError(e?.message ?? 'No ad'); end(null); }));
    ad.load();
  });
}

/** ask_ad_consent(): Google's privacy question (needed in Europe), only when the code calls it. */
export async function askAdConsent(): Promise<boolean> {
  const m = load('ads');
  if (!m?.AdsConsent) return true;
  try {
    const info = await m.AdsConsent.gatherConsent();
    return !!info?.canRequestAds;
  } catch {
    return false;
  }
}

/** `ad: banner`: Google's banner, sized by the container. Nothing in Expo Go. */
export function AdBanner({ unit }: { unit?: string }): React.JSX.Element | null {
  const m = load('ads');
  if (!m?.BannerAd) return null;
  void ads();
  return React.createElement(m.BannerAd, { unitId: unitOf(m, 'BANNER', unit), size: m.BannerAdSize.ANCHORED_ADAPTIVE_BANNER });
}
