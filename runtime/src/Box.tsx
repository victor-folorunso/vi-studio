// <Box>: one Vi container (or a repeat grid of them; the compiler passes `repeat: n` as repeat_by).

import { Ionicons } from '@expo/vector-icons';
import Slider from '@react-native-community/slider';
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  Animated, BackHandler, Dimensions, Easing, Image, LayoutAnimation, PanResponder, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View,
  type GestureResponderHandlers, type ImageSourcePropType, type KeyboardTypeOptions, type LayoutChangeEvent, type PanResponderInstance,
} from 'react-native';
import { toColor } from './attrs/colors';
import { EdgeCtx, markEdges, useReportEdges } from './edges';
import { boxLayout, num, ROOT_FRAME, selfAlign, type Frame, type Style } from './attrs/layout';
import { INTERNAL_KEYS, NEW_KEYS, normalize } from './attrs/aliases';
import { inheritable, textStyle } from './attrs/text';
import { range, str } from './builtins';
import { iconName } from './icons';
import { instanceName, joinPath, modify, overridesFor, ref, register, unregister, type Entry } from './refs';
import { commit, flush, warnOnce } from './store';
import type { Attrs, Ctx } from './types';
import { visit } from './vi';
import { inspectTag } from './inspect';
import { clearRules, newBody, setBodyNode, setRules } from './collide';
import { AudioContent, mediaSource, mediaVolume, VideoContent } from './media';
import { appConfig } from './look';
import { checkTapArea } from './a11y';
import { isPaused } from './builtins';
import { addFx, addKeys, addMover, isMoving, moveChanged, newMover, registerThing, setGameRunner, setModify, type Mover } from './game';
import { clearLayer, pagesHost, PagesCtx, pageVisible, setLayer, useAppear, usePageIn, useWindowFrame } from './layers';
import { inputs, onDarkMode, onLink, onShake } from './phone';
import { isNewVersion } from './storage';
import { CameraBox } from './CameraBox';
import { MapBox, Pin } from './MapBox';
import { MapCtx } from './mapShared';
import { AdBanner } from './money';

const APressable = Animated.createAnimatedComponent(Pressable);
const AScroll = Animated.ScrollView;
/** Text grows with the phone's larger-text setting only when config says text_size: follow_phone. */
const followPhone = (): boolean => String(appConfig().text_size ?? '').toLowerCase() === 'follow_phone';
const KEYBOARD: Record<string, KeyboardTypeOptions> = { email: 'email-address', number: 'numeric', phone: 'phone-pad' };

/** Animated pieces (appear, page in, movement, shake) joined onto a container's own style. */
function animate(base: Style, pieces: Array<Record<string, unknown> | null>): { style: Style; animated: boolean } {
  const ps = pieces.filter((x): x is Record<string, unknown> => !!x);
  if (!ps.length) return { style: base, animated: false };
  const transform = [...ps.flatMap((x) => (x.transform as unknown[] | undefined) ?? []), ...((base.transform as unknown[] | undefined) ?? [])];
  let opacity: unknown = base.opacity;
  for (const x of ps) if (x.opacity !== undefined) opacity = opacity === undefined ? x.opacity : Animated.multiply(x.opacity as Animated.Value, opacity as number);
  return { style: { ...base, ...(transform.length ? { transform } : {}), ...(opacity !== undefined ? { opacity } : {}) } as Style, animated: true };
}

export const PathCtx = createContext<string | null>(null);
export const FrameCtx = createContext<Frame>(ROOT_FRAME);
/** Default text: iOS body text, 17pt black in the system font (San Francisco on Apple devices). */
export const BASE_TEXT: Style = {
  fontSize: 17,
  color: '#000000',
  ...(Platform.OS === 'web' ? { fontFamily: '-apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif' } : {}),
};
/** Web: no focus ring around text fields (iOS has none). */
const WEB_INPUT: Style = Platform.OS === 'web' ? ({ outlineStyle: 'none' } as Style) : {};
const TextCtx = createContext<Style>(BASE_TEXT);

type Children = React.ReactNode | ((ctx: Ctx) => React.ReactNode);
export interface BoxProps { name: string; attrs: (ctx: Ctx) => Attrs; children?: Children }

/** Written names, the keys normalize() adds, and the ones the compiler writes itself. */
const KNOWN = new Set(
  ('visibility width height position background_image background_image_blur text_content text_font text_font_size ' +
   'text_color align_self align_children self_padding_top self_padding_bottom self_padding_left self_padding_right ' +
   'children_padding scrollable type placeholder margin on_click on_long_press children_direction audio_content video_content ' +
   'repeat_by on_collide on_swipe_left on_swipe_right on_swipe_up on_swipe_down').split(' ').concat(NEW_KEYS, INTERNAL_KEYS),
);
const TYPES = new Set(['button', 'link', 'input', 'icon', 'search_bar', 'slider', 'camera', 'map', 'ad']);

