// <Box>: one Vi container (or a repeat_by grid of them).

import { Ionicons } from '@expo/vector-icons';
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  Image, PanResponder, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View,
  type GestureResponderHandlers, type ImageSourcePropType, type LayoutChangeEvent, type PanResponderInstance,
} from 'react-native';
import { toColor } from './attrs/colors';
import { EdgeCtx, markEdges, useReportEdges } from './edges';
import { boxLayout, num, ROOT_FRAME, selfAlign, type Frame, type Style } from './attrs/layout';
import { inheritable, textStyle } from './attrs/text';
import { range, str } from './builtins';
import { iconName } from './icons';
import { instanceName, joinPath, modify, overridesFor, ref, register, unregister, type Entry } from './refs';
import { commit, flush, warnOnce } from './store';
import type { Attrs, Ctx } from './types';
import { visit } from './vi';
import { inspectTag } from './inspect';
import { clearRules, newBody, setBodyNode, setRules } from './collide';
import { AudioContent, mediaSource, VideoContent } from './media';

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

const KNOWN = new Set(
  ('visibility width height shape position color background_image background_image_blur text_content text_content_style ' +
   'text_content_font text_font text_font_size text_color align_self align_children self_padding_top self_padding_bottom ' +
   'self_padding_left self_padding_right children_padding children_padding_top children_padding_bottom children_padding_left ' +
   'children_padding_right children_padding_color children scrollable type placeholder icon icon_size id item repeat_by margin ' +
   'event_listeners on_click on_long_press on_touch on_swipe_left on_swipe_right on_swipe_up on_swipe_down children_direction ' +
   'on_collide audio_content video_content').split(' '),
);
const TYPES = new Set(['button', 'link', 'input', 'icon', 'search_bar', 'scroller']);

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
  const ev = own.event_listeners;
  if (ev && typeof ev === 'object') own = { ...Object.assign({}, ...(Array.isArray(ev) ? ev : [ev])), ...own };
  return { ...own, ...overridesFor(full, base) };
}

function checkAttrs(a: Attrs, name: string): void {
  for (const k of Object.keys(a)) {
    if (!KNOWN.has(k)) warnOnce(`attr:${k}`, `unknown attribute "${k}" (in ${name}); ignoring it`);
  }
  if (a.type !== undefined && !TYPES.has(String(a.type))) warnOnce(`type:${String(a.type)}`, `unknown type "${String(a.type)}"`);
}

/** repeat_by: cols, rows (single n = one column of n rows). */
function parseRepeat(v: unknown, name: string): [number, number] | null {
  if (v === undefined || v === null || v === false) return null;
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
  return [cols, rows];
}

