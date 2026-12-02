// Vi icon names → Ionicons (@expo/vector-icons) glyph names: Apple-style line icons.
// The Vi names are the ICONS list of compiler/src/vocab.ts (keep in step).

import { warnOnce } from './store';

const ICONS: Record<string, string> = {
  plus: 'add', add: 'add', trash: 'trash-outline', delete: 'trash-outline',
  check_circle: 'checkmark-circle', circle_outline: 'ellipse-outline', close: 'close',
  settings: 'settings-outline', home: 'home-outline', back: 'chevron-back', forward: 'chevron-forward',
  arrow_back: 'arrow-back', arrow_forward: 'arrow-forward', search: 'search', menu: 'menu',
  star: 'star', heart: 'heart', share: 'share-outline', edit: 'create-outline', camera: 'camera-outline',
  image: 'image-outline', info: 'information-circle-outline', warning: 'warning-outline', error: 'alert-circle-outline', check: 'checkmark',
  refresh: 'refresh', send: 'send', lock: 'lock-closed-outline', person: 'person-outline', notification: 'notifications-outline',
};

export const ICON_NAMES = Object.keys(ICONS);

/** Ionicons name for a Vi icon name. Unknown names warn and show a circle. */
export function iconName(v: unknown): string {
  const key = String(v ?? '').trim().toLowerCase().replace(/-/g, '_');
  const name = ICONS[key];
  if (name) return name;
  warnOnce(`icon:${key}`, `unknown icon "${String(v)}"; showing a circle. Known icons: ${ICON_NAMES.join(', ')}`);
  return 'ellipse';
}
