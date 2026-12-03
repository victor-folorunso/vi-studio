// Sizing, shape, alignment, position and spacing → React Native style.
// Pure (no react-native import) so it can be unit-tested.

import { warnOnce } from '../store';
import type { Attrs } from '../types';
import { toColor } from './colors';

export type Style = Record<string, unknown>;

/** What a container knows about the area its children are laid out in. */
export interface Frame {
  w?: number;      // inner width in dp, when known
  h?: number;      // inner height in dp, when known
  fixedH: boolean; // height is definite (children may flex / centre vertically)
  row: boolean;    // children are laid out left → right
  screen?: boolean; // a whole screen: its container fills it unless it sets its own size
  gap?: number;     // the parent's space_between (also the gap between the cells of a repeat grid)
  spread?: string;  // the parent's arrange spread: 'spread' | 'even' (grids spread their cells too)
}

/** The largest corner radius of a sqircle (a 30 x 30 button gets about 7, a big card 28). */
export const SQIRCLE_MAX_RADIUS = 28;

export const ROOT_FRAME: Frame = { fixedH: true, row: false };

// ── values ──────────────────────────────────────────────
export function num(v: unknown, what: string): number | undefined {
  if (v === undefined || v === null || v === '') return undefined;
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN;
  if (Number.isFinite(n)) return n;
  warnOnce(`num:${what}:${String(v)}`, `${what}: "${String(v)}" is not a number; ignoring it`);
  return undefined;
}

/** Keywords from 'center', ['bottom', 'right'], 'bottom, right'. 'centre'/'middle' → 'center'. */
export function keywords(v: unknown): string[] {
  const list = Array.isArray(v) ? v : typeof v === 'string' ? v.split(/[\s,]+/) : [];
  return list
    .map((k) => String(k).trim().toLowerCase())
    .filter(Boolean)
    .map((k) => (k === 'centre' || k === 'middle' ? 'center' : k));
}

type Dim = { kind: 'auto' } | { kind: 'max' } | { kind: 'num'; px?: number; pct: string };

export function dim(v: unknown, parentPx: number | undefined, what: string): Dim {
  if (v === undefined || v === null || v === 'auto') return { kind: 'auto' };
  if (v === 'max') return { kind: 'max' };
  const n = num(v, what);
  if (n === undefined || n < 0) {
    if (n !== undefined) warnOnce(`neg:${what}`, `${what} cannot be negative`);
    return { kind: 'auto' };
  }
  return { kind: 'num', px: parentPx !== undefined ? (parentPx * n) / 100 : undefined, pct: `${n}%` };
}

/** margin: 10 | [v, h] | [t, h, b] | [t, r, b, l] → [top, right, bottom, left] in dp. */
export function edges(v: unknown, what: string): [number, number, number, number] | undefined {
  if (v === undefined || v === null) return undefined;
  const list = (Array.isArray(v) ? v : [v]).map((x) => num(x, what) ?? 0);
  switch (list.length) {
    case 1: return [list[0], list[0], list[0], list[0]];
    case 2: return [list[0], list[1], list[0], list[1]];
    case 3: return [list[0], list[1], list[2], list[1]];
    case 4: return [list[0], list[1], list[2], list[3]];
  }
  warnOnce(`edges:${what}`, `${what} takes 1, 2 or 4 numbers`);
  return undefined;
}

// ── alignment ───────────────────────────────────────────
export interface Align { h?: 'left' | 'center' | 'right'; v?: 'top' | 'center' | 'bottom'; corner: boolean }

export function parseAlign(v: unknown, what: string): Align | undefined {
  const ks = keywords(v);
  if (!ks.length) return undefined;
  const a: Align = { corner: ks.length > 1 };
  for (const k of ks) {
    if (k === 'left' || k === 'right') a.h = k;
    else if (k === 'top' || k === 'bottom') a.v = k;
    else if (k !== 'center') warnOnce(`align:${what}:${k}`, `${what}: unknown keyword "${k}"`);
  }
  if (ks.includes('center')) {
    if (ks.length === 1) { a.h = 'center'; a.v = 'center'; }
    else { a.h ??= 'center'; a.v ??= 'center'; }
  }
  return a;
}

const FLEX = { left: 'flex-start', top: 'flex-start', center: 'center', right: 'flex-end', bottom: 'flex-end' } as const;

/** align_children → justifyContent / alignItems (+ textAlign for the container's own text). */
export function childAlign(v: unknown, row: boolean): { style: Style; textAlign?: 'left' | 'center' | 'right' } {
  const a = parseAlign(v, 'align_children');
  const style: Style = { alignItems: 'flex-start' };
  if (!a) return { style };
  const main = row ? a.h : a.v, cross = row ? a.v : a.h;
  if (main) style.justifyContent = FLEX[main];
  if (cross) style.alignItems = FLEX[cross];
  return { style, textAlign: a.h };
}

