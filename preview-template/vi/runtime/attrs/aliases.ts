// The 2027 attribute names (docs/REDESIGN.md) → the keys the layout and Box code read.
// Pure (no react-native import) so it can be unit-tested.
//
// normalize() turns the names people write into internal keys (text → text_content,
// size → width / height, …). The internal keys are an implementation detail, never written in Vi.

import { warnOnce } from '../store';
import type { Attrs } from '../types';
import { toColor } from './colors';
import { keywords, num } from './layout';

const SIDES = ['top', 'right', 'bottom', 'left'] as const;

/**
 * `16` | `[16, { top: 32 }]` | `{ 'left right': 20, 'top bottom': 8 }` → [top, right, bottom, left].
 * A plain number sets every side; side words then override theirs.
 */
export function sides(v: unknown, what: string): [number, number, number, number] | undefined {
  if (v === undefined || v === null) return undefined;
  const out: [number, number, number, number] = [0, 0, 0, 0];
  const parts = Array.isArray(v) ? v : [v];
  for (const p of parts) {
    if (p && typeof p === 'object') {
      for (const [k, raw] of Object.entries(p as Record<string, unknown>)) {
        const n = num(raw, what) ?? 0;
        for (const word of k.split(/[\s,]+/)) {
          const i = SIDES.indexOf(word as (typeof SIDES)[number]);
          if (i >= 0) out[i] = n;
          else warnOnce(`sides:${what}:${word}`, `${what}: "${word}" is not a side (top, bottom, left, right)`);
        }
      }
    } else {
      const n = num(p, what) ?? 0;
      out.fill(n);
    }
  }
  return out;
}

/** `arrange: row, center, spread, scroll` → direction, spot words, spread / even, scroll. */
export function parseArrange(v: unknown): { dir?: 'row' | 'column'; spot: string[]; spread?: 'spread' | 'even'; scroll: boolean; pages: boolean } {
  const out = { dir: undefined as 'row' | 'column' | undefined, spot: [] as string[], spread: undefined as 'spread' | 'even' | undefined, scroll: false, pages: false };
  for (const k of keywords(v)) {
    if (k === 'pages') out.pages = true;
    else if (k === 'row') out.dir = 'row';
    else if (k === 'column') out.dir = 'column';
    else if (k === 'spread' || k === 'even') out.spread = k;
    else if (k === 'scroll' || k === 'scrolls') out.scroll = true;
    else if (['top', 'bottom', 'left', 'right', 'center'].includes(k)) out.spot.push(k);
    else if (k === 'centre') out.spot.push('center');
    else warnOnce(`arrange:${k}`, `arrange: unknown word "${k}" (use row, column, top, bottom, left, right, center, spread, even, scroll, pages)`);
  }
  return out;
}

const WEIGHT_WORDS = new Set(['thin', 'light', 'normal', 'regular', 'medium', 'semibold', 'bold', 'heavy', 'italic', 'underline', 'strikethrough', 'line_through']);

/** `text_style: 28, bold, white, "Georgia"` → { size, font words, color, family }. */
export function parseTextStyle(v: unknown): { size?: number; font: string[]; color?: unknown; family?: string } {
  const out: { size?: number; font: string[]; color?: unknown; family?: string } = { font: [] };
  const parts = Array.isArray(v) ? v : [v];
  for (const p of parts) {
    if (p === undefined || p === null) continue;
    if (typeof p === 'number') { out.size = p; continue; }
    const s = String(p).trim();
    const k = s.toLowerCase();
    if (/^\d+(\.\d+)?$/.test(k)) out.size = Number(k);
    else if (WEIGHT_WORDS.has(k)) out.font.push(k === 'heavy' ? 'black' : k);
    else if (typeof p !== 'string' || toColor(p)) out.color = p; // rgb(…) values are objects / strings with a colour
    else if (s) out.family = s;
  }
  return out;
}

/** 1:1 renames: written name → internal key. */
const PAIRS: Array<[string, string]> = [
  ['text', 'text_content'],
  ['visible', 'visibility'],
  ['on_tap', 'on_click'],
  ['on_hold', 'on_long_press'],
  ['audio', 'audio_content'],
  ['video', 'video_content'],
];

