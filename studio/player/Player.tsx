/**
 * Vi Studio on the web has no Metro: Studio compiles a project to plain JavaScript and stores it in
 * the browser (IndexedDB 'vi-player', same site as Studio). This page runs that code with the React,
 * React Native (web) and Vi runtime built into it, and reloads when Studio stores a newer build.
 */
import * as React from 'react';
import * as ReactNative from 'react-native';
import * as JsxRuntime from 'react/jsx-runtime';
import * as Runtime from './vi/runtime';
import { postToStudio } from './vi/runtime/inspect';

export interface PlayerBuild {
  /** Module path (relative to the app root, e.g. 'App.js', 'src/js/chart.js') → CommonJS code. */
  modules: Record<string, string>;
  /** Project file path (e.g. 'assets/cat.png') → data: URL. */
  assets: Record<string, string>;
  stamp: number;
}

const DB = 'vi-player';
const STORE = 'build';

function readBuild(): Promise<PlayerBuild | null> {
  return new Promise((resolve) => {
    const open = indexedDB.open(DB, 1);
    open.onupgradeneeded = () => open.result.createObjectStore(STORE);
    open.onerror = () => resolve(null);
    open.onsuccess = () => {
      const tx = open.result.transaction(STORE, 'readonly');
      const get = tx.objectStore(STORE).get('current');
      get.onsuccess = () => resolve((get.result as PlayerBuild | undefined) ?? null);
      get.onerror = () => resolve(null);
    };
  });
}

const esm = (ns: Record<string, unknown>, def?: unknown) => ({ ...ns, default: def ?? ns.default ?? ns, __esModule: true });
const BUILT_IN: Record<string, unknown> = {
  react: esm(React as unknown as Record<string, unknown>, (React as { default?: unknown }).default ?? React),
  'react/jsx-runtime': esm(JsxRuntime as unknown as Record<string, unknown>),
  'react/jsx-dev-runtime': esm(JsxRuntime as unknown as Record<string, unknown>),
  'react-native': esm(ReactNative as unknown as Record<string, unknown>),
  './vi/runtime': esm(Runtime as unknown as Record<string, unknown>),
};

const CODE_EXT = ['', '.js', '.jsx', '.ts', '.tsx', '/index.js', '/index.ts', '/index.tsx'];

function normalize(parts: string[]): string {
  const out: string[] = [];
  for (const p of parts) {
    if (!p || p === '.') continue;
    if (p === '..') out.pop();
    else out.push(p);
  }
  return out.join('/');
}

/** A tiny CommonJS loader over the build's modules. */
function makeLoader(build: PlayerBuild) {
  const cache = new Map<string, { exports: unknown }>();
  const findModule = (path: string) => {
    for (const ext of CODE_EXT) {
      const p = (path + ext).replace(/\.(tsx?|jsx)$/, '.js');
      if (p in build.modules) return p;
    }
    return null;
  };
  const load = (path: string): unknown => {
    const hit = cache.get(path);
    if (hit) return hit.exports;
    const module = { exports: {} as unknown };
    cache.set(path, module);
    const dir = path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : '';
    // eslint-disable-next-line no-new-func
    const run = new Function('require', 'module', 'exports', `${build.modules[path]}\n//# sourceURL=vi-app/${path}`);
    run((spec: string) => requireFrom(dir, spec), module, module.exports);
    return module.exports;
  };
  const requireFrom = (dir: string, spec: string): unknown => {
    if (spec in BUILT_IN) return BUILT_IN[spec];
    if (spec.startsWith('./') || spec.startsWith('../')) {
      const path = normalize([...dir.split('/'), ...spec.split('/')]);
      if (dir === '' && spec === './vi/runtime') return BUILT_IN['./vi/runtime'];
      if (path in build.assets) return build.assets[path];
      const mod = findModule(path);
      if (mod) return load(mod);
      throw new Error(`${spec} was not found in the project`);
    }
    throw new Error(`The package "${spec}" isn't available in the web preview. It works in the desktop app's preview and in phone builds.`);
  };
  return () => load(findModule('App') ?? 'App.js');
}

type State = { kind: 'loading' } | { kind: 'empty' } | { kind: 'error'; message: string } | { kind: 'app'; App: React.ComponentType };

class Catch extends React.Component<{ children: React.ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  componentDidCatch(error: Error) {
    postToStudio({ type: 'error', message: error.message });
  }
  render() {
    return this.state.error ? <Problem message={this.state.error.message} /> : this.props.children;
  }
}

function Problem({ message }: { message: string }) {
  return (
    <ReactNative.View style={{ flex: 1, padding: 24, justifyContent: 'center', backgroundColor: '#fff5f5' }}>
      <ReactNative.Text style={{ fontWeight: '700', color: '#b42318', marginBottom: 8 }}>The app stopped</ReactNative.Text>
      <ReactNative.Text style={{ color: '#7a271a', fontFamily: 'monospace' }}>{message}</ReactNative.Text>
    </ReactNative.View>
  );
}

export default function Player() {
  const [state, setState] = React.useState<State>({ kind: 'loading' });
  React.useEffect(() => {
    let stamp = 0;
    readBuild().then((build) => {
      if (!build) return setState({ kind: 'empty' });
      stamp = build.stamp;
      try {
        const exports = makeLoader(build)() as { default?: React.ComponentType };
        if (!exports.default) throw new Error('The app has no main container.');
        setState({ kind: 'app', App: exports.default });
      } catch (e) {
        const message = e instanceof Error ? e.message : String(e);
        postToStudio({ type: 'error', message });
        setState({ kind: 'error', message });
      }
    });
    // Studio stored a newer build: start again from a clean page (timers, saved state, games…).
    // Inside Vi Studio on the web (vi_swap), Studio loads the new build beside this one and swaps.
    const swapped = new URLSearchParams(window.location.search).has('vi_swap');
    let channel: BroadcastChannel | null = null;
    if (!swapped) try {
      channel = new BroadcastChannel('vi-player');
      channel.onmessage = (e) => {
        if (typeof e.data?.stamp === 'number' && e.data.stamp !== stamp) window.location.reload();
      };
    } catch {
      /* old browser: the Reload button still works */
    }
    return () => channel?.close();
  }, []);

  if (state.kind === 'app') {
    const App = state.App;
    return (
      <Catch>
        <App />
      </Catch>
    );
  }
  if (state.kind === 'error') return <Problem message={state.message} />;
  return (
    <ReactNative.View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
      <ReactNative.Text style={{ color: '#888' }}>{state.kind === 'empty' ? 'Open a project in Vi Studio to see it here.' : ''}</ReactNative.Text>
    </ReactNative.View>
  );
}