function toSource(v: unknown): ImageSourcePropType | undefined {
  if (v === undefined || v === null || v === '') return undefined;
  if (typeof v === 'number') return v;
  if (typeof v === 'string' && /^(https?:|data:|file:|blob:)/.test(v)) return { uri: v };
  if (typeof v === 'object' && v && 'uri' in v) return v as ImageSourcePropType;
  warnOnce(`img:${String(v)}`, `"${String(v)}" is not an image (use \\\\assets\\\\name.png or a URL)`);
  return undefined;
}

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

  // A grid: rows of instances, sized against the grid's parent, centred unless align_self says otherwise.
  const [cols, rows] = rep;
  const gap = num(probe.children_padding, 'children_padding') ?? 0;
  const cellFrame: Frame = { ...frame, fixedH: false, row: false, screen: false };
  return (
    <View style={[{ gap }, selfAlign(probe.align_self ?? 'center', frame, {})]}>
      {range(rows).map((y) => (
        <View key={y} style={{ flexDirection: 'row', gap }}>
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

function Instance({ name, base, full, parent, pos, repeated, frame, attrs, children }: InstanceProps): React.JSX.Element | null {
  const [lay, setLay] = useState<{ w: number; h: number }>();
  const inherited = useContext(TextCtx);
  const edges = useContext(EdgeCtx);
  const ctx = makeCtx(full, parent, pos);
  const a = evalAttrs(attrs, ctx, full, base);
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
  const gestures = useGestures(latest);

  // on_collide: this container's view is a body; its own rules (if any) are checked about 30 times a second.
  const body = useRef(newBody(full, base));
  body.current.full = full;
  body.current.base = base;
  const setNode = useCallback((n: unknown) => setBodyNode(body.current, n), []);
  const collide = a.on_collide;
  useEffect(() => { setRules(body.current, collide, run); });
  useEffect(() => () => clearRules(body.current), []);

  // Edge-to-edge: the screen's colour (and its top / bottom child's, when full width) fills the
  // strips under the notch and the home indicator.
  const hidden = a.visibility === false || a.visibility === 'false';
  const fullWidth = a.width === undefined || a.width === 'max' || a.width === 100 || a.width === '100';
  const edgeColor = hidden || repeated ? null : toColor(a.color) ?? null;
  useReportEdges(full, frame.screen ? edgeColor ?? '#FFFFFF' : fullWidth ? edgeColor : null, frame.screen ? 0 : 1,
    frame.screen ? { top: true, bottom: true } : edges);

  checkAttrs(a, name);
  if (hidden) return null;

  // children first: a container that holds others fills the width when it has none
  let kids: React.ReactNode = null;
  try {
    kids = typeof children === 'function' ? children(ctx) : children;
    if (frame.screen) kids = markEdges(kids);
  } catch (e) {
    warnOnce(`children:${base}:${errText(e)}`, `error in the children of "${base}": ${errText(e)}`);
  }
  const scroll = a.scrollable === true || a.type === 'scroller';
  const hasKids = kids !== null && kids !== undefined && kids !== false;
  const video = mediaSource(a.video_content, 'video_content');
  const audio = mediaSource(a.audio_content, 'audio_content');
  const L = boxLayout(a, frame, lay, hasKids || scroll || video !== null || audio !== null || a.type === 'input' || a.type === 'search_bar');
  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    if (!lay || Math.abs(lay.w - width) > 0.5 || Math.abs(lay.h - height) > 0.5) setLay({ w: width, h: height });
  };

  // text
  const ts: Style = { ...inherited, ...textStyle(a) };
  if (L.textAlign) ts.textAlign = L.textAlign;
  const text = a.text_content !== undefined && a.text_content !== null ? str(a.text_content) : undefined;

  const outerW = L.px.w ?? lay?.w, outerH = L.px.h ?? lay?.h;
  const childFrame: Frame = {
    w: outerW !== undefined ? Math.max(0, outerW - L.pad[1] - L.pad[3]) : undefined,
    h: outerH !== undefined ? Math.max(0, outerH - L.pad[0] - L.pad[2]) : undefined,
    fixedH: L.fixedH,
    row: L.row,
    justify: L.textAlign === 'center' ? 'center' : L.textAlign === 'right' ? 'flex-end' : 'flex-start',
    gap: typeof L.inner.gap === 'number' ? L.inner.gap : undefined,
  };
  const provide = (node: React.ReactNode) => (
    <PathCtx.Provider value={full}>
      <EdgeCtx.Provider value={frame.screen ? edges : NO_EDGES}>
      <FrameCtx.Provider value={childFrame}>
        <TextCtx.Provider value={inheritable(ts)}>{node}</TextCtx.Provider>
      </FrameCtx.Provider>
      </EdgeCtx.Provider>
    </PathCtx.Provider>
  );

  const src = toSource(a.background_image);
  const blur = Math.min(1, Math.max(0, num(a.background_image_blur, 'background_image_blur') ?? 0));
  const bg = src !== undefined ? <Image source={src} resizeMode="cover" blurRadius={blur * 25} style={StyleSheet.absoluteFill} /> : null;

  const onClick = a.on_click !== undefined ? () => run(latest.current.on_click, 'on_click') : undefined;
  const onLong = a.on_long_press !== undefined ? () => run(latest.current.on_long_press, 'on_long_press') : undefined;
  const swipe: GestureResponderHandlers | undefined = hasSwipe(a) ? gestures.panHandlers : undefined;

  // buttons and inputs may grow taller than their height so their text is never cut off
  const grow: Style = typeof L.style.height === 'number' ? { ...L.style, height: undefined, minHeight: L.style.height } : L.style;

  const content = (
    <>
      {bg}
      {video !== null && <VideoContent source={video} fill={a.height !== undefined} />}
      {audio !== null && <AudioContent source={audio} color={toColor(a.text_color) ?? undefined} />}
      {text !== undefined && <Text style={ts}>{text}</Text>}
      {kids !== null && kids !== undefined && provide(kids)}
    </>
  );

  switch (a.type) {
    case 'icon': {
      const size = num(a.icon_size, 'icon_size') ?? (ts.fontSize as number | undefined) ?? 24;
      const color = toColor(a.color) ?? (ts.color as string | undefined) ?? '#007AFF';
      const icon = <Ionicons name={iconName(a.icon) as never} size={size} color={color} />;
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
      return (
        <View {...tag} ref={setNode as never} style={[field, grow] as never} onLayout={onLayout}>
          {search && <Ionicons name="search" size={18} color="#8E8E93" />}
          <TextInput
            style={[{ flex: 1, alignSelf: 'stretch', paddingVertical: 6, fontSize: 17, color: '#000000' }, WEB_INPUT, ts] as never}
            placeholder={a.placeholder !== undefined ? str(a.placeholder) : search ? 'Search' : 'Enter text'}
            placeholderTextColor="#8E8E93"
            value={text ?? ''}
            onChangeText={(t) => { modify(full, { text_content: t }); flush(); }}
            onSubmitEditing={onClick}
          />
        </View>
      );
    }
    case 'button': {
      // iOS filled button: system blue, rounded, 17pt semibold label.
      const btn: Style = { backgroundColor: '#007AFF', borderRadius: 12, paddingHorizontal: 20, paddingVertical: 11, minHeight: 44, alignItems: 'center', justifyContent: 'center' };
      const label: Style = { ...BASE_TEXT, color: '#FFFFFF', fontWeight: '600', textAlign: 'center', ...textStyle(a) };
      return (
        <Pressable {...tag} ref={setNode as never} accessibilityRole="button" onPress={onClick} onLongPress={onLong} onLayout={onLayout} {...swipe}
          style={({ pressed }) => [btn, L.inner, { alignItems: 'center', justifyContent: 'center' }, grow, pressed && { opacity: 0.6 }] as never}>
          {bg}
          <Text style={label}>{text ?? 'Button'}</Text>
          {kids !== null && kids !== undefined && provide(kids)}
        </Pressable>
      );
    }
    case 'link': {
      const go = onClick ?? (text && /^https?:\/\//.test(text) ? () => visit(text) : undefined);
      return (
        <Pressable {...tag} ref={setNode as never} accessibilityRole="link" onPress={go} onLongPress={onLong} onLayout={onLayout} style={[L.inner, L.style] as never}>
          <Text style={[{ color: '#007AFF' }, ts] as never}>{text ?? 'Link'}</Text>
        </Pressable>
      );
    }
  }

  if (scroll) {
    return (
      <ScrollView {...tag} ref={setNode as never} horizontal={a.type === 'scroller'} onLayout={onLayout} style={L.style as never}
        contentContainerStyle={[L.inner, { flexGrow: 1 }] as never} {...swipe}>
        {content}
      </ScrollView>
    );
  }
  return container(content);

  function container(content: React.ReactNode): React.JSX.Element {
    const style = [L.style, L.inner] as never;
    // on_touch: runs the moment a finger lands (games), with no tap highlight.
    if (a.on_touch !== undefined && !swipe) {
      return (
        <View {...tag} ref={setNode as never} style={style} onLayout={onLayout}
          onStartShouldSetResponder={() => true}
          onResponderGrant={() => run(latest.current.on_touch, 'on_touch')}>
          {content}
        </View>
      );
    }
    if (swipe || (!onClick && !onLong)) {
      return <View {...tag} ref={setNode as never} style={style} onLayout={onLayout} {...swipe}>{content}</View>;
    }
    return (
      <Pressable {...tag} ref={setNode as never} accessibilityRole="button" onPress={onClick} onLongPress={onLong} onLayout={onLayout}
        style={({ pressed }) => [L.style, L.inner, pressed && { opacity: 0.6 }] as never}>
        {content}
      </Pressable>
    );
  }
}

/**
 * <Row>: children placed side by side (the compiler groups consecutive children whose widths fit in 100).
 * Sizes stay relative to the enclosing container; aligned by its align_children, centred vertically.
 * In a container with a set height the row grows into the free space, so align_self (centre, corner
 * overlays like a bottom-right button) still works against the container's area.
 */
export function Row({ children }: { children?: React.ReactNode }): React.JSX.Element {
  const frame = useContext(FrameCtx);
  const inRow: Frame = { ...frame, row: true };
  return (
    <View style={{
      flexDirection: 'row', flexWrap: 'nowrap', alignItems: 'center', alignSelf: 'stretch',
      justifyContent: frame.justify ?? 'flex-start', gap: frame.gap, flexGrow: frame.fixedH && !frame.row ? 1 : 0,
    }}>
      <FrameCtx.Provider value={inRow}><EdgeCtx.Provider value={NO_EDGES}>{children}</EdgeCtx.Provider></FrameCtx.Provider>
    </View>
  );
}
