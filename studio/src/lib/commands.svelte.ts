/**
 * Central command registry. Menus, the command palette and keybindings all go
 * through here: `register()` a command once, then `run(id)` from anywhere.
 *
 * Keybindings use VS Code notation: "Ctrl+Shift+P", chords "Ctrl+K Ctrl+O".
 * User overrides (Keyboard Shortcuts editor) are stored in `keybindings.json`.
 */
import { configLoad, configSave } from '$lib/tauri';

export interface Command {
  id: string;
  title: string;
  category?: string;
  /** Default keybinding (VS Code notation). */
  keybinding?: string;
  /** Hidden from the palette (still runnable). */
  hidden?: boolean;
  /**
   * When the editor (Monaco) has focus, let Monaco handle this key instead
   * (e.g. Ctrl+F, Ctrl+Z, Ctrl+/).
   */
  editorOwns?: boolean;
  run: (...args: unknown[]) => unknown;
}

class CommandRegistry {
  all = $state.raw<Command[]>([]);
  /** id → user keybinding ('' = removed). */
  overrides = $state<Record<string, string>>({});
  recent = $state<string[]>([]);
  #pendingChord: string | null = null;
  #chordTimer: ReturnType<typeof setTimeout> | undefined;
  /** Shown in the status bar while waiting for the second key of a chord. */
  chordHint = $state<string | null>(null);

  register(cmds: Command[]) {
    const ids = new Set(cmds.map((c) => c.id));
    this.all = [...this.all.filter((c) => !ids.has(c.id)), ...cmds];
  }

  get(id: string) {
    return this.all.find((c) => c.id === id);
  }

  keybindingOf(id: string): string | undefined {
    if (id in this.overrides) return this.overrides[id] || undefined;
    return this.get(id)?.keybinding;
  }

  async run(id: string, ...args: unknown[]) {
    const c = this.get(id);
    if (!c) return;
    this.recent = [id, ...this.recent.filter((r) => r !== id)].slice(0, 20);
    try {
      await c.run(...args);
    } catch (e) {
      console.error(`[command ${id}]`, e);
      const { notify } = await import('$lib/stores/ui.svelte');
      notify.error(`${c.title}: ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  /** Global keydown (capture phase). Returns true when handled. */
  handleKey(e: KeyboardEvent, editorFocused: boolean, terminalFocused: boolean): boolean {
    const key = eventToKey(e);
    if (!key) return false;
    if (this.#pendingChord) {
      const chord = `${this.#pendingChord} ${key}`;
      this.#clearChord();
      const c = this.#find(chord);
      if (c) {
        e.preventDefault();
        e.stopPropagation();
        this.run(c.id);
        return true;
      }
      return false;
    }
    if (this.all.some((c) => this.keybindingOf(c.id)?.startsWith(key + ' '))) {
      // First half of a chord. Monaco's own Ctrl+K chords are registered as commands too
      // (see editor commands), so we always take it.
      e.preventDefault();
      e.stopPropagation();
      this.#pendingChord = key;
      this.chordHint = `(${key}) was pressed. Waiting for second key of chord…`;
      this.#chordTimer = setTimeout(() => this.#clearChord(), 2000);
      return true;
    }
    const c = this.#find(key);
    if (!c) return false;
    if (c.editorOwns && editorFocused) return false;
    // Inside the terminal, plain Ctrl+C/V etc. belong to the shell; only app-level shortcuts pass.
    if (terminalFocused && !key.includes('+')) return false;
    e.preventDefault();
    e.stopPropagation();
    this.run(c.id);
    return true;
  }

  #find(key: string) {
    return this.all.find((c) => normalize(this.keybindingOf(c.id)) === normalize(key));
  }

  #clearChord() {
    this.#pendingChord = null;
    this.chordHint = null;
    clearTimeout(this.#chordTimer);
  }

  async loadOverrides() {
    try {
      const raw = await configLoad('keybindings');
      if (raw) this.overrides = JSON.parse(raw);
    } catch {
      try {
        const raw = localStorage.getItem('vi-studio.keybindings');
        if (raw) this.overrides = JSON.parse(raw);
      } catch {
        /* ignore */
      }
    }
  }

  async setKeybinding(id: string, key: string | null) {
    if (key === null) delete this.overrides[id];
    else this.overrides[id] = key;
    const json = JSON.stringify($state.snapshot(this.overrides), null, 2);
    try {
      await configSave('keybindings', json);
    } catch {
      try {
        localStorage.setItem('vi-studio.keybindings', json);
      } catch {
        /* ignore */
      }
    }
  }
}

function normalize(k: string | undefined) {
  return (k ?? '').toLowerCase().replace(/\s+/g, ' ').trim();
}

const KEY_NAMES: Record<string, string> = {
  ' ': 'Space', ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right',
  Escape: 'Escape', Enter: 'Enter', Backspace: 'Backspace', Delete: 'Delete', Tab: 'Tab',
  PageUp: 'PageUp', PageDown: 'PageDown', Home: 'Home', End: 'End', Insert: 'Insert',
};

/** KeyboardEvent → "Ctrl+Shift+P". Uses `code` for letters/digits so Shift doesn't change them. */
export function eventToKey(e: KeyboardEvent): string | null {
  if (['Control', 'Shift', 'Alt', 'Meta'].includes(e.key)) return null;
  let k: string;
  if (/^Key[A-Z]$/.test(e.code)) k = e.code.slice(3);
  else if (/^Digit\d$/.test(e.code)) k = e.code.slice(5);
  else if (e.code === 'Backquote') k = '`';
  else if (e.code === 'Equal') k = '=';
  else if (e.code === 'Minus') k = '-';
  else if (e.code === 'Comma') k = ',';
  else if (e.code === 'Period') k = '.';
  else if (e.code === 'Slash') k = '/';
  else if (e.code === 'Backslash') k = '\\';
  else if (e.code === 'BracketLeft') k = '[';
  else if (e.code === 'BracketRight') k = ']';
  else if (e.code === 'NumpadAdd') k = '=';
  else if (e.code === 'NumpadSubtract') k = '-';
  else if (/^F\d{1,2}$/.test(e.key)) k = e.key;
  else k = KEY_NAMES[e.key] ?? (e.key.length === 1 ? e.key.toUpperCase() : e.key);
  const mods = [e.ctrlKey || e.metaKey ? 'Ctrl' : '', e.shiftKey ? 'Shift' : '', e.altKey ? 'Alt' : ''].filter(Boolean);
  return [...mods, k].join('+');
}

export const commands = new CommandRegistry();