const errText = (e: unknown) => (e instanceof Error ? e.message : String(e));

// ── events ──────────────────────────────────────────────
/** Run a Vi action, then commit (again when an async action settles). Never throws. */
export function run(fn: unknown, what: string): void {
  if (fn === undefined || fn === null) return;
  if (typeof fn !== 'function') {
    warnOnce(`handler:${what}`, `${what} must be an action like do_something()`);
    return;
  }
  try {
    const r = fn();
    if (r && typeof (r as Promise<unknown>).then === 'function') {
      (r as Promise<unknown>).then(commit, (e) => { console.warn(`[vi] error in ${what}:`, e); commit(); });
    }
  } catch (e) {
    console.warn(`[vi] error in ${what}:`, e);
  }
  commit();
}

const hasSwipe = (a: Attrs) => ['left', 'right', 'up', 'down'].some((d) => a[`on_swipe_${d}`] !== undefined);

/** Tap, long press and swipes on one responder (used when a container has swipe handlers). */
function useGestures(latest: { current: Attrs }): PanResponderInstance {
  const r = useRef<PanResponderInstance | null>(null);
  const t0 = useRef(0);
  if (!r.current) {
    r.current = PanResponder.create({
      onStartShouldSetPanResponder: () => latest.current.on_click !== undefined || latest.current.on_long_press !== undefined,
      onMoveShouldSetPanResponder: (_, g) => {
        const a = latest.current;
        if (Math.abs(g.dx) > Math.abs(g.dy)) return Math.abs(g.dx) > 12 && (a.on_swipe_left !== undefined || a.on_swipe_right !== undefined);
        return Math.abs(g.dy) > 12 && (a.on_swipe_up !== undefined || a.on_swipe_down !== undefined);
      },
      onPanResponderGrant: () => { t0.current = Date.now(); },
      onPanResponderTerminationRequest: () => true,
      onPanResponderRelease: (_, g) => {
        const a = latest.current;
        const dist = Math.max(Math.abs(g.dx), Math.abs(g.dy));
        if (dist < 10) {
          const long = Date.now() - t0.current > 500 && a.on_long_press !== undefined;
          run(long ? a.on_long_press : a.on_click, long ? 'on_long_press' : 'on_click');
        } else if (dist >= 30) {
          const dir = Math.abs(g.dx) > Math.abs(g.dy) ? (g.dx < 0 ? 'left' : 'right') : g.dy < 0 ? 'up' : 'down';
          run(a[`on_swipe_${dir}`], `on_swipe_${dir}`);
        }
      },
    });
  }
  return r.current;
}

// ── attrs ───────────────────────────────────────────────
function evalAttrs(fn: BoxProps['attrs'], ctx: Ctx, full: string, base: string): Attrs {
  let own: Attrs = {};
  try {
    const r = typeof fn === 'function' ? fn(ctx) : undefined;
    if (r && typeof r === 'object') own = r as Attrs;
  } catch (e) {
    warnOnce(`attrs:${base}:${errText(e)}`, `error in the attributes of "${base}": ${errText(e)}`);
  }
  // Each side is normalised, so a change (vi.modify) wins over the container's own value.
  return { ...normalize(own), ...normalize(overridesFor(full, base)) };
}

function checkAttrs(a: Attrs, name: string): void {
  for (const k of Object.keys(a)) {
    if (!KNOWN.has(k)) warnOnce(`attr:${k}`, `unknown attribute "${k}" (in ${name}); ignoring it`);
  }
  if (a.type !== undefined && !TYPES.has(String(a.type))) warnOnce(`type:${String(a.type)}`, `unknown type "${String(a.type)}"`);
}

/**
 * repeat: n → n copies that are plain children of the parent (flat);
 * repeat: cols, rows → a grid.
 */
function parseRepeat(v: unknown, name: string): { cols: number; rows: number; flat: boolean } | null {
  if (v === undefined || v === null || v === false) return null;
  const flat = !Array.isArray(v);
  const list = (Array.isArray(v) ? v : [1, v]).map((x) => num(x, 'repeat_by'));
  if (list.length > 2 && (list[2] ?? 1) > 1) warnOnce('repeat:3d', 'repeat_by with 3 numbers (3D) is not supported yet; drawing the first layer');
  const [c, r] = list;
  if (c === undefined || r === undefined || c < 0 || r < 0) {
    warnOnce(`repeat:${name}`, `repeat_by of "${name}" must be two numbers: columns, rows`);
    return null;
  }
  const cols = Math.floor(c), rows = Math.floor(r);
  if (cols * rows > 10_000) {
    warnOnce(`repeat:big:${name}`, `repeat_by of "${name}" is too big (${cols} x ${rows})`);
    return null;
  }
  return { cols, rows, flat };
}

