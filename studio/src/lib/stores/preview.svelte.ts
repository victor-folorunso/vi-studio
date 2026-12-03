/** Live preview: Expo dev server status, device frame, and pushing compiled files. */
import { api, listen, isTauri, isWeb, type NodeInfo, type PreviewStatus, type LogLine } from '$lib/tauri';
import { output } from './console.svelte';
import { notify } from './ui.svelte';
import { settings } from './settings.svelte';
import ConsoleWorker from '$lib/editor/console.worker?worker';

export interface ConsoleLine {
  kind: 'out' | 'warn' | 'err';
  text: string;
}
export type ConsoleStatus = 'idle' | 'running' | 'done' | 'error' | 'stopped';
const MAX_LINES = 5000;

export interface Device {
  id: string;
  label: string;
  w: number;
  h: number;
  radius: number;
  bezel: number;
  notch: 'island' | 'notch' | 'camera';
  statusBar: number;
  homeBar: number;
}

export const DEVICES: Device[] = [
  { id: 'phone', label: 'Phone (390×844)', w: 390, h: 844, radius: 54, bezel: 13, notch: 'island', statusBar: 47, homeBar: 26 },
  { id: 'small', label: 'Small phone (360×780)', w: 360, h: 780, radius: 40, bezel: 12, notch: 'notch', statusBar: 40, homeBar: 22 },
  { id: 'large', label: 'Large phone (430×932)', w: 430, h: 932, radius: 58, bezel: 14, notch: 'island', statusBar: 50, homeBar: 28 },
  { id: 'tablet', label: 'Tablet (820×1180)', w: 820, h: 1180, radius: 28, bezel: 22, notch: 'camera', statusBar: 28, homeBar: 22 },
];

const EMPTY: PreviewStatus = { state: 'stopped', webUrl: null, expUrl: null, port: null, tunnel: false, message: null, errorKind: null };

class PreviewStore {
  status = $state<PreviewStatus>({ ...EMPTY });
  node = $state<NodeInfo | null>(null);
  deviceId = $state('phone');
  rotated = $state(false);
  /** User zoom on top of fit-to-panel (1 = fit). */
  zoom = $state(1);
  reloadKey = $state(0);
  /** Errors in the preview entry file; the phone keeps the last good build meanwhile. */
  errorCount = $state(0);
  firstErrorLine = $state<number | null>(null);
  /** Last successfully compiled files of the entry, pushed again when the server comes up. */
  lastGood: Record<string, string> | null = null;
  projectDir: string | null = null;
  #wasRunning = false;

  get device() {
    return DEVICES.find((d) => d.id === this.deviceId) ?? DEVICES[0];
  }
  get running() {
    return this.status.state === 'running';
  }
  get busy() {
    return this.status.state === 'starting' || this.status.state === 'installing';
  }
  get active() {
    return this.running || this.busy;
  }

  async init() {
    this.deviceId = settings.get<string>('preview.device') ?? 'phone';
    await listen<PreviewStatus>('preview://status', (s) => this.#onStatus(s));
    await listen<LogLine>('preview://log', (l) => output.push('preview', l.stream, l.line));
    if (!isTauri) return;
    try {
      this.status = await api.previewStatus();
      this.node = await api.checkNode();
    } catch (e) {
      output.push('studio', 'stderr', `Preview init failed: ${e}`);
    }
  }

  #onStatus(s: PreviewStatus) {
    this.status = s;
    if (s.state === 'running' && !this.#wasRunning) {
      this.#wasRunning = true;
      if (this.lastGood) this.write(this.lastGood);
      this.reloadKey++;
    }
    if (s.state !== 'running') this.#wasRunning = false;
    if (s.state === 'error' && s.message) {
      if (s.errorKind === 'node-missing') this.node = { node: null, npm: null, npx: null };
      notify.error(s.message);
    }
  }

  async start() {
    // On the web the preview runs in the browser and needs no project (Try it in a lesson).
    if (!this.projectDir && !isWeb) {
      notify.warn('Open a project folder first to start the preview.');
      return;
    }
    output.channel = 'preview';
    await api.previewStart(this.projectDir ?? '');
  }

  async stop() {
    await api.previewStop();
  }

  async restart() {
    await this.stop();
    await this.start();
  }

  async toggle() {
    if (this.active) await this.stop();
    else await this.start();
  }

  async setTunnel(on: boolean) {
    this.status.tunnel = on;
    await api.previewTunnel(on);
  }

