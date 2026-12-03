// Inspect: Vi Studio outlines containers in the phone preview (web only).
//
// Each container's outer element is tagged data-vi="<full path>" data-viname="<name>".
// Messages from Studio ({ source: 'vi-studio', … }):
//   { type: 'highlight', name: string | null, path?: string }  outline every match (null clears)
//   { type: 'inspect', on: boolean }                            hover to outline, click to pick, right-click for the layout menu
//   { type: 'moveMode', on: boolean }                           also press-and-drag to move (turns Inspect on)
// Messages to Studio ({ source: 'vi-app', … }):
//   { type: 'ready' } · { type: 'hover', name, path } · { type: 'inspect', on: false }
//   { type: 'pick', name, path, count, repeated }   count = how many of that container are on screen
//   { type: 'menu', name, path, count, repeated, x, y }   right-click; x/y in the app page's pixels
//   { type: 'move', name, path, target, targetPath, where: 'before' | 'after' | 'inside', repeated, targetRepeated }
//      a container dragged while Inspect is on; Studio turns it into a children-list edit

import { Platform } from 'react-native';
import { onWarn } from './store';

const WEB = Platform.OS === 'web' && typeof document !== 'undefined' && typeof window !== 'undefined';
const EMBEDDED = WEB && window.parent !== window;

/** Props that tag a container's outer element (nothing on phones). */
export function inspectTag(full: string, name: string): { dataSet?: Record<string, string> } {
  return EMBEDDED ? { dataSet: { vi: full, viname: name } } : {};
}

/** Path without repeat_by instance parts: a.b/X0Y1.c → a.b.c */
const plainPath = (full: string) => full.replace(/\/X\d+Y\d+(Z\d+)?/g, '');

let layer: HTMLDivElement | null = null;
let target: { name: string; path?: string } | null = null;
let hovered: HTMLElement | null = null;
let picking = false;
let frame = 0;

/** Tell Vi Studio something (web preview inside Studio only). */
export function postToStudio(msg: Record<string, unknown>): void {
  if (EMBEDDED) post(msg);
}

function post(msg: Record<string, unknown>): void {
  try { window.parent.postMessage({ source: 'vi-app', ...msg }, '*'); } catch { /* ignore */ }
}

function ensureLayer(): HTMLDivElement {
  if (layer && layer.isConnected) return layer;
  layer = document.createElement('div');
  layer.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:2147483647;';
  document.body.appendChild(layer);
  return layer;
}

function matches(): HTMLElement[] {
  if (hovered) return hovered.isConnected ? [hovered] : [];
  if (!target) return [];
  const els = Array.from(document.querySelectorAll<HTMLElement>(`[data-viname="${CSS.escape(target.name)}"]`));
  const path = target.path;
  if (!path || !path.includes('.')) return els;
  return els.filter((el) => {
    const p = plainPath(el.dataset.vi ?? '');
    return p === path || p.endsWith(`.${path}`);
  });
}

function draw(): void {
  frame = 0;
  const els = matches();
  const root = ensureLayer();
  root.replaceChildren();
  els.slice(0, 200).forEach((el, i) => {
    const r = el.getBoundingClientRect();
    const spaces = i === 0 ? drawSpaces(root, el, r) : null;
    const box = document.createElement('div');
    box.style.cssText =
      `position:fixed;left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px;` +
      `outline:2px solid #00b8e6;outline-offset:-1px;background:${spaces ? 'transparent' : 'rgba(0,184,230,0.13)'};border-radius:2px;`;
    root.appendChild(box);
    if (i === 0) {
      const label = document.createElement('div');
      const name = el.dataset.viname ?? '';
      label.textContent = `${name}  ${Math.round(r.width)} × ${Math.round(r.height)}`;
      if (spaces) label.append(...spaces);
      const above = r.top > 22;
      label.style.cssText =
        `position:fixed;left:${Math.max(2, r.left)}px;top:${above ? r.top - 20 : r.bottom + 2}px;` +
        'font:600 11px/18px ui-monospace,Consolas,monospace;color:#fff;background:#0090b8;padding:0 6px;' +
        'border-radius:3px;white-space:nowrap;box-shadow:0 1px 4px rgba(0,0,0,.3);';
      root.appendChild(label);
    }
  });
  // Keep following layout changes (re-renders, scrolling) while something is outlined.
  if (els.length || picking) schedule();
}

