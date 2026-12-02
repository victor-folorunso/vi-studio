/** Output channels (bottom panel → Output). Lines are batched per animation frame. */

export type Channel = 'preview' | 'compiler' | 'studio';
export const CHANNELS: Array<{ id: Channel; label: string }> = [
  { id: 'preview', label: 'Preview (Expo)' },
  { id: 'compiler', label: 'Vi Compiler' },
  { id: 'studio', label: 'Studio' },
];

export interface ConsoleEntry {
  id: number;
  stream: 'stdout' | 'stderr' | 'system';
  line: string;
  time: string;
}

const MAX_LINES = 4000;
let nextId = 1;

class OutputStore {
  lines = $state.raw<Record<Channel, ConsoleEntry[]>>({ preview: [], compiler: [], studio: [] });
  channel = $state<Channel>('preview');

  #pending: Array<[Channel, ConsoleEntry]> = [];
  #scheduled = false;

  push(channel: Channel, stream: ConsoleEntry['stream'], line: string) {
    const time = new Date().toTimeString().slice(0, 8);
    for (const l of line.split('\n')) this.#pending.push([channel, { id: nextId++, stream, line: l, time }]);
    if (!this.#scheduled) {
      this.#scheduled = true;
      const raf = typeof requestAnimationFrame === 'function' ? requestAnimationFrame : (f: () => void) => setTimeout(f, 16);
      raf(() => this.#flush());
    }
  }

  #flush() {
    this.#scheduled = false;
    const next = { ...this.lines };
    for (const ch of Object.keys(next) as Channel[]) {
      const add = this.#pending.filter(([c]) => c === ch).map(([, e]) => e);
      if (!add.length) continue;
      const merged = next[ch].concat(add);
      next[ch] = merged.length > MAX_LINES ? merged.slice(merged.length - MAX_LINES) : merged;
    }
    this.#pending = [];
    this.lines = next;
  }

  clear(channel: Channel = this.channel) {
    this.lines = { ...this.lines, [channel]: [] };
  }
}

export const output = new OutputStore();
/** Shorthand for Studio's own log channel. */
export const log = (line: string, stream: ConsoleEntry['stream'] = 'system') => output.push('studio', stream, line);