/**
 * align_self / position for a container inside `frame`.
 * - one keyword: in-flow (cross axis via alignSelf, main axis via auto margins when the parent has room)
 * - two keywords (bottom, right): pinned to that corner as an overlay, like the legacy Stack layout
 */
export function selfAlign(v: unknown, frame: Frame, size: { w?: number; h?: number }): Style {
  const a = parseAlign(v, 'align_self');
  if (!a) return {};
  if (a.corner && frame.fixedH) return pin(a, frame, size);
  const s: Style = {};
  const [cross, main] = frame.row ? [a.v, a.h] : [a.h, a.v];
  if (cross) s.alignSelf = FLEX[cross];
  const canFlexMain = frame.row || frame.fixedH;
  if (main && canFlexMain) {
    const [start, end] = frame.row ? ['marginLeft', 'marginRight'] : ['marginTop', 'marginBottom'];
    if (main !== 'left' && main !== 'top') s[start] = 'auto';
    if (main !== 'right' && main !== 'bottom') s[end] = 'auto';
  }
  return s;
}

function pin(a: Align, frame: Frame, size: { w?: number; h?: number }): Style {
  const s: Style = { position: 'absolute' };
  const centre = (outer?: number, inner?: number) => (outer !== undefined && inner !== undefined ? (outer - inner) / 2 : undefined);
  if (a.v === 'top') s.top = 0;
  else if (a.v === 'bottom') s.bottom = 0;
  else s.top = centre(frame.h, size.h) ?? 0;
  if (a.h === 'left') s.left = 0;
  else if (a.h === 'right') s.right = 0;
  else s.left = centre(frame.w, size.w) ?? 0;
  return s;
}

/** position: keyword | [x, y] | [x, y, z]: places the container's centre at x%, y% of the parent. */
export function position(v: unknown, frame: Frame, size: { w?: number; h?: number }): Style {
  if (v === undefined || v === null) return {};
  if (typeof v === 'string') {
    const a = parseAlign(v, 'position');
    return a ? pin({ ...a, corner: true }, frame, size) : {};
  }
  if (!Array.isArray(v) || v.length < 2) {
    warnOnce('position:bad', 'position must be a keyword or [x, y]');
    return {};
  }
  if (v.length > 2) warnOnce('position:3d', '3D positions are not supported yet; using x and y');
  const x = num(v[0], 'position') ?? 0, y = num(v[1], 'position') ?? 0;
  const at = (pct: number, outer?: number, inner = 0) => (outer !== undefined ? (outer * pct) / 100 - inner / 2 : `${pct}%`);
  return { position: 'absolute', left: at(x, frame.w, size.w), top: at(y, frame.h, size.h) };
}

// ── the box ─────────────────────────────────────────────
export interface BoxLayout {
  style: Style;          // outer style of the container
  inner: Style;          // padding / gap / alignment for its children
  textAlign?: 'left' | 'center' | 'right';
  px: { w?: number; h?: number }; // own size in dp when computable without measuring
  pad: [number, number, number, number];
  fixedH: boolean;       // own height is definite
  row: boolean;          // children run left → right
}

/**
 * `block`: the container holds other containers (or scrolls / is an input). Without a width it then
 * fills the parent's width like a block; a leaf (text, icon) without a width fits its content.
 */
