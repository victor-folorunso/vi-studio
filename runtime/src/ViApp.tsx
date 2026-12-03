// <ViApp>: full-screen root, safe area, screen size, splash and a simple screen stack.
// <ViConsole>: the screen of a console program (main name():) showing what it prints.

import React, { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import {
  Animated, BackHandler, Easing, Image, KeyboardAvoidingView, Platform, ScrollView, StatusBar, StyleSheet, Text, View, useWindowDimensions,
  type ImageSourcePropType,
} from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { toColor } from './attrs/colors';
import type { Frame } from './attrs/layout';
import { textStyle } from './attrs/text';
import { FrameCtx } from './Box';
import { clearPrinted, onPrint, printed, setScreenEnv, str } from './builtins';
import { frameInsets, postToStudio, startInspector } from './inspect';
import { isDark, useEdgeTints } from './edges';
import { commit, getVersion, subscribe, warnOnce } from './store';
import { setNavigator, type Transition } from './vi';
import { normalize } from './attrs/aliases';
import { addFx } from './game';
import { OverlayHost } from './layers';
import { PhoneHost } from './phone';
import { onStorageReady, storageReady } from './storage';

export interface ViAppProps {
  main: React.ComponentType;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  screens: Record<string, React.ComponentType<any>>;
  config?: object;
  /** The main function, run once when the app starts (a file may have both). */
  start?: () => unknown;
}

/** Run a program's main function once; errors are logged, never thrown. */
function useStart(start: (() => unknown) | undefined): void {
  const done = useRef(false);
  useEffect(() => {
    if (done.current || !start) return;
    done.current = true;
    try {
      const r = start();
      if (r && typeof (r as Promise<unknown>).then === 'function') {
        (r as Promise<unknown>).then(commit, (e) => { console.warn('[vi] error in main:', e); commit(); });
      }
    } catch (e) {
      console.warn('[vi] error in main:', e);
    }
    commit();
  }, [start]);
}

/** Safe-area insets: the device's, or the ones Vi Studio's phone frame passes on the web. */
function useInsets() {
  const real = useSafeAreaInsets();
  const [frame] = useState(frameInsets);
  return frame ?? real;
}

export function ViApp(props: ViAppProps): React.JSX.Element {
  useEffect(startInspector, []);
  return (
    <SafeAreaProvider>
      <Catch>
        <Root {...props} />
      </Catch>
    </SafeAreaProvider>
  );
}

/** Saved and secret variables are read before the first screen is drawn (no flash of the starting values). */
function useStorage(): boolean {
  const [ready, setReady] = useState(storageReady);
  useEffect(() => (ready ? undefined : onStorageReady(() => setReady(true))), [ready]);
  return ready;
}

/** shake(screen, …) and flash(screen, …): the whole screen moves or flashes. */
function useScreenFx(): { shake: Animated.Value; flash: { color: string; v: Animated.Value } | null } {
  const shake = useRef(new Animated.Value(0)).current;
  const [flash, setFlash] = useState<{ color: string; v: Animated.Value } | null>(null);
  useEffect(() => addFx('screen', 'screen', {
    shake: (seconds) => {
      const n = Math.max(2, Math.round(seconds / 0.05));
      Animated.sequence(Array.from({ length: n }, (_, i) =>
        Animated.timing(shake, { toValue: i === n - 1 ? 0 : (i % 2 ? -1 : 1) * 10 * (1 - i / n), duration: 50, useNativeDriver: Platform.OS !== 'web' }),
      )).start();
    },
    flash: (color) => {
      const v = new Animated.Value(0.8);
      setFlash({ color: toColor(color) ?? '#FFFFFF', v });
      Animated.timing(v, { toValue: 0, duration: 300, useNativeDriver: Platform.OS !== 'web' }).start(() => setFlash(null));
    },
  }), [shake]);
  return { shake, flash };
}

function Root(props: ViAppProps) {
  const ready = useStorage();
  if (!ready) return <View style={styles.root} />;
  return <Ready {...props} />;
}

function Ready({ main, screens, config, start }: ViAppProps) {
  useSyncExternalStore(subscribe, getVersion, getVersion);
  useStart(start);
  const fx = useScreenFx();
  const { width, height } = useWindowDimensions();
  const insets = useInsets();
  const [tints, EdgeReports] = useEdgeTints();
  const topTint = tints.top ?? '#FFFFFF';
  const bottomTint = tints.bottom ?? tints.top ?? '#FFFFFF';
  // Vi Studio draws its own status bar and home indicator around the preview: tell it the colours.
  useEffect(() => { postToStudio({ type: 'tint', top: topTint, bottom: bottomTint, dark: isDark(topTint), bottomDark: isDark(bottomTint) }); }, [topTint, bottomTint]);
  const cfg = (config ?? {}) as Record<string, unknown>;
  setScreenEnv(width, cfg.screens as Record<string, unknown> | undefined);

  // screen stack: [] = the main container. Each screen remembers the values it was given.
  const [stack, setStack] = useState<Array<{ name: string; props?: object; key: number }>>([]);
  const depth = useRef(0);
  depth.current = stack.length;
  const keys = useRef(0);
  // go_to(x, slide | fade | none): the new screen slides in from the right, fades in, or just appears.
  const enter = useRef(new Animated.Value(1)).current;
  const [how, setHow] = useState<Transition>('none');
  useEffect(() => {
    setNavigator({
      push: (s, t, props) => {
        if (!screens?.[s]) {
          warnOnce(`screen:${s}`, `go_to(${s}): there is no screen called "${s}"`);
          return;
        }
        setHow(t);
        enter.setValue(t === 'none' ? 1 : 0);
        setStack((st) => [...st, { name: s, props, key: ++keys.current }]);
        if (t !== 'none') Animated.timing(enter, { toValue: 1, duration: 280, easing: Easing.out(Easing.cubic), useNativeDriver: Platform.OS !== 'web' }).start();
      },
      pop: () => setStack((st) => st.slice(0, -1)),
    });
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!depth.current) return false;
      setStack((st) => st.slice(0, -1));
      return true;
    });
    return () => { setNavigator(null); sub.remove(); };
  }, [screens]);

  const top = stack[stack.length - 1];
  const Screen = (top && screens?.[top.name]) || main;
  const motion = how === 'fade'
    ? { opacity: enter }
    : how === 'slide'
      ? { transform: [{ translateX: enter.interpolate({ inputRange: [0, 1], outputRange: [width, 0] }) }] }
      : null;
  const frame: Frame = {
    w: width - insets.left - insets.right,
    h: height - insets.top - insets.bottom,
    fixedH: true,
    row: false,
    screen: true,
  };
  // Content never goes under the notch, status bar or home indicator (and moves up for the keyboard),
  // but those strips take the colour of what touches them, so a coloured header runs up into the notch.
  return (
    <View style={[styles.root, { backgroundColor: bottomTint, paddingLeft: insets.left, paddingRight: insets.right }]}>
      <StatusBar barStyle={isDark(topTint) ? 'light-content' : 'dark-content'} {...({ backgroundColor: topTint, translucent: true } as object)} />
      <View style={{ height: insets.top, backgroundColor: topTint, marginLeft: -insets.left, marginRight: -insets.right }} />
      {/* overflow hidden: things placed outside the screen (a game's gates waiting off to the right) are cut off, never scrolled to */}
      <KeyboardAvoidingView style={[styles.fill, { backgroundColor: '#FFFFFF', overflow: 'hidden' }]} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <EdgeReports>
          <FrameCtx.Provider value={frame}>
            <Animated.View style={[styles.fill, top ? motion : null, { transform: [{ translateX: fx.shake }] }]}>
              <Screen key={top ? top.key : '<main>'} {...(top?.props ?? {})} />
            </Animated.View>
          </FrameCtx.Provider>
        </EdgeReports>
      </KeyboardAvoidingView>
      <View style={{ height: insets.bottom }} />
      <OverlayHost />
      {fx.flash && <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: fx.flash.color, opacity: fx.flash.v }]} />}
      <PhoneHost />
      <Splash splash={cfg.splash} />
    </View>
  );
}