/**
 * Add the internal keys for the names written in `a`, so the rest of the runtime reads one
 * set of keys. Returns a new object.
 */
export function normalize(a: Attrs): Attrs {
  const o: Attrs = { ...a };
  for (const [n, old] of PAIRS) {
    if (n in a) o[old] = a[n];
  }

  // size: w, h → width (out of the parent's width) and height out of the parent's HEIGHT;
  // one number → a square (height out of the parent's width, as before).
  if (a.size !== undefined) {
    const s = a.size;
    if (Array.isArray(s)) {
      o.width = s[0];
      if (s.length > 1) o._size_h = s[1];
    } else {
      o.width = s;
      o.height = s;
    }
  }

  if (a.space_inside !== undefined) {
    const e = sides(a.space_inside, 'space_inside');
    if (e) SIDES.forEach((k, i) => { o[`self_padding_${k}`] = e[i]; });
  }
  if (a.space_between !== undefined) o.children_padding = a.space_between;
  if (a.space_around !== undefined) o.margin = sides(a.space_around, 'space_around');

  if (a.arrange !== undefined) {
    const r = parseArrange(a.arrange);
    if (r.dir) o.children_direction = r.dir;
    if (r.spot.length) o.align_children = r.spot;
    if (r.spread) o._spread = r.spread;
    if (r.scroll) o.scrollable = true;
    if (r.pages) o._pages = true;
  }
  if (a.place !== undefined) {
    const p = a.place;
    const anchor = placeAnchor(p);
    if (anchor) o._anchor = anchor;
    else if (isLocation(p)) o._pin = p; // inside a map: a pin at that location
    // place: bottom right (words) or place: 50, 10 (a point out of 100)
    else o.position = Array.isArray(p) && p.some((x) => typeof x === 'string' && !/^-?\d/.test(x)) ? p.join(' ') : p;
  }

  if (a.text_style !== undefined) {
    const t = parseTextStyle(a.text_style);
    const font = [...t.font, ...(t.family ? [t.family] : [])];
    if (font.length) o.text_font = font;
    if (t.size !== undefined) o.text_font_size = t.size;
    if (t.color !== undefined) o.text_color = t.color;
  }

  if (a.image !== undefined) {
    const parts = Array.isArray(a.image) ? a.image : [a.image];
    o.background_image = parts[0];
    o._image_fit = 'contain';
    for (const w of parts.slice(1).map((x) => String(x).toLowerCase())) {
      if (w === 'fill' || w === 'cover') o._image_fit = 'cover';
      else if (w === 'fit' || w === 'contain') o._image_fit = 'contain';
      else if (w === 'blurred' || w === 'blur') o.background_image_blur = 0.6;
      else warnOnce(`image:${w}`, `image: unknown word "${w}" (use fit, fill or blurred)`);
    }
  }

  if (a.shape === 'rounded') o.shape = 'sqircle';

  // kinds of container
  if (a.button !== undefined && a.button !== false) {
    o.type = 'button';
    if (a.button !== true && o.text_content === undefined) o.text_content = a.button;
  }
  if (a.input !== undefined && a.input !== false) {
    o.type = 'input';
    if (a.input !== true) o.placeholder = a.input;
  }
  if (a.search !== undefined && a.search !== false) {
    o.type = 'search_bar';
    if (a.search !== true) o.placeholder = a.search;
  }
  if (a.link !== undefined && a.link !== false) {
    o.type = 'link';
    o._url = a.link;
    if (o.text_content === undefined) o.text_content = a.link;
  }
  if (a.icon !== undefined && a.type === undefined && o.type === undefined) o.type = 'icon';
  if (a.camera !== undefined && a.camera !== false) {
    o.type = 'camera';
    o._camera = a.camera === true ? 'back' : String(a.camera).toLowerCase();
  }
  if (a.map !== undefined && a.map !== false) o.type = 'map';
  if (a.ad !== undefined && a.ad !== false) {
    o.type = 'ad';
    // ad: banner, or ad: banner, "ca-app-pub-…/…" (the real ad unit for a published app)
    const parts = Array.isArray(a.ad) ? a.ad : [a.ad];
    const unit = parts.find((x) => typeof x === 'string' && x.startsWith('ca-app-pub-'));
    if (unit) o._ad_unit = unit;
  }
  if (a.slider !== undefined && a.slider !== false) {
    o.type = 'slider';
    o._range = sliderRange(a.slider);
  }

  if (a.outline !== undefined) {
    const parts = Array.isArray(a.outline) ? a.outline : [a.outline];
    let width = 1, color: unknown = '#000000';
    for (const p of parts) {
      if (typeof p === 'number') width = p;
      else if (typeof p === 'string' && /^\d+(\.\d+)?$/.test(p)) width = Number(p);
      else if (p !== undefined && p !== null) color = p;
    }
    o._outline = { width, color };
  }
  return o;
}

