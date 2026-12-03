// Popups (piece 21) and pages (piece 22).
//
// `layer: top` draws a container above the whole screen: Box hands its element to the overlay, which
// ViApp draws over everything. `appear:` animates a container in and out when `visible` changes.
// `arrange: pages` shows one child at a time; go_to(page) switches that area, go_back() returns.

import React, { createContext, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Animated, Easing, Platform, StyleSheet, View, useWindowDimensions } from 'react-native';
import { commit, warnOnce } from './store';

const native = Platform.OS !== 'web';

// ── the overlay (layer: top) ────────────────────────────
const layers = new Map<string, { node: React.ReactNode; order: number }>();
let order = 0;
let layerVersion = 0;
const layerListeners = new Set<() => void>();
const bump = () => {
  layerVersion++;
  for (const l of [...layerListeners]) l();
};

export function setLayer(full: string, node: React.ReactNode): void {
  const had = layers.get(full);
  layers.set(full, { node, order: had?.order ?? ++order });
  // a parent re-render hands in a new element: draw it on the next frame, not during this render
  queue();
}

export function clearLayer(full: string): void {
  if (layers.delete(full)) queue();
}

let queued = false;
function queue(): void {
  if (queued) return;
  queued = true;
  Promise.resolve().then(() => {
    queued = false;
    bump();
  });
}

/** Drawn by ViApp over the whole screen; it lets touches through where no popup is. */
export function OverlayHost(): React.JSX.Element {
  useSyncExternalStore(
    (l) => { layerListeners.add(l); return () => { layerListeners.delete(l); }; },
    () => layerVersion, () => layerVersion,
  );
  const list = [...layers.entries()].sort((a, b) => a[1].order - b[1].order);
  return (
    <View pointerEvents="box-none" style={StyleSheet.absoluteFill}>
      {list.map(([k, v]) => <React.Fragment key={k}>{v.node}</React.Fragment>)}
    </View>
  );
}

/** The frame a top-layer container is laid out in: the whole window. */
export function useWindowFrame(): { w: number; h: number } {
  const { width, height } = useWindowDimensions();
  return { w: width, h: height };
}

// ── appear: how a container comes in and goes out ───────
const APPEAR = ['fade', 'slide_up', 'slide_down', 'slide_left', 'slide_right', 'grow', 'none'];
type AnimStyle = Record<string, unknown> | null;

/**
 * appear: for a container whose `visible` changes. Returns whether to draw it (it stays drawn while
 * it goes out) and the animated style for its own view.
 */
export function useAppear(show: boolean, how: unknown, size: { w: number; h: number }): { drawn: boolean; style: AnimStyle } {
  const word = how === undefined ? 'none' : String(how).toLowerCase();
  if (!APPEAR.includes(word)) warnOnce(`appear:${word}`, `appear: unknown word "${word}" (use ${APPEAR.join(', ')})`);
  const v = useRef(new Animated.Value(show ? 1 : 0)).current;
  const [drawn, setDrawn] = useState(show);
  useEffect(() => {
    if (show) setDrawn(true);
    if (word === 'none') {
      v.setValue(show ? 1 : 0);
      if (!show) setDrawn(false);
      return;
    }
    Animated.timing(v, { toValue: show ? 1 : 0, duration: 250, easing: Easing.out(Easing.cubic), useNativeDriver: native })
      .start(({ finished }) => { if (finished && !show) setDrawn(false); });
  }, [show, word, v]);
  if (how === undefined) return { drawn: show, style: null };
  const move = (axis: 'translateX' | 'translateY', from: number) => ({ transform: [{ [axis]: v.interpolate({ inputRange: [0, 1], outputRange: [from, 0] }) }] });
  const style: AnimStyle =
    word === 'fade' ? { opacity: v }
      : word === 'slide_up' ? move('translateY', size.h)
        : word === 'slide_down' ? move('translateY', -size.h)
          : word === 'slide_left' ? move('translateX', size.w)
            : word === 'slide_right' ? move('translateX', -size.w)
              : word === 'grow' ? { opacity: v, transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.85, 1] }) }] }
                : null;
  return { drawn: drawn || show, style };
}

// ── pages ───────────────────────────────────────────────
export interface PagesHost {
  full: string;
  /** Child names in the order they first drew; the first shows until go_to(page). */
  seen: string[];
  current: string | null;
  how: string;
  version: number;
}
export const PagesCtx = createContext<PagesHost | null>(null);

const hosts = new Map<string, PagesHost>();
type Step = { kind: 'page'; host: PagesHost; from: string | null } | { kind: 'screen' };
const history: Step[] = [];

export function pagesHost(full: string): PagesHost {
  let h = hosts.get(full);
  if (!h) hosts.set(full, (h = { full, seen: [], current: null, how: 'none', version: 0 }));
  return h;
}

export const showing = (h: PagesHost): string | null => h.current ?? h.seen[0] ?? null;

/** A page child draws itself: is it the one showing? */
export function pageVisible(h: PagesHost, name: string): boolean {
  if (!h.seen.includes(name)) h.seen.push(name);
  return showing(h) === name;
}

/** go_to(page, fade): switch the area that holds this page. */
export function goToPage(page: string, how?: unknown): void {
  const host = [...hosts.values()].find((h) => h.seen.includes(page)) ?? [...hosts.values()][0];
  if (!host) {
    warnOnce(`page:${page}`, `go_to(${page}): no container with arrange: pages holds "${page}"`);
    return;
  }
  const from = showing(host);
  if (from === page) return;
  history.push({ kind: 'page', host, from });
  host.current = page;
  host.how = String(how ?? 'none').toLowerCase();
  host.version++;
  commit();
}

export const screenPushed = (): void => { history.push({ kind: 'screen' }); };

/** go_back(): the previous page or screen, in the order visited. False: go back a screen. */
export function backPage(): boolean {
  const last = history.pop();
  if (!last || last.kind === 'screen') return false;
  last.host.current = last.from;
  last.host.how = 'none';
  last.host.version++;
  commit();
  return true;
}

/** A page that just became the one showing slides or fades in the way go_to asked. */
export function usePageIn(how: string, version: number, width: number): AnimStyle {
  const v = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (how === 'none' || version === 0) return;
    v.setValue(0);
    Animated.timing(v, { toValue: 1, duration: 260, easing: Easing.out(Easing.cubic), useNativeDriver: native }).start();
  }, [version, how, v]);
  if (how === 'fade') return { opacity: v };
  if (how === 'slide') return { transform: [{ translateX: v.interpolate({ inputRange: [0, 1], outputRange: [width, 0] }) }] };
  return null;
}
