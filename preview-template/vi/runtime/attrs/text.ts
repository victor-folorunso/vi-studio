// Text styling: text_font / text_font_size / text_color (normalize() makes them from text_style).

import { warnOnce } from '../store';
import type { Attrs } from '../types';
import { toColor } from './colors';
import { num, type Style } from './layout';

const WEIGHTS: Record<string, string> = {
  thin: '100', light: '300', normal: 'normal', regular: 'normal', medium: '500', semibold: '600', bold: 'bold', black: '900',
};

/** Apply a font value: 'bold', 'italic', ['bold', 'italic'], 'underline', '16' (size) or a font family. */
function applyFont(out: Style, v: unknown): void {
  if (v === undefined || v === null) return;
  const parts = Array.isArray(v) ? v : String(v).split(/[\s,]+/).filter(Boolean);
  for (const raw of parts) {
    const p = String(raw).trim();
    const k = p.toLowerCase();
    if (WEIGHTS[k]) { out.fontWeight = WEIGHTS[k]; if (k === 'normal' || k === 'regular') out.fontStyle = 'normal'; }
    else if (k === 'italic') out.fontStyle = 'italic';
    else if (k === 'underline') out.textDecorationLine = 'underline';
    else if (k === 'strikethrough' || k === 'line_through') out.textDecorationLine = 'line-through';
    else if (/^\d+(\.\d+)?$/.test(k)) out.fontSize = Number(k);
    else if (p) out.fontFamily = p;
  }
}

function applySize(out: Style, v: unknown, what: string): void {
  const n = num(v, what);
  if (n === undefined) return;
  if (n > 0) out.fontSize = n;
  else warnOnce(`fontsize:${n}`, `${what} must be greater than 0`);
}

function applyColor(out: Style, v: unknown): void {
  const c = toColor(v);
  if (c) out.color = c;
}

/** Own text style of a container (without inheritance). */
export function textStyle(a: Attrs): Style {
  const out: Style = {};
  applyFont(out, a.text_font);
  applySize(out, a.text_font_size, 'text_font_size');
  applyColor(out, a.text_color);
  return out;
}

/** Text styles that children inherit from their parents. */
export function inheritable(s: Style): Style {
  const out: Style = {};
  for (const k of ['color', 'fontSize', 'fontWeight', 'fontStyle', 'fontFamily'] as const) if (s[k] !== undefined) out[k] = s[k];
  return out;
}