export function boxLayout(a: Attrs, frame: Frame, measured?: { w: number; h: number }, block = false): BoxLayout {
  const style: Style = {};
  // Both numbers are % of the parent's WIDTH, so equal numbers make a square (30 x 30, a 15 x 15 circle),
  // as in the legacy generator (which used % of the screen width for both).
  const W0 = dim(a.width, frame.w, 'width');
  const W: Dim = W0.kind === 'auto' && block && !frame.row ? { kind: 'max' } : W0;
  // `size: w, h` gives the height out of the parent's HEIGHT; old `height` is out of its width.
  const H = a._size_h !== undefined ? dim(a._size_h, frame.h, 'size') : dim(a.height, frame.w, 'height');
  const scroll = a.scrollable === true;
  const margin = edges(a.margin, 'margin') ?? [0, 0, 0, 0];

  // sizes
  const px: { w?: number; h?: number } = {};
  const axis = (d: Dim, key: 'width' | 'height', main: boolean, parentPx: number | undefined, m: number) => {
    if (d.kind === 'num') {
      style[key] = d.px ?? d.pct;
      px[key === 'width' ? 'w' : 'h'] = d.px;
    } else if (d.kind === 'max') {
      if (main && (frame.row || frame.fixedH)) Object.assign(style, { flexGrow: 1, flexShrink: 1, flexBasis: 0 });
      else if (parentPx !== undefined) { style[key] = Math.max(0, parentPx - m); px[key === 'width' ? 'w' : 'h'] = style[key] as number; }
      else style.alignSelf = 'stretch';
    } else if (main && scroll && !frame.row && frame.fixedH) {
      Object.assign(style, { flexGrow: 1, flexShrink: 1, flexBasis: 0 }); // a scroll area fills the free space
    }
  };
  axis(W, 'width', frame.row, frame.w, margin[1] + margin[3]);
  axis(H, 'height', !frame.row, frame.h, margin[0] + margin[2]);
  if (frame.w !== undefined && W.kind !== 'max') style.maxWidth = frame.w;

  // shape
  const shape = a.shape ?? 'square';
  const sw = px.w ?? measured?.w, sh = px.h ?? measured?.h;
  const short = sw !== undefined && sh !== undefined ? Math.min(sw, sh) : sw ?? sh;
  if (shape === 'circle') {
    if (px.w !== undefined && px.h !== undefined) {
      style.width = style.height = px.w = px.h = Math.min(px.w, px.h);
    } else if (W.kind === 'num' || H.kind === 'num') {
      style.aspectRatio = 1;
      if (W.kind === 'num') delete style.height; else delete style.width;
    }
    style.borderRadius = short !== undefined ? short / 2 : 9999;
  } else if (shape === 'sqircle') {
    // about a fifth of the shorter side, but big cards stay calm: never rounder than 28
    style.borderRadius = short !== undefined ? Math.min(SQIRCLE_MAX_RADIUS, Math.round(short * 0.22)) : 12;
  } else if (shape === 'cube') {
    warnOnce('shape:cube', 'shape: cube (3D) is not supported yet; drawing a square');
  } else if (shape !== 'square') {
    warnOnce(`shape:${String(shape)}`, `unknown shape "${String(shape)}"; using square`);
  }

  if (a.background_image !== undefined && shape !== 'square') style.overflow = 'hidden'; // clip the image to the shape

  // colour (for type: icon, color is the icon's colour, not the background)
  if (a.type !== 'icon') {
    const bg = toColor(a.color);
    if (bg) style.backgroundColor = bg;
  }

  // margin, alignment, position
  if (a.margin !== undefined) Object.assign(style, { marginTop: margin[0], marginRight: margin[1], marginBottom: margin[2], marginLeft: margin[3] });
  const own = { w: px.w ?? measured?.w, h: px.h ?? measured?.h };
  Object.assign(style, selfAlign(a.align_self, frame, own));
  Object.assign(style, position(a.position, frame, own));

  // children area: self_padding_* (from space_inside)
  const side = (k: string) => num(a[k], k) ?? 0;
  const pad = [side('self_padding_top'), side('self_padding_right'), side('self_padding_bottom'), side('self_padding_left')] as [number, number, number, number];
  const row = a.children_direction === 'row';
  const { style: alignStyle, textAlign } = childAlign(a.align_children, row);
  if (a._spread === 'spread') alignStyle.justifyContent = 'space-between';
  else if (a._spread === 'even') alignStyle.justifyContent = 'space-evenly';
  const inner: Style = {
    flexDirection: row ? 'row' : 'column',
    ...alignStyle,
    paddingTop: pad[0], paddingRight: pad[1], paddingBottom: pad[2], paddingLeft: pad[3],
  };
  const gap = num(a.children_padding, 'children_padding');
  if (gap !== undefined) inner.gap = gap;

  Object.assign(style, looks(a));

  const fixedH = !scroll && (H.kind === 'num' || (H.kind === 'max' && (frame.fixedH || frame.h !== undefined)));
  return { style, inner, textAlign, px, pad, fixedH, row };
}

/** shadow, see_through, flip, tilt → style. */
export function looks(a: Attrs): Style {
  const s: Style = {};
  if (a.shadow === true || a.shadow === 'true') {
    Object.assign(s, { shadowColor: '#000000', shadowOpacity: 0.18, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 4 });
  }
  const see = num(a.see_through, 'see_through');
  if (see !== undefined) s.opacity = Math.min(1, Math.max(0, 1 - see / 100));
  const flip = num(a.flip, 'flip'), tilt = num(a.tilt, 'tilt');
  if (flip !== undefined || tilt !== undefined) {
    const t: Style[] = [{ perspective: 800 }];
    if (flip !== undefined) t.push({ rotateY: `${flip}deg` });
    if (tilt !== undefined) t.push({ rotateX: `${tilt}deg` });
    s.transform = t;
    s.backfaceVisibility = 'visible';
  }
  return s;
}