// ── Space, coloured like a browser's box model: space_around (orange), space_inside (green),
// space_between (purple bands between the children), the content (blue) ──
const AROUND = 'rgba(246,166,80,0.45)';
const INSIDE = 'rgba(120,200,110,0.45)';
const BETWEEN = 'rgba(176,110,255,0.42)';
const CONTENT = 'rgba(0,184,230,0.16)';

const px = (v: string) => parseFloat(v) || 0;
const edges = (cs: CSSStyleDeclaration, kind: 'margin' | 'padding') =>
  [px(cs[`${kind}Top`]), px(cs[`${kind}Right`]), px(cs[`${kind}Bottom`]), px(cs[`${kind}Left`])] as const;

function band(root: HTMLElement, l: number, t: number, w: number, h: number, bg: string): void {
  if (w <= 0.5 || h <= 0.5) return;
  const d = document.createElement('div');
  d.style.cssText = `position:fixed;left:${l}px;top:${t}px;width:${w}px;height:${h}px;background:${bg};`;
  root.appendChild(d);
}

/** Frame `el` (bounding box r) with four bands of colour `bg`, `e` = [top, right, bottom, left] thick. */
function ring(root: HTMLElement, r: { left: number; top: number; width: number; height: number }, e: readonly number[], bg: string): void {
  const [t, rt, b, l] = e;
  band(root, r.left, r.top, r.width, t, bg);
  band(root, r.left, r.top + r.height - b, r.width, b, bg);
  band(root, r.left, r.top + t, l, r.height - t - b, bg);
  band(root, r.left + r.width - rt, r.top + t, rt, r.height - t - b, bg);
}

/** [top, right, bottom, left] the way Vi writes it: "top 8, bottom 16, left right 8". */
function sides(v: readonly number[]): string {
  const names = ['top', 'right', 'bottom', 'left'];
  const groups = new Map<number, string[]>();
  v.forEach((x, i) => groups.set(Math.round(x), [...(groups.get(Math.round(x)) ?? []), names[i]!]));
  return [...groups].map(([x, ns]) => `${ns.join(' ')} ${x}`).join(', ');
}

/** Draws the spaces of the picked container; returns the legend for its label (null: nothing to show). */
function drawSpaces(root: HTMLElement, el: HTMLElement, r: DOMRect): HTMLElement[] | null {
  const cs = getComputedStyle(el);
  const m = edges(cs, 'margin');
  const p = edges(cs, 'padding');
  // the outside: a ring just outside the container
  ring(root, { left: r.left - m[3], top: r.top - m[0], width: r.width + m[1] + m[3], height: r.height + m[0] + m[2] }, m, AROUND);
  ring(root, r, p, INSIDE);
  const c = { left: r.left + p[3], top: r.top + p[0], width: r.width - p[1] - p[3], height: r.height - p[0] - p[2] };
  band(root, c.left, c.top, c.width, c.height, CONTENT);
  // the gaps between the children
  const row = cs.flexDirection.startsWith('row');
  const gap = px(row ? cs.columnGap : cs.rowGap);
  if (gap > 0) {
    const kids = Array.from(el.children)
      .map((k) => k.getBoundingClientRect())
      .filter((k) => k.width > 0 && k.height > 0)
      .sort((a, b) => (row ? a.left - b.left : a.top - b.top));
    for (let i = 1; i < kids.length; i++) {
      const a = kids[i - 1]!, b = kids[i]!;
      if (row) band(root, a.right, c.top, b.left - a.right, c.height, BETWEEN);
      else band(root, c.left, a.bottom, c.width, b.top - a.bottom, BETWEEN);
    }
  }
  const legend: HTMLElement[] = [];
  const chip = (colour: string, text: string, value: readonly number[] | number) => {
    const vals = typeof value === 'number' ? [value] : value;
    if (!vals.some((v) => v > 0)) return;
    const same = vals.every((v) => v === vals[0]);
    const s = document.createElement('span');
    s.style.cssText = 'margin-left:8px;display:inline-flex;align-items:center;gap:4px;';
    const dot = document.createElement('i');
    dot.style.cssText = `display:inline-block;width:9px;height:9px;border-radius:2px;background:${colour.replace(/[\d.]+\)$/, '1)')};`;
    s.append(dot, `${text} ${same ? Math.round(vals[0]!) : sides(vals)}`);
    legend.push(s);
  };
  chip(INSIDE, 'inside', p);
  chip(AROUND, 'around', m);
  chip(BETWEEN, 'between', gap);
  return legend;
}