  async write(files: Record<string, string>) {
    this.lastGood = files;
    if (!this.running || (!this.projectDir && !isWeb)) return;
    try {
      const written = await api.previewWrite(this.projectDir ?? '', files);
      if (written.length) output.push('preview', 'system', `↻ Updated ${written.join(', ')}`);
    } catch (e) {
      output.push('preview', 'stderr', `Could not write preview files: ${e}`);
    }
  }

  // ── Inspect ───────────────────────────────────────────────────────────────

  /** Container the editor points at (outlined on the phone). */
  highlight = $state<string | null>(null);
  /** File of the first error (an imported file can hold it). */
  firstErrorFile = $state<string | null>(null);
  /** Inspect mode: hover the phone to outline, click to jump to the code. */
  inspecting = $state(false);
  /** Container hovered on the phone while inspecting. */
  hovered = $state<string | null>(null);
  /** Container last clicked on the phone. */
  picked = $state<string | null>(null);
  /** Move mode: press and drag containers on the phone to move them in the code (turns Inspect on). */
  moving = $state(false);
  /** Layout menu opened by right-clicking a container while inspecting (window coordinates). */
  menu = $state<{ name: string; path: string; count: number; repeated: boolean; x: number; y: number } | null>(null);

  // ── Console programs (main name():) run right here, without Expo ──────────

  /** The compiled console program of the preview entry; null when the entry is an app. */
  consoleScript = $state<string | null>(null);
  consoleLines = $state<ConsoleLine[]>([]);
  consoleStatus = $state<ConsoleStatus>('idle');
  consoleMs = $state<number | null>(null);
  #consoleWorker: Worker | null = null;
  #consoleTimer: ReturnType<typeof setTimeout> | undefined;

  /** The entry compiled: show its console (and run it) or go back to the phone app. */
  setEntryKind(kind: 'app' | 'console' | null, script: string | null) {
    if (kind !== 'console' || !script) {
      if (this.consoleScript !== null) this.stopConsole('idle');
      this.consoleScript = null;
      return;
    }
    const changed = script !== this.consoleScript;
    this.consoleScript = script;
    if (changed) this.runConsole();
  }

  runConsole() {
    const script = this.consoleScript;
    if (!script) return;
    this.#consoleWorker?.terminate();
    clearTimeout(this.#consoleTimer);
    this.consoleLines = [];
    this.consoleStatus = 'running';
    this.consoleMs = null;
    let w: Worker;
    try {
      w = new ConsoleWorker();
    } catch (e) {
      this.consoleLines = [{ kind: 'err', text: `Could not start the console: ${e}` }];
      this.consoleStatus = 'error';
      return;
    }
    this.#consoleWorker = w;
    let pending: ConsoleLine[] = [];
    let flushQueued = false;
    const flush = () => {
      flushQueued = false;
      if (!pending.length) return;
      const next = [...this.consoleLines, ...pending];
      this.consoleLines = next.length > MAX_LINES ? next.slice(-MAX_LINES) : next;
      pending = [];
    };
    const push = (l: ConsoleLine) => {
      pending.push(l);
      if (!flushQueued) {
        flushQueued = true;
        requestAnimationFrame(flush);
      }
    };
    w.onmessage = (e: MessageEvent<{ type: string; line?: string; message?: string; ms?: number }>) => {
      if (w !== this.#consoleWorker) return;
      const m = e.data;
      if (m.type === 'line') push({ kind: 'out', text: m.line ?? '' });
      else if (m.type === 'warn') push({ kind: 'warn', text: m.line ?? '' });
      else if (m.type === 'error') {
        push({ kind: 'err', text: `Error: ${m.message}` });
        flush();
        this.#finish('error');
      } else if (m.type === 'done') {
        flush();
        this.consoleMs = m.ms ?? null;
        this.#finish('done');
      }
    };
    w.onerror = (e) => {
      if (w !== this.#consoleWorker) return;
      push({ kind: 'err', text: `Error: ${e.message}` });
      flush();
      this.#finish('error');
    };
    w.postMessage({ script });
  }

  #finish(status: ConsoleStatus) {
    this.consoleStatus = status;
    // Keep the worker only while a wait_sec() might still print; programs that end are done.
    this.#consoleWorker?.terminate();
    this.#consoleWorker = null;
  }

  stopConsole(status: ConsoleStatus = 'stopped') {
    this.#consoleWorker?.terminate();
    this.#consoleWorker = null;
    clearTimeout(this.#consoleTimer);
    if (this.consoleStatus === 'running' || status === 'idle') this.consoleStatus = status;
  }

  setDevice(id: string) {
    this.deviceId = id;
    settings.set('preview.device', id);
  }
}

export const preview = new PreviewStore();
