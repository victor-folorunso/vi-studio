// The `vi` object that generated code calls: viCore plus the React Native parts.

import { Linking } from 'react-native';
import { viCore } from './core';
import { warnOnce } from './store';
import { play } from './media';

// ── navigation (ViApp installs the navigator) ───────────
type Navigator = { push(screen: string): void; pop(): void };
let navigator: Navigator | null = null;
export const setNavigator = (n: Navigator | null) => { navigator = n; };

function goTo(screen: string): void {
  const name = typeof screen === 'function' ? (screen as { name: string }).name.toLowerCase() : String(screen);
  if (navigator) navigator.push(name);
  else warnOnce('nav', 'go_to() was called before the app started');
}

export function visit(url: string): void {
  Linking.openURL(String(url)).catch(() => warnOnce(`visit:${url}`, `could not open "${url}"`));
}

export const vi = {
  ...viCore,
  visit,
  goTo,
  play,
  goBack: () => navigator?.pop(),
};