function schedule(): void {
  if (!frame) frame = requestAnimationFrame(draw);
}

function clear(): void {
  target = null;
  hovered = null;
  if (layer) layer.replaceChildren();
}

const tagged = (e: Event): HTMLElement | null =>
  e.target instanceof Element ? (e.target.closest('[data-vi]') as HTMLElement | null) : null;

function onMove(e: PointerEvent): void {
  if (press) {
    onDragMove(e);
    if (drag) return;
  }
  const el = tagged(e);
  if (el === hovered) return;
  hovered = el;
  if (el) post({ type: 'hover', name: el.dataset.viname, path: plainPath(el.dataset.vi ?? '') });
  schedule();
}

function onPick(e: MouseEvent): void {
  e.preventDefault();
  e.stopPropagation();
  if (suppressClick) {
    suppressClick = false;
    return;
  }
  // A press that wandered off (a drag with Move off) isn't a click on whatever is under it now.
  if (downAt && Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) > 6) return;
  const el = tagged(e);
  if (el) {
    const name = el.dataset.viname ?? '';
    const count = document.querySelectorAll(`[data-viname="${CSS.escape(name)}"]`).length;
    post({ type: 'pick', name, path: plainPath(el.dataset.vi ?? ''), count, repeated: isRepeat(el) });
  }
  // Inspect stays on until Studio's toggle (or Esc) turns it off.
}

/** Right-click: Studio shows the layout menu for this container at (x, y) of the app's page. */
function onMenu(e: MouseEvent): void {
  e.preventDefault();
  e.stopPropagation();
  const el = tagged(e);
  if (!el) return;
  const name = el.dataset.viname ?? '';
  const count = document.querySelectorAll(`[data-viname="${CSS.escape(name)}"]`).length;
  hovered = el;
  schedule();
  post({ type: 'menu', name, path: plainPath(el.dataset.vi ?? ''), count, repeated: isRepeat(el), x: e.clientX, y: e.clientY });
}

// ── Move mode (a separate toggle): press a container, drag, drop next to or inside another ──
// Pointer events, not mouse events: blocking pointerdown (so the app's own buttons don't react)
// makes the browser skip mousedown/mousemove/mouseup, which is why an earlier mouse-based
// version never started a drag.
type Drop = { target: HTMLElement; where: 'before' | 'after' | 'inside' };
let moving = false;
let downAt: { x: number; y: number } | null = null;
let press: { el: HTMLElement; x: number; y: number } | null = null;
let drag: { el: HTMLElement; drop: Drop | null } | null = null;
let suppressClick = false;

/** Made by a repeat_by (its path has an /XnYn part)? */
const isRepeat = (el: HTMLElement) => (el.dataset.vi ?? '').includes('/');

const parentTagged = (el: HTMLElement): HTMLElement | null =>
  (el.parentElement?.closest('[data-vi]') as HTMLElement | null) ?? null;