/** `place: below title` / `above x` / `left of x` / `right of x` → the side and the container's name. */
export function placeAnchor(p: unknown): { side: string; target: string } | null {
  const words = (Array.isArray(p) ? p : [p]).flatMap((x) => (typeof x === 'string' ? x.split(/\s+/) : [x]));
  const side = typeof words[0] === 'string' ? words[0].toLowerCase() : '';
  if ((side === 'below' || side === 'above') && words.length === 2) return { side, target: refName(words[1]) };
  if ((side === 'left' || side === 'right') && words.length === 3 && String(words[1]).toLowerCase() === 'of') {
    return { side, target: refName(words[2]) };
  }
  return null;
}

function refName(x: unknown): string {
  if (x && typeof x === 'object' && 'key' in x) return String((x as { key: unknown }).key);
  return String(x ?? '');
}

function isLocation(p: unknown): boolean {
  return !!p && typeof p === 'object' && !Array.isArray(p)
    && (typeof (p as { latitude?: unknown }).latitude === 'number' || typeof (p as { address?: unknown }).address === 'string');
}

/** `slider: 0 to 100` (the compiler gives [0, 100]) → [low, high]. */
export function sliderRange(v: unknown): [number, number] {
  const parts = (Array.isArray(v) ? v : String(v).split(/\s+to\s+|[\s,]+/)).map((x) => Number(x)).filter((n) => Number.isFinite(n));
  if (parts.length >= 2) return [Math.min(parts[0]!, parts[1]!), Math.max(parts[0]!, parts[1]!)];
  warnOnce(`slider:${String(v)}`, `slider: write the lowest and highest numbers, like slider: 0 to 100`);
  return [0, 100];
}

/** Keys the runtime adds itself (never "unknown attribute"). */
export const INTERNAL_KEYS = [
  '_size_h', '_spread', '_image_fit', '_url', '_outline', '_pages', '_anchor', '_pin', '_camera', '_ad_unit', '_range',
  // filled by Vi and read by the code
  'page', 'tapped', 'center',
];

/** The attribute names people write, for the unknown-attribute check. */
export const NEW_KEYS = [
  'text', 'visible', 'on_tap', 'on_hold', 'audio', 'video', 'size', 'space_inside', 'space_between', 'space_around',
  'arrange', 'place', 'text_style', 'image', 'button', 'input', 'search', 'link', 'outline', 'shadow', 'see_through',
  'flip', 'tilt', 'animate', 'on_change', 'on_submit', 'repeat', 'color', 'shape', 'icon', 'children', 'on_touch',
  'loop', 'volume',
  'camera', 'on_scan', 'on_receive', 'on_shake', 'move', 'speed', 'gravity', 'solid', 'bounces', 'stay_inside',
  'on_leave', 'starts_at', 'on_key', 'frames', 'frame_time', 'layer', 'appear', 'on_back', 'on_open', 'expects',
  'limit', 'slider', 'value', 'map', 'zoom', 'ad', 'spoken', 'on_dark_mode', 'on_link', 'on_update',
];