// ── console programs ────────────────────────────────────
export interface ViConsoleProps {
  /** The main function. */
  run: () => unknown;
  config?: object;
}

export function ViConsole(props: ViConsoleProps): React.JSX.Element {
  useEffect(startInspector, []);
  return (
    <SafeAreaProvider>
      <ConsoleScreen {...props} />
    </SafeAreaProvider>
  );
}

function ConsoleScreen({ run }: ViConsoleProps) {
  const insets = useInsets();
  const [lines, setLines] = useState<string[]>(() => [...printed]);
  const [status, setStatus] = useState<'running' | 'done' | 'error'>('running');
  const [error, setError] = useState<string | null>(null);
  const scroller = useRef<{ scrollToEnd(o?: { animated?: boolean }): void } | null>(null);
  const runs = useRef(0);

  const start = () => {
    const id = ++runs.current;
    clearPrinted();
    setLines([]);
    setError(null);
    setStatus('running');
    const fail = (e: unknown) => {
      if (id !== runs.current) return;
      setError(e instanceof Error ? e.message : String(e));
      setStatus('error');
    };
    try {
      const r = run();
      if (r && typeof (r as Promise<unknown>).then === 'function') {
        (r as Promise<unknown>).then(() => { if (id === runs.current) setStatus('done'); }, fail);
      } else setStatus('done');
    } catch (e) {
      fail(e);
    }
  };

  useEffect(() => {
    const off = onPrint((line) => setLines((l) => (l.length > 4000 ? [...l.slice(-3000), line] : [...l, line])));
    start();
    return off;
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <View style={[styles.console, { paddingTop: insets.top, paddingBottom: insets.bottom, paddingLeft: insets.left, paddingRight: insets.right }]}>
      <View style={styles.consoleHead}>
        <Text style={styles.consoleTitle}>Console</Text>
        <Text style={[styles.consoleState, status === 'error' && { color: '#FF6B81' }, status === 'done' && { color: '#00E096' }]}>
          {status === 'running' ? '● running' : status === 'done' ? '✓ finished' : '✕ stopped'}
        </Text>
        <Text style={styles.consoleRun} onPress={start}>↻ Run again</Text>
      </View>
      <ScrollView ref={scroller as never} style={styles.fill} contentContainerStyle={styles.consoleBody}
        onContentSizeChange={() => scroller.current?.scrollToEnd({ animated: false })}>
        {lines.length === 0 && status !== 'running' && !error && <Text style={styles.consoleMuted}>(nothing was printed: use print(value))</Text>}
        {lines.map((l, i) => <Text key={i} selectable style={styles.consoleLine}>{l}</Text>)}
        {error && <Text selectable style={[styles.consoleLine, { color: '#FF6B81' }]}>Error: {error}</Text>}
      </ScrollView>
    </View>
  );
}

const source = (v: unknown): ImageSourcePropType | undefined =>
  typeof v === 'number' ? v : typeof v === 'string' && /^https?:/.test(v) ? { uri: v } : undefined;

/** Vi Studio's web preview reloaded this app after an edit (?vi_b=…): no splash, it is not a launch. */
function afterEdit(): boolean {
  try {
    return Platform.OS === 'web' && new URLSearchParams(window.location.search).has('vi_b');
  } catch {
    return false;
  }
}

/** config.splash: { color, text, time (seconds, default 2), logo, image }. */
function Splash({ splash }: { splash: unknown }) {
  const s = (splash && typeof splash === 'object' ? normalize(splash as Record<string, unknown>) : null) as Record<string, unknown> | null;
  const seconds = Number(s?.time ?? 2);
  const [shown, setShown] = useState(!!s && !afterEdit());
  useEffect(() => {
    if (!s) return;
    const t = setTimeout(() => setShown(false), (Number.isFinite(seconds) ? Math.max(0, seconds) : 2) * 1000);
    return () => clearTimeout(t);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  if (!s || !shown) return null;
  const image = source(s.image), logo = source(s.logo);
  return (
    <View style={[StyleSheet.absoluteFill, styles.center, { backgroundColor: toColor(s.color) ?? '#FFFFFF' }]}>
      {image !== undefined && <Image source={image} resizeMode="cover" style={StyleSheet.absoluteFill} />}
      {logo !== undefined && <Image source={logo} resizeMode="contain" style={styles.logo} />}
      {s.text_content !== undefined && <Text style={[styles.splashText, textStyle(s)]}>{str(s.text_content)}</Text>}
    </View>
  );
}

/** Shows a render error instead of a blank screen. */
class Catch extends React.Component<{ children: React.ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) { return { error }; }
  componentDidCatch(error: Error) { console.warn('[vi] the app crashed while drawing:', error); }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <View style={[styles.root, styles.center, { padding: 24 }]}>
        <Text style={styles.errTitle}>Something went wrong</Text>
        <Text style={styles.errText}>{this.state.error.message}</Text>
        <Text style={styles.retry} onPress={() => this.setState({ error: null })}>Try again</Text>
      </View>
    );
  }
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#FFFFFF' },
  fill: { flex: 1 },
  console: { flex: 1, backgroundColor: '#0D0D18' },
  consoleHead: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: '#24243A' },
  consoleTitle: { color: '#E6E6F0', fontWeight: '700', fontSize: 15, flex: 1 },
  consoleState: { color: '#FFC24B', fontSize: 12 },
  consoleRun: { color: '#4FC3F7', fontSize: 13, fontWeight: '600' },
  consoleBody: { padding: 14, gap: 2 },
  consoleLine: { color: '#E6E6F0', fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace', fontSize: 14, lineHeight: 20 },
  consoleMuted: { color: '#6C6C88', fontStyle: 'italic', fontSize: 13 },
  center: { alignItems: 'center', justifyContent: 'center' },
  logo: { width: 120, height: 120, marginBottom: 16 },
  splashText: { fontSize: 18 },
  errTitle: { fontSize: 18, fontWeight: 'bold', color: '#C62828', marginBottom: 8 },
  errText: { fontSize: 14, color: '#424242', textAlign: 'center' },
  retry: { marginTop: 16, color: '#1E88E5', fontSize: 16 },
});