/** Does the list `el` sits in run left-to-right? */
function inRow(el: HTMLElement): boolean {
  const box = el.parentElement;
  return box ? getComputedStyle(box).flexDirection.startsWith('row') : false;
}

function dropAt(x: number, y: number, dragged: HTMLElement): Drop | null {
  for (const node of document.elementsFromPoint(x, y)) {
    if (layer && layer.contains(node)) continue;
    const t = node.closest('[data-vi]') as HTMLElement | null;
    if (!t || t === dragged || dragged.contains(t)) continue;
    const hasParent = !!parentTagged(t);
    const r = t.getBoundingClientRect();
    const row = hasParent && inRow(t);
    const size = row ? r.width : r.height;
    const pos = row ? x - r.left : y - r.top;
    const edge = Math.min(size * 0.28, 22);
    // Near an edge (and t sits in a list): next to it. Otherwise: inside it.
    if (hasParent && pos < edge) return { target: t, where: 'before' };
    if (hasParent && pos > size - edge) return { target: t, where: 'after' };
    return { target: t, where: 'inside' };
  }
  return null;
}

function drawDrag(x: number, y: number): void {
  if (!drag) return;
  const root = ensureLayer();
  root.replaceChildren();
  const add = (css: string, text?: string) => {
    const d = document.createElement('div');
    d.style.cssText = 'position:fixed;pointer-events:none;' + css;
    if (text) d.textContent = text;
    root.appendChild(d);
  };
  const from = drag.el.getBoundingClientRect();
  add(`left:${from.left}px;top:${from.top}px;width:${from.width}px;height:${from.height}px;outline:2px dashed #00b8e6;background:rgba(0,184,230,0.08);`);
  const d = drag.drop;
  if (d) {
    const r = d.target.getBoundingClientRect();
    if (d.where === 'inside') {
      add(`left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px;outline:2px solid #22c55e;background:rgba(34,197,94,0.14);`);
    } else if (inRow(d.target)) {
      add(`left:${(d.where === 'before' ? r.left : r.right) - 2}px;top:${r.top}px;width:4px;height:${r.height}px;background:#22c55e;border-radius:2px;`);
    } else {
      add(`left:${r.left}px;top:${(d.where === 'before' ? r.top : r.bottom) - 2}px;width:${r.width}px;height:4px;background:#22c55e;border-radius:2px;`);
    }
  }
  const where = d ? `  →  ${d.where === 'inside' ? 'into' : d.where} ${d.target.dataset.viname}` : '';
  add(
    `left:${x + 12}px;top:${y + 12}px;font:600 11px/18px ui-monospace,Consolas,monospace;color:#fff;background:#0090b8;padding:0 6px;border-radius:3px;white-space:nowrap;`,
    `${drag.el.dataset.viname}${where}`,
  );
}

function onDown(e: PointerEvent): void {
  e.preventDefault();
  e.stopPropagation();
  suppressClick = false;
  downAt = { x: e.clientX, y: e.clientY };
  const el = tagged(e);
  press = moving && el && e.button === 0 ? { el, x: e.clientX, y: e.clientY } : null;
}

function onDragMove(e: PointerEvent): void {
  if (!press) return;
  if (!drag) {
    if (Math.hypot(e.clientX - press.x, e.clientY - press.y) < 6) return;
    if (!parentTagged(press.el)) return; // the screen itself has nowhere to go
    drag = { el: press.el, drop: null };
    hovered = null;
    document.body.style.cursor = 'grabbing';
  }
  drag.drop = dropAt(e.clientX, e.clientY, drag.el);
  drawDrag(e.clientX, e.clientY);
}

function endDrag(): void {
  press = null;
  drag = null;
  suppressClick = true;
  document.body.style.cursor = moving ? 'grab' : 'crosshair';
  if (layer) layer.replaceChildren();
  schedule();
}

