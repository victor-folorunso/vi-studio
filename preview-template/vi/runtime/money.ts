// In-app purchases and ads (piece 28): the web preview's version (money.native.ts is the phone's).
//
// In the preview, purchases act as if they succeeded and ads show nothing; a phone build uses the
// stores and AdMob. owns() remembers what was "bought" in the preview until the page reloads.

import React from 'react';
import { setLastError } from './net';

const owned = new Set<string>();
const name = (p: unknown) => String(p ?? '');

export async function buy(product: unknown): Promise<true | null> {
  owned.add(name(product));
  setLastError(null);
  return true;
}
export const owns = (product: unknown): boolean => owned.has(name(product));
export const priceOf = (_product: unknown): string => '';
export async function restorePurchases(): Promise<boolean> {
  return true;
}
export function setProducts(_list: unknown): void {}

export async function showAd(_unit?: unknown): Promise<boolean | null> {
  setLastError('Ads show in a phone build');
  return null;
}
export async function watchAd(_unit?: unknown): Promise<boolean | null> {
  setLastError('Ads show in a phone build');
  return null;
}
export async function askAdConsent(): Promise<boolean> {
  return true;
}

/** `ad: banner`: nothing in the web preview. */
export function AdBanner(_props: { unit?: string }): React.JSX.Element | null {
  return null;
}
