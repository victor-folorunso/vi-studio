// Colours: named colours, Material-style shades (blue[600]) and rgb().

import { colorOf } from '../look';
import { warnOnce } from '../store';
import { COLOR_ALIASES, COLOR_PALETTE, COLOR_SHADES } from './palette';

const EXTRA: Record<string, string> = { transparent: 'transparent', none: 'transparent' };

const HEX = /^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
const FUNC = /^(rgba?|hsla?)\(\s*[-\d.%\s,/]+\)$/i;

const palette = (name: string) => {
  const key = name.trim().toLowerCase();
  return COLOR_PALETTE[COLOR_ALIASES[key] ?? key];
};

/** Material-style shade, e.g. shade('blue', 600). Unknown colours fall back to gray, odd levels to the nearest one. */
export function shade(color: string, level: number): string {
  let pal = palette(String(color));
  if (!pal) {
    warnOnce(`shade:${color}`, `unknown colour "${color}" in ${color}[${level}], using gray`);
    pal = COLOR_PALETTE.gray;
  }
  const n = Number(level);
  if (pal[n]) return pal[n];
  const levels = COLOR_SHADES.filter((l) => pal[l]);
  if (levels.length > 1) warnOnce(`level:${level}`, `shade level ${level} is not one of ${COLOR_SHADES.join(', ')}; using the nearest`);
  const best = Number.isFinite(n) ? levels.reduce((a, b) => (Math.abs(b - n) < Math.abs(a - n) ? b : a)) : 500;
  return pal[best] ?? pal[500];
}

const clamp255 = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.round(Math.min(255, Math.max(0, n))) : 0;
};

export function rgb(r: number, g: number, b: number, a?: number): string {
  if (a !== undefined) {
    const alpha = Math.min(1, Math.max(0, Number(a) || 0));
    return `rgba(${clamp255(r)}, ${clamp255(g)}, ${clamp255(b)}, ${alpha})`;
  }
  return `rgb(${clamp255(r)}, ${clamp255(g)}, ${clamp255(b)})`;
}

/** Turn any Vi colour value into a React Native colour string, or undefined (with a warning). */
export function toColor(value: unknown): string | undefined {
  if (value === undefined || value === null || value === '') return undefined;
  if (typeof value === 'string') {
    const s = value.trim();
    if (HEX.test(s) || FUNC.test(s)) return s;
    const pal = palette(s);
    if (pal) return pal[500];
    if (EXTRA[s.toLowerCase()]) return EXTRA[s.toLowerCase()];
    // a colour from the theme in use (themes: light: background: white)
    const themed = colorOf(s);
    if (themed !== undefined && themed !== value) return toColor(themed);
  }
  warnOnce(`color:${String(value)}`, `"${String(value)}" is not a colour; ignoring it`);
  return undefined;
}