function onUp(e: PointerEvent): void {
  e.preventDefault();
  e.stopPropagation();
  const d = drag;
  if (!d) {
    press = null;
    return;
  }
  endDrag();
  if (!d.drop) return;
  post({
    type: 'move',
    name: d.el.dataset.viname,
    path: plainPath(d.el.dataset.vi ?? ''),
    target: d.drop.target.dataset.viname,
    targetPath: plainPath(d.drop.target.dataset.vi ?? ''),
    where: d.drop.where,
    repeated: isRepeat(d.el),
    targetRepeated: isRepeat(d.drop.target),
  });
}

function onKey(e: KeyboardEvent): void {
  if (e.key !== 'Escape') return;
  if (drag) {
    endDrag(); // Esc during a drag cancels only the drag
    return;
  }
  setPicking(false);
}

function block(e: Event): void {
  e.preventDefault();
  e.stopPropagation();
}

function setPicking(on: boolean): void {
  if (on === picking) return;
  picking = on;
  const opts = { capture: true } as const;
  if (on) {
    document.addEventListener('pointermove', onMove, opts);
    document.addEventListener('click', onPick, opts);
    document.addEventListener('contextmenu', onMenu, opts);
    document.addEventListener('pointerdown', onDown, opts);
    document.addEventListener('pointerup', onUp, opts);
    for (const t of ['mousedown', 'mouseup', 'touchstart', 'touchend', 'dragstart']) document.addEventListener(t, block, opts);
    document.addEventListener('keydown', onKey, opts);
    document.body.style.cursor = moving ? 'grab' : 'crosshair';
  } else {
    document.removeEventListener('pointermove', onMove, opts);
    document.removeEventListener('click', onPick, opts);
    document.removeEventListener('contextmenu', onMenu, opts);
    document.removeEventListener('pointerdown', onDown, opts);
    document.removeEventListener('pointerup', onUp, opts);
    for (const t of ['mousedown', 'mouseup', 'touchstart', 'touchend', 'dragstart']) document.removeEventListener(t, block, opts);
    press = null;
    drag = null;
    moving = false;
    document.removeEventListener('keydown', onKey, opts);
    document.body.style.cursor = '';
    hovered = null;
    post({ type: 'inspect', on: false });
  }
  schedule();
}

let started = false;

/** Called once by <ViApp>. Does nothing on phones or outside Vi Studio. */
export function startInspector(): void {
  if (!EMBEDDED || started) return;
  started = true;
  // the app's warnings (unknown words, tap areas too small…) show in Studio's Output panel
  onWarn((message) => post({ type: 'warn', message }));
  window.addEventListener('message', (e: MessageEvent) => {
    const d = e.data as { source?: string; type?: string; name?: string | null; path?: string; on?: boolean } | null;
    if (!d || d.source !== 'vi-studio') return;
    if (d.type === 'highlight') {
      if (!d.name) clear();
      else target = { name: d.name, path: d.path };
      hovered = null;
      schedule();
    } else if (d.type === 'inspect') {
      setPicking(!!d.on);
    } else if (d.type === 'moveMode') {
      // Move mode needs Inspect's hover outline, so it turns it on too.
      moving = !!d.on;
      if (moving) setPicking(true);
      if (picking) document.body.style.cursor = moving ? 'grab' : 'crosshair';
      if (!moving && drag) endDrag();
    }
  });
  post({ type: 'ready' });
}

/** Safe-area insets Vi Studio's phone frame asks for (?vi_insets=top,right,bottom,left), web only. */
export function frameInsets(): { top: number; right: number; bottom: number; left: number } | null {
  if (!WEB) return null;
  try {
    const raw = new URLSearchParams(window.location.search).get('vi_insets');
    if (!raw) return null;
    const [top, right, bottom, left] = raw.split(',').map((x) => Math.max(0, Number(x) || 0));
    return { top: top ?? 0, right: right ?? 0, bottom: bottom ?? 0, left: left ?? 0 };
  } catch {
    return null;
  }
}
