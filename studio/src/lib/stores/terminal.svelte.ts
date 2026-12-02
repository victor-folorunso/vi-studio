/** Integrated terminals: one backend PTY per tab; xterm instances live in TerminalView. */
import { api, isTauri, listen } from '$lib/tauri';
import { settings } from './settings.svelte';
import { notify } from './ui.svelte';
import type { UnlistenFn } from '@tauri-apps/api/event';

export interface TermTab {
  /** Frontend key (stable even before the PTY exists). */
  key: number;
  id: number | null;
  title: string;
  shell: string;
  cwd: string | null;
  exited: boolean;
  /** Typed into the shell once it starts. */
  run?: string;
}

type Sink = { write: (d: string) => void; clear: () => void };

let nextKey = 1;

class TerminalStore {
  tabs = $state<TermTab[]>([]);
  active = $state<number | null>(null);
  shells = $state<Array<{ id: string; label: string }>>([]);
  #sinks = new Map<number, Sink>();
  #unlisten = new Map<number, UnlistenFn[]>();
  #buffer = new Map<number, string>();

  async loadShells() {
    if (!isTauri) return;
    try {
      this.shells = await api.termShells();
    } catch {
      /* ignore */
    }
  }

  /** Create a tab; the PTY is spawned when its view mounts and knows its size. */
  create(shell?: string, cwd: string | null = null, run?: string, title?: string) {
    const sh = shell ?? settings.get<string>('terminal.shell') ?? 'powershell';
    const label = title ?? this.shells.find((s) => s.id === sh)?.label ?? sh;
    const t: TermTab = { key: nextKey++, id: null, title: label, shell: sh, cwd, exited: false, run };
    this.tabs.push(t);
    this.active = t.key;
    return t.key;
  }

  async spawn(key: number, cols: number, rows: number) {
    const t = this.tabs.find((x) => x.key === key);
    if (!t || t.id !== null) return;
    if (!isTauri) {
      this.#sinks.get(key)?.write('\x1b[33mTerminals need the Vi Studio desktop app.\x1b[0m\r\n');
      return;
    }
    try {
      t.id = -1; // spawning
      const id = await api.termSpawn(t.cwd, t.shell, cols, rows);
      t.id = id;
      const un1 = await listen<string>(`term://data/${id}`, (d) => {
        const sink = this.#sinks.get(key);
        if (sink) sink.write(d);
        else this.#buffer.set(key, (this.#buffer.get(key) ?? '') + d);
      });
      const un2 = await listen<null>(`term://exit/${id}`, () => {
        t.exited = true;
        this.#sinks.get(key)?.write('\r\n\x1b[90m[process exited]\x1b[0m\r\n');
      });
      this.#unlisten.set(key, [un1, un2]);
      if (t.run) api.termWrite(id, t.run + '\r').catch(() => {});
    } catch (e) {
      t.id = null;
      t.exited = true;
      notify.error(`Could not start the terminal: ${e}`);
      this.#sinks.get(key)?.write(`\x1b[31m${e}\x1b[0m\r\n`);
    }
  }

  attach(key: number, sink: Sink) {
    this.#sinks.set(key, sink);
    const buf = this.#buffer.get(key);
    if (buf) {
      sink.write(buf);
      this.#buffer.delete(key);
    }
  }
  detach(key: number) {
    this.#sinks.delete(key);
  }

  write(key: number, data: string) {
    const t = this.tabs.find((x) => x.key === key);
    if (t?.id != null && t.id >= 0 && !t.exited) api.termWrite(t.id, data).catch(() => {});
  }
  resize(key: number, cols: number, rows: number) {
    const t = this.tabs.find((x) => x.key === key);
    if (t?.id != null && t.id >= 0 && !t.exited) api.termResize(t.id, cols, rows).catch(() => {});
  }
  clear(key = this.active) {
    if (key != null) this.#sinks.get(key)?.clear();
  }
  rename(key: number, title: string) {
    const t = this.tabs.find((x) => x.key === key);
    if (t && title.trim()) t.title = title.trim();
  }

  kill(key = this.active) {
    if (key == null) return;
    const t = this.tabs.find((x) => x.key === key);
    if (t?.id != null && t.id >= 0) api.termKill(t.id).catch(() => {});
    this.#unlisten.get(key)?.forEach((u) => u());
    this.#unlisten.delete(key);
    this.#sinks.delete(key);
    const i = this.tabs.findIndex((x) => x.key === key);
    this.tabs = this.tabs.filter((x) => x.key !== key);
    if (this.active === key) this.active = this.tabs[Math.max(0, i - 1)]?.key ?? null;
  }

  killAll() {
    for (const t of [...this.tabs]) this.kill(t.key);
  }
}

export const terminals = new TerminalStore();