function toSource(v: unknown): ImageSourcePropType | undefined {
  if (v === undefined || v === null || v === '') return undefined;
  if (typeof v === 'number') return v;
  if (typeof v === 'string' && /^(https?:|data:|file:|blob:)/.test(v)) return { uri: v };
  if (typeof v === 'object' && v && 'uri' in v) return v as ImageSourcePropType;
  warnOnce(`img:${String(v)}`, `"${String(v)}" is not an image (use \\assets\\name.png or a URL)`);
  return undefined;
}

// ── nodes, for place: below x ───────────────────────────
const nodes = new Map<string, unknown>();
function findNode(key: string): unknown {
  if (!key) return null;
  if (nodes.has(key)) return nodes.get(key);
  for (const [full, n] of nodes) if (full.endsWith(`.${key}`) || full.split('.').pop()?.replace(/\/.*$/, '') === key) return n;
  return null;
}
type Measurable = { measureInWindow?: (cb: (x: number, y: number, w: number, h: number) => void) => void };
type DomLike = { getBoundingClientRect?: () => { left: number; top: number; width: number; height: number } };
function measureAny(node: unknown, done: (r: { x: number; y: number; w: number; h: number }) => void): void {
  const n = node as DomLike & Measurable;
  if (!n) return;
  if (typeof n.getBoundingClientRect === 'function') {
    const r = n.getBoundingClientRect();
    done({ x: r.left, y: r.top, w: r.width, h: r.height });
  } else n.measureInWindow?.((x, y, w, h) => done({ x, y, w, h }));
}

setGameRunner((fn, what) => run(fn, what));
setModify((r, attrs) => modify(r as string, attrs));

// ── Box ─────────────────────────────────────────────────
const NO_EDGES = { top: false, bottom: false };

interface Pos { index: number; x: number; y: number; z: number }
const ZERO: Pos = { index: 0, x: 0, y: 0, z: 0 };

const makeCtx = (full: string, parent: string | null, pos: Pos): Ctx => ({
  self: ref(full), parent: parent === null ? null : ref(parent), ...pos,
});

export function Box({ name, attrs, children }: BoxProps): React.JSX.Element | null {
  const parent = useContext(PathCtx);
  const frame = useContext(FrameCtx);
  const base = joinPath(parent, name);
  const common = { name, base, parent, attrs, children };

  const probe = evalAttrs(attrs, makeCtx(base, parent, ZERO), base, base);
  const rep = parseRepeat(probe.repeat_by, name);
  if (!rep) return <Instance {...common} full={base} pos={ZERO} repeated={false} frame={frame} />;

  // repeat: n → the copies are ordinary children of the parent: its arrange, spread and
  // space_between place them, exactly as if the container were written n times.
  const { cols, rows, flat } = rep;
  if (flat) {
    return (
      <>
        {range(rows).map((i) => {
          const [x, y] = frame.row ? [i, 0] : [0, i];
          const n = instanceName(x, y);
          return <Instance key={n} {...common} full={`${base}/${n}`} pos={{ index: i, x, y, z: 0 }} repeated frame={{ ...frame, screen: false }} />;
        })}
      </>
    );
  }

  // repeat: cols, rows → a grid that is one child of the parent. The parent's space_between is the gap
  // between cells; with spread / even the grid fills the parent and spreads its rows and columns.
  const gap = frame.gap ?? 0;
  const justify = frame.spread === 'spread' ? 'space-between' : frame.spread === 'even' ? 'space-evenly' : undefined;
  const fill: Style = justify ? { alignSelf: 'stretch', flexGrow: 1, justifyContent: justify } : {};
  const cellFrame: Frame = { ...frame, fixedH: false, row: true, screen: false, gap: undefined, spread: undefined };
  return (
    <View style={[{ gap }, fill, selfAlign(probe.align_self, frame, {})]}>
      {range(rows).map((y) => (
        <View key={y} style={{ flexDirection: 'row', gap, justifyContent: justify }}>
          {range(cols).map((x) => {
            const n = instanceName(x, y);
            return <Instance key={n} {...common} full={`${base}/${n}`} pos={{ index: y * cols + x, x, y, z: 0 }} repeated frame={cellFrame} />;
          })}
        </View>
      ))}
    </View>
  );
}

interface InstanceProps {
  name: string; base: string; full: string; parent: string | null;
  pos: Pos; repeated: boolean; frame: Frame;
  attrs: BoxProps['attrs']; children?: Children;
}

function Instance({ name, base, full, parent, pos, repeated, frame: frameIn, attrs, children }: InstanceProps): React.JSX.Element | null {
  const [lay, setLay] = useState<{ w: number; h: number }>();
  const inherited = useContext(TextCtx);
  const edges = useContext(EdgeCtx);
  const pages = useContext(PagesCtx);
  const inMap = useContext(MapCtx);
  const win = useWindowFrame();
  const ctx = makeCtx(full, parent, pos);
  const a = evalAttrs(attrs, ctx, full, base);
  // layer: top: drawn above the whole screen, laid out in the window
  const top = a.layer === 'top';
  const frame: Frame = top ? { w: win.w, h: win.h, fixedH: true, row: false } : frameIn;
  // A screen (the main container or a go_to target) fills the phone unless it sets its own size.
  if (frame.screen) {
    if (a.width === undefined) a.width = 'max';
    if (a.height === undefined) a.height = 'max';
  }
  const tag = inspectTag(full, name);

  const entry: Entry = { attrs: a, base, parent, x: pos.x, y: pos.y, z: pos.z, repeated };
  register(full, entry);
  const last = useRef(entry);
  last.current = entry;
  useEffect(() => {
    register(full, last.current);
    return () => unregister(full, last.current);
  }, [full]);

  const latest = useRef(a);
  latest.current = a;

  // ── pages (arrange: pages): this container holds pages, or is one ──
  const host = a._pages === true ? pagesHost(full) : null;
  if (host) Object.defineProperty(a, 'page', { get: () => host.current ?? host.seen[0] ?? null, enumerable: true, configurable: true });
  const isPage = !!pages && pages.full === parent;
  const pageShown = isPage ? pageVisible(pages!, name) : true;
  const pageIn = usePageIn(isPage ? pages!.how : 'none', isPage && pageShown ? pages!.version : 0, win.w);

  // ── appear: comes in and goes out when visible changes ──
  const shown = !(a.visibility === false || a.visibility === 'false');
  const appear = useAppear(shown, a.appear, win);

  // ── movement (move:, gravity:, starts_at:) ──
  const mover = useRef<Mover | null>(null);
  const moving = isMoving(a);
  if (moving && !mover.current) mover.current = newMover(full, base, parent, () => latest.current);
  if (mover.current) mover.current.parent = parent;
  const [placed, setPlaced] = useState(a.starts_at === undefined);
  useEffect(() => {
    const m = mover.current;
    if (!moving || !m) return;
    m.onPlaced = () => setPlaced(true);
    return addMover(m);
  }, [moving, full]);
  const moveWord = JSON.stringify(a.move ?? null);
  useEffect(() => { moveChanged(full); }, [moveWord, full]);
  const finger = useRef<PanResponderInstance | null>(null);
  if (moving && !finger.current) {
    let start = { x: 0, y: 0 };
    finger.current = PanResponder.create({
      onStartShouldSetPanResponder: () => String(latest.current.move ?? '').toLowerCase() === 'finger',
      onPanResponderGrant: () => { const m = mover.current; if (m) start = { x: m.x, y: m.y }; },
      onPanResponderMove: (_, g) => { const m = mover.current; if (m) m.finger = { x: start.x + g.dx, y: start.y + g.dy }; },
      onPanResponderRelease: () => { const m = mover.current; if (m) m.finger = null; },
    });
  }

  // ── shake(box) and flash(box) ──
  const [fx, setFx] = useState<{ shake?: Animated.Value; flash?: { color: string; v: Animated.Value } }>({});
  useEffect(() => addFx(full, base, {
    shake: (seconds) => {
      const v = new Animated.Value(0);
      setFx((f) => ({ ...f, shake: v }));
      const n = Math.max(2, Math.round(seconds / 0.05));
      Animated.sequence(Array.from({ length: n }, (_, i) =>
        Animated.timing(v, { toValue: i === n - 1 ? 0 : (i % 2 ? -1 : 1) * 8 * (1 - i / n), duration: 50, useNativeDriver: Platform.OS !== 'web' }),
      )).start(() => setFx((f) => ({ ...f, shake: undefined })));
    },
    flash: (color) => {
      const v = new Animated.Value(0.8);
      setFx((f) => ({ ...f, flash: { color: toColor(color) ?? '#FFFFFF', v } }));
      Animated.timing(v, { toValue: 0, duration: 300, easing: Easing.out(Easing.quad), useNativeDriver: Platform.OS !== 'web' })
        .start(() => setFx((f) => ({ ...f, flash: undefined })));
    },
  }), [full, base]);

  // ── frames: an animation of pictures ──
  const frames = Array.isArray(a.frames) ? a.frames : a.frames !== undefined ? [a.frames] : null;
  const [frameAt, setFrameAt] = useState(0);
  const frameTime = num(a.frame_time, 'frame_time') ?? 0.1;
  useEffect(() => {
    if (!frames || frames.length < 2) return;
    const id = setInterval(() => { if (!isPaused()) setFrameAt((i) => i + 1); }, Math.max(16, frameTime * 1000));
    return () => clearInterval(id);
  }, [frames?.length, frameTime]);
  if (frames && frames.length) a.background_image = frames[frameAt % frames.length];

  // ── events that come from the phone ──
  const visibleNow = shown && pageShown;
  useEffect(() => (a.on_key !== undefined ? addKeys(latest) : undefined), [a.on_key !== undefined]);
  useEffect(() => (a.on_shake !== undefined ? onShake(() => run(latest.current.on_shake, 'on_shake')) : undefined), [a.on_shake !== undefined]);
  useEffect(() => (a.on_dark_mode !== undefined ? onDarkMode(() => run(latest.current.on_dark_mode, 'on_dark_mode')) : undefined), [a.on_dark_mode !== undefined]);
  useEffect(() => (a.on_link !== undefined ? onLink(() => run(latest.current.on_link, 'on_link')) : undefined), [a.on_link !== undefined]);
  useEffect(() => {
    if (a.on_back === undefined || !visibleNow) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      run(latest.current.on_back, 'on_back');
      return true;
    });
    return () => sub.remove();
  }, [a.on_back !== undefined, visibleNow]);
  const opened = useRef(false);
  useEffect(() => {
    if (!visibleNow || opened.current || latest.current.on_open === undefined) return;
    opened.current = true;
    run(latest.current.on_open, 'on_open');
  }, [visibleNow]);
  useEffect(() => {
    if (latest.current.on_update === undefined) return;
    void isNewVersion(appConfig().version).then((yes) => { if (yes) run(latest.current.on_update, 'on_update'); });
  }, []);

  // ── place: below x / above x / left of x / right of x ──
  const anchor = a._anchor as { side: string; target: string } | undefined;
  const [anchorAt, setAnchorAt] = useState<{ left: number; top: number } | null>(null);
  useEffect(() => {
    if (!anchor || !visibleNow) return;
    const target = findNode(anchor.target);
    const parentNode = top ? null : findNode(parent ?? '');
    measureAny(target, (t) => {
      const place = (o: { x: number; y: number }) => {
        const me = lay ?? { w: 0, h: 0 };
        let left = anchor.side === 'left' ? t.x - me.w : anchor.side === 'right' ? t.x + t.w : t.x;
        let topY = anchor.side === 'above' ? t.y - me.h : anchor.side === 'below' ? t.y + t.h : t.y;
        // a dropdown opened near an edge stays on the screen
        const win = Dimensions.get('window');
        left = Math.max(0, Math.min(left, win.width - me.w));
        topY = Math.max(0, Math.min(topY, win.height - me.h));
        setAnchorAt({ left: left - o.x, top: topY - o.y });
      };
      if (parentNode) measureAny(parentNode, (pr) => place(pr));
      else place({ x: 0, y: 0 });
    });
  }, [anchor?.side, anchor?.target, visibleNow, lay?.w, lay?.h]);

  // animate: n → changes to size and place glide (the web preview also glides colour and the rest).
  const glide = num(a.animate, 'animate');
  const prevLook = useRef<string>('');
  const look = glide ? JSON.stringify([a.width, a.height, a._size_h, a.position, a.color, a.see_through, a.flip, a.tilt, a.visibility]) : '';
  if (glide && Platform.OS !== 'web' && prevLook.current && prevLook.current !== look) {
    LayoutAnimation.configureNext(LayoutAnimation.create(glide * 1000, 'easeInEaseOut', 'opacity'));
  }
  prevLook.current = look;
  const gestures = useGestures(latest);

  // on_collide: this container's view is a body; its own rules (if any) are checked about 30 times a second.
  const body = useRef(newBody(full, base));
  body.current.full = full;
  body.current.base = base;
  const nodeRef = useRef<unknown>(null);
  const setNode = useCallback((n: unknown) => {
    setBodyNode(body.current, n);
    nodeRef.current = n;
    registerThing(body.current.full, body.current.base, n, latest.current.solid === true);
    if (mover.current) mover.current.node = n;
    if (n) nodes.set(body.current.full, n);
    else nodes.delete(body.current.full);
  }, []);
  if (nodeRef.current) registerThing(full, base, nodeRef.current, a.solid === true);
  const collide = a.on_collide;
  useEffect(() => { setRules(body.current, collide, run); });
  useEffect(() => () => clearRules(body.current), []);

  // Edge-to-edge: the screen's colour (and its top / bottom child's, when full width) fills the
  // strips under the notch and the home indicator.
  const hidden = !shown;
  const fullWidth = a.width === undefined || a.width === 'max' || a.width === 100 || a.width === '100';
  const edgeColor = hidden || repeated ? null : toColor(a.color) ?? null;
  useReportEdges(full, frame.screen ? edgeColor ?? '#FFFFFF' : fullWidth ? edgeColor : null, frame.screen ? 0 : 1,
    frame.screen ? { top: true, bottom: true } : edges);

  checkAttrs(a, name);
  useEffect(() => () => clearLayer(full), [full]);
  if (!appear.drawn) {
    if (top) clearLayer(full);
    return null;
  }

  // children first: a container that holds others fills the width when it has none
  let kids: React.ReactNode = null;
  try {
    kids = typeof children === 'function' ? children(ctx) : children;
    if (frame.screen) kids = markEdges(kids);
  } catch (e) {
    warnOnce(`children:${base}:${errText(e)}`, `error in the children of "${base}": ${errText(e)}`);
  }
  const scroll = a.scrollable === true;
  const hasKids = kids !== null && kids !== undefined && kids !== false;
  const video = mediaSource(a.video_content, 'video_content');
  const audio = mediaSource(a.audio_content, 'audio_content');
  const L = boxLayout(a, frame, lay, hasKids || scroll || video !== null || a.type === 'input' || a.type === 'search_bar' || a.type === 'camera' || a.type === 'map' || a.type === 'slider');
  if (anchor) {
    Object.assign(L.style, { position: 'absolute', left: anchorAt?.left ?? 0, top: anchorAt?.top ?? 0, right: undefined, bottom: undefined });
    if (!anchorAt) L.style.opacity = 0;
  }
  if (isPage && !pageShown) L.style.display = 'none';
  if (moving && !placed) L.style.opacity = 0;
  const motion = animate(L.style, [
    appear.style,
    isPage ? pageIn : null,
    mover.current ? { transform: mover.current.offset.getTranslateTransform() } : null,
    fx.shake ? { transform: [{ translateX: fx.shake }] } : null,
  ]);
  L.style = motion.style;
  const AView = motion.animated ? Animated.View : View;
  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    if (!lay || Math.abs(lay.w - width) > 0.5 || Math.abs(lay.h - height) > 0.5) setLay({ w: width, h: height });
    checkTapArea(latest.current, name, base, width, height);
  };

  // text
  const ts: Style = { ...inherited, ...textStyle(a) };
  if (L.textAlign) ts.textAlign = L.textAlign;
  const text = a.text_content !== undefined && a.text_content !== null ? str(a.text_content) : undefined;
  const scaleText = followPhone();
  // spoken: what a screen reader says; spoken: empty hides decoration from it
  const a11y = 'spoken' in a
    ? (a.spoken === null || a.spoken === undefined || a.spoken === ''
      ? { accessibilityElementsHidden: true, importantForAccessibility: 'no-hide-descendants' as const }
      : { accessible: true, accessibilityLabel: str(a.spoken) })
    : {};

  const outerW = L.px.w ?? lay?.w, outerH = L.px.h ?? lay?.h;
  const childFrame: Frame = {
    w: outerW !== undefined ? Math.max(0, outerW - L.pad[1] - L.pad[3]) : undefined,
    h: outerH !== undefined ? Math.max(0, outerH - L.pad[0] - L.pad[2]) : undefined,
    fixedH: L.fixedH,
    row: L.row,
    gap: num(a.children_padding, 'children_padding'),
    spread: typeof a._spread === 'string' ? a._spread : undefined,
  };
  const provide = (node: React.ReactNode) => (
    <PagesCtx.Provider value={host ?? (pages && isPage ? null : pages)}>
    <PathCtx.Provider value={full}>
      <EdgeCtx.Provider value={frame.screen ? edges : NO_EDGES}>
      <FrameCtx.Provider value={childFrame}>
        <TextCtx.Provider value={inheritable(ts)}>{node}</TextCtx.Provider>
      </FrameCtx.Provider>
      </EdgeCtx.Provider>
    </PathCtx.Provider>
    </PagesCtx.Provider>
  );

  const src = toSource(a.background_image);
  const blur = Math.min(1, Math.max(0, num(a.background_image_blur, 'background_image_blur') ?? 0));
  const fit = a._image_fit === 'contain' ? 'contain' : 'cover';
  const bg = src !== undefined ? <Image source={src} resizeMode={fit} blurRadius={blur * 25} style={StyleSheet.absoluteFill} /> : null;
  // outline: a line on the edge that takes no room (drawn over the content, not around it)
  const ol = a._outline as { width: number; color: unknown } | undefined;
  const outline = ol ? (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, {
      borderWidth: ol.width, borderColor: toColor(ol.color) ?? '#000000', borderRadius: (L.style.borderRadius as number | undefined) ?? 0,
    }]} />
  ) : null;
  if (glide && Platform.OS === 'web') {
    Object.assign(L.style, { transitionDuration: `${glide}s`, transitionProperty: 'all', transitionTimingFunction: 'ease-in-out' });
  }

  const onClick = a.on_click !== undefined ? () => run(latest.current.on_click, 'on_click') : undefined;
  const onLong = a.on_long_press !== undefined ? () => run(latest.current.on_long_press, 'on_long_press') : undefined;
  const swipe: GestureResponderHandlers | undefined = hasSwipe(a) ? gestures.panHandlers : undefined;

  // buttons and inputs may grow taller than their height so their text is never cut off
  const grow: Style = typeof L.style.height === 'number' ? { ...L.style, height: undefined, minHeight: L.style.height } : L.style;

  const flashLayer = fx.flash ? (
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: fx.flash.color, opacity: fx.flash.v, borderRadius: (L.style.borderRadius as number | undefined) ?? 0 }]} />
  ) : null;
  const content = (
    <>
      {bg}
      {video !== null && <VideoContent source={video} full={full} base={base} loop={a.loop === true} volume={mediaVolume(a.volume)} fill={a.height !== undefined} />}
      {audio !== null && <AudioContent source={audio} full={full} base={base} loop={a.loop === true} volume={mediaVolume(a.volume)} />}
      {text !== undefined && <Text style={ts} allowFontScaling={scaleText}>{text}</Text>}
      {kids !== null && kids !== undefined && provide(kids)}
      {outline}
      {flashLayer}
    </>
  );

  const out = render();
  if (out === null) return null;
  // inside a map, a child placed at a location is a pin
  const pinned = inMap && a._pin ? <Pin at={a._pin as never}>{out}</Pin> : out;
  if (top) {
    setLayer(full, pinned);
    return null;
  }
  return pinned;

  function render(): React.JSX.Element | null {
  switch (a.type) {
    case 'camera':
      return container(<>
        <CameraBox full={full} mode={String(a._camera ?? 'back')} onScan={() => run(latest.current.on_scan, 'on_scan')} />
        {content}
      </>);
    case 'map':
      return container(<MapBox full={full} place={a.map} zoom={a.zoom} onTap={() => run(latest.current.on_click, 'on_tap')}>
        {kids !== null && kids !== undefined ? provide(kids) : null}
      </MapBox>, true);
    case 'ad':
      return container(<AdBanner unit={typeof a._ad_unit === 'string' ? a._ad_unit : undefined} />, true);
    case 'slider': {
      const [lo, hi] = a._range as [number, number];
      const value = Math.min(hi, Math.max(lo, num(a.value, 'value') ?? lo));
      const tint = toColor(a.color) ?? '#007AFF';
      return container(
        <Slider style={{ alignSelf: 'stretch', flexGrow: 1 }} minimumValue={lo} maximumValue={hi} value={value}
          step={Number.isInteger(lo) && Number.isInteger(hi) && hi - lo <= 1000 ? 1 : 0}
          minimumTrackTintColor={tint} thumbTintColor={toColor(ts.color) ?? tint}
          onValueChange={(v) => {
            modify(full, { value: v });
            flush();
            if (latest.current.on_change !== undefined) run(latest.current.on_change, 'on_change');
          }} />,
        true,
      );
    }
    case 'icon': {
      const size = (ts.fontSize as number | undefined) ?? 24;
      const color = toColor(a.color) ?? (ts.color as string | undefined) ?? '#007AFF';
      const icon = <Ionicons name={iconName(a.icon) as never} size={size} color={color} allowFontScaling={scaleText} />;
      return container(icon);
    }
    case 'input':
    case 'search_bar': {
      const search = a.type === 'search_bar';
      // iOS text field / search field: a soft grey fill, no border, rounded corners.
      const field: Style = {
        flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: search ? 36 : 44, paddingHorizontal: search ? 8 : 12,
        borderRadius: 10, backgroundColor: 'rgba(118,118,128,0.12)',
      };
      const expects = String(a.expects ?? '').toLowerCase();
      const long = expects === 'long_text';
      return (
        <AView {...tag} {...a11y} ref={setNode as never} style={[field, long && { alignItems: 'flex-start' }, grow] as never} onLayout={onLayout}>
          {search && <Ionicons name="search" size={18} color="#8E8E93" />}
          <TextInput
            ref={(r) => { if (r) inputs.set(full, r); else inputs.delete(full); }}
            allowFontScaling={scaleText}
            keyboardType={KEYBOARD[expects]}
            autoCapitalize={expects === 'email' || expects === 'password' ? 'none' : undefined}
            autoComplete={expects === 'email' ? 'email' : expects === 'password' ? 'password' : expects === 'phone' ? 'tel' : undefined}
            secureTextEntry={expects === 'password'}
            multiline={long}
            maxLength={num(a.limit, 'limit')}
            style={[{ flex: 1, alignSelf: 'stretch', paddingVertical: 6, fontSize: 17, color: '#000000' }, long && { minHeight: 80, textAlignVertical: 'top' }, WEB_INPUT, ts] as never}
            placeholder={a.placeholder !== undefined ? str(a.placeholder) : search ? 'Search' : 'Enter text'}
            placeholderTextColor="#8E8E93"
            value={text ?? ''}
            onChangeText={(t) => {
              modify(full, { text: t });
              flush();
              if (latest.current.on_change !== undefined) run(latest.current.on_change, 'on_change');
            }}
            onSubmitEditing={latest.current.on_submit !== undefined ? () => run(latest.current.on_submit, 'on_submit') : onClick}
          />
        </AView>
      );
    }
    case 'button': {
      // iOS filled button: system blue, rounded, 17pt semibold label.
      const btn: Style = { backgroundColor: '#007AFF', borderRadius: 12, paddingHorizontal: 20, paddingVertical: 11, minHeight: 44, alignItems: 'center', justifyContent: 'center' };
      const label: Style = { ...BASE_TEXT, color: '#FFFFFF', fontWeight: '600', textAlign: 'center', ...textStyle(a) };
      if (motion.animated) {
        return (
          <APressable {...tag} {...a11y} ref={setNode as never} accessibilityRole="button" onPress={onClick} onLongPress={onLong} onLayout={onLayout} {...swipe}
            style={[btn, L.inner, { alignItems: 'center', justifyContent: 'center' }, grow] as never}>
            {bg}
            <Text style={label} allowFontScaling={scaleText}>{text ?? 'Button'}</Text>
            {kids !== null && kids !== undefined && provide(kids)}
            {flashLayer}
          </APressable>
        );
      }
      return (
        <Pressable {...tag} {...a11y} ref={setNode as never} accessibilityRole="button" onPress={onClick} onLongPress={onLong} onLayout={onLayout} {...swipe}
          style={({ pressed }) => [btn, L.inner, { alignItems: 'center', justifyContent: 'center' }, grow, pressed && { opacity: 0.6 }] as never}>
          {bg}
          <Text style={label} allowFontScaling={scaleText}>{text ?? 'Button'}</Text>
          {kids !== null && kids !== undefined && provide(kids)}
        </Pressable>
      );
    }
    case 'link': {
      const url = a._url !== undefined ? str(a._url) : text;
      const go = onClick ?? (url && /^(https?:|mailto:|tel:)/.test(url) ? () => visit(url) : undefined);
      return (
        <APressable {...tag} {...a11y} ref={setNode as never} accessibilityRole="link" onPress={go} onLongPress={onLong} onLayout={onLayout} style={[L.inner, L.style] as never}>
          <Text style={[{ color: '#007AFF' }, ts] as never} allowFontScaling={scaleText}>{text ?? 'Link'}</Text>
        </APressable>
      );
    }
  }

  if (scroll) {
    const SV = motion.animated ? AScroll : ScrollView;
    return (
      <SV {...tag} {...a11y} ref={setNode as never} horizontal={a.arrange !== undefined && L.row} onLayout={onLayout} style={L.style as never}
        contentContainerStyle={[L.inner, { flexGrow: 1 }] as never}
        // no scroll bars: on the web a desktop browser would draw its own, which take up room
        showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false} {...swipe}>
        {content}
      </SV>
    );
  }
  return container(content);
  }

  function container(content: React.ReactNode, clip = false): React.JSX.Element {
    const style = [L.style, L.inner, clip && { overflow: 'hidden' }] as never;
    const steer = mover.current && finger.current ? finger.current.panHandlers : undefined;
    if (steer) {
      return <AView {...tag} {...a11y} ref={setNode as never} style={style} onLayout={onLayout} {...steer}>{content}</AView>;
    }
    // on_touch: runs the moment a finger lands (games), with no tap highlight.
    if (a.on_touch !== undefined && !swipe) {
      return (
        <AView {...tag} {...a11y} ref={setNode as never} style={style} onLayout={onLayout}
          onStartShouldSetResponder={() => true}
          onResponderGrant={() => run(latest.current.on_touch, 'on_touch')}>
          {content}
        </AView>
      );
    }
    if (swipe || (!onClick && !onLong) || a.type === 'map') {
      return <AView {...tag} {...a11y} ref={setNode as never} style={style} onLayout={onLayout} {...swipe}>{content}</AView>;
    }
    if (motion.animated) {
      return (
        <APressable {...tag} {...a11y} ref={setNode as never} accessibilityRole="button" onPress={onClick} onLongPress={onLong} onLayout={onLayout} style={style}>
          {content}
        </APressable>
      );
    }
    return (
      <Pressable {...tag} {...a11y} ref={setNode as never} accessibilityRole="button" onPress={onClick} onLongPress={onLong} onLayout={onLayout}
        style={({ pressed }) => [L.style, L.inner, clip && { overflow: 'hidden' }, pressed && { opacity: 0.6 }] as never}>
        {content}
      </Pressable>
    );
  }
}
