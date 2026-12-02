/**
 * Settings with defaults + schema (drives the Settings UI). Stored as JSON in the
 * app config dir (`settings.json`), falling back to localStorage in a browser.
 */
import { configLoad, configSave } from '$lib/tauri';

export type SettingType = 'number' | 'boolean' | 'enum' | 'string' | 'list';

export interface SettingDef {
  key: string;
  group: 'Editor' | 'Files' | 'Preview' | 'Terminal' | 'Appearance';
  title: string;
  description: string;
  type: SettingType;
  default: unknown;
  options?: Array<{ value: string; label: string }>;
  min?: number;
  max?: number;
}

export const SCHEMA: SettingDef[] = [
  { key: 'editor.fontSize', group: 'Editor', title: 'Font size', description: 'Editor font size in pixels (Ctrl+= / Ctrl+- to zoom).', type: 'number', default: 14, min: 8, max: 40 },
  { key: 'editor.fontFamily', group: 'Editor', title: 'Font family', description: 'Editor font.', type: 'string', default: "'DM Mono', 'Cascadia Code', Consolas, monospace" },
  { key: 'editor.tabSize', group: 'Editor', title: 'Tab size', description: 'Spaces per indent level.', type: 'number', default: 2, min: 1, max: 8 },
  { key: 'editor.columnSelection', group: 'Editor', title: 'Column selection', description: 'Drag to select a rectangular block instead of lines.', type: 'boolean', default: false },
  { key: 'editor.acceptSuggestionOnEnter', group: 'Editor', title: 'Accept suggestion on Enter', description: 'Tab always accepts a suggestion. Off: Enter starts a new line and closes the list.', type: 'enum', default: 'off', options: [{ value: 'off', label: 'Off (Tab only)' }, { value: 'on', label: 'On' }, { value: 'smart', label: 'Smart (only when it changes the text)' }] },
  { key: 'editor.nestContainers', group: 'Editor', title: 'Nest single-use containers', description: 'Format Document moves a container used by only one parent inside that parent.', type: 'boolean', default: true },
  { key: 'editor.wordWrap', group: 'Editor', title: 'Word wrap', description: 'Wrap long lines (Alt+Z).', type: 'enum', default: 'off', options: [{ value: 'off', label: 'Off' }, { value: 'on', label: 'On' }] },
  { key: 'editor.minimap', group: 'Editor', title: 'Minimap', description: 'Show the code overview on the right.', type: 'boolean', default: true },
  { key: 'editor.renderWhitespace', group: 'Editor', title: 'Render whitespace', description: 'Show spaces and tabs.', type: 'enum', default: 'selection', options: [{ value: 'none', label: 'None' }, { value: 'selection', label: 'In selection' }, { value: 'boundary', label: 'Boundary' }, { value: 'all', label: 'All' }] },
  { key: 'editor.stickyScroll', group: 'Editor', title: 'Sticky scroll', description: 'Keep container and function headers visible while scrolling.', type: 'boolean', default: true },
  { key: 'editor.bracketPairColorization', group: 'Editor', title: 'Bracket pair colours', description: 'Colour matching brackets.', type: 'boolean', default: true },
  { key: 'editor.formatOnSave', group: 'Editor', title: 'Format on save', description: 'Format .vi files when saving.', type: 'boolean', default: false },
  { key: 'editor.lineNumbers', group: 'Editor', title: 'Line numbers', description: 'Show line numbers.', type: 'enum', default: 'on', options: [{ value: 'on', label: 'On' }, { value: 'relative', label: 'Relative' }, { value: 'off', label: 'Off' }] },
  { key: 'files.autoSave', group: 'Files', title: 'Auto save', description: 'Save files automatically.', type: 'enum', default: 'off', options: [{ value: 'off', label: 'Off' }, { value: 'afterDelay', label: 'After delay' }, { value: 'onFocusChange', label: 'On focus change' }] },
  { key: 'files.autoSaveDelay', group: 'Files', title: 'Auto save delay', description: 'Milliseconds after the last edit (After delay mode).', type: 'number', default: 1000, min: 200, max: 60000 },
  { key: 'files.trimTrailingWhitespace', group: 'Files', title: 'Trim trailing whitespace', description: 'Remove spaces at line ends when saving.', type: 'boolean', default: true },
  { key: 'files.insertFinalNewline', group: 'Files', title: 'Insert final newline', description: 'End files with a newline when saving.', type: 'boolean', default: true },
  { key: 'files.exclude', group: 'Files', title: 'Excluded names', description: 'File and folder names hidden from the Explorer, search and Quick Open.', type: 'list', default: ['.vi', 'node_modules', '.git', '.expo', 'Thumbs.db', '.DS_Store'] },
  { key: 'files.updateImportsOnMove', group: 'Files', title: 'Update imports on move', description: 'When a .vi file or folder is moved or renamed, update the import lines that point at it.', type: 'enum', default: 'prompt', options: [{ value: 'prompt', label: 'Ask' }, { value: 'always', label: 'Always' }, { value: 'never', label: 'Never' }] },
  { key: 'files.confirmDelete', group: 'Files', title: 'Confirm delete', description: 'Ask before moving files to the Recycle Bin.', type: 'boolean', default: true },
  { key: 'preview.autoStart', group: 'Preview', title: 'Auto-start preview', description: 'Start the phone preview when a project opens.', type: 'boolean', default: false },
  { key: 'preview.device', group: 'Preview', title: 'Device', description: 'Default device frame.', type: 'enum', default: 'phone', options: [{ value: 'phone', label: 'Phone (390×844)' }, { value: 'small', label: 'Small phone (360×780)' }, { value: 'large', label: 'Large phone (430×932)' }, { value: 'tablet', label: 'Tablet (820×1180)' }] },
  { key: 'terminal.shell', group: 'Terminal', title: 'Default shell', description: 'Shell for new terminals.', type: 'enum', default: 'powershell', options: [{ value: 'powershell', label: 'PowerShell' }, { value: 'cmd', label: 'Command Prompt' }, { value: 'gitbash', label: 'Git Bash' }] },
  { key: 'terminal.fontSize', group: 'Terminal', title: 'Terminal font size', description: 'Font size in the terminal.', type: 'number', default: 13, min: 8, max: 32 },
  { key: 'appearance.theme', group: 'Appearance', title: 'Theme', description: 'Colour theme.', type: 'enum', default: 'dark', options: [{ value: 'dark', label: 'Dark' }, { value: 'light', label: 'Light' }, { value: 'system', label: 'Follow system' }] },
];

export type SettingsValues = Record<string, unknown>;

const LS_KEY = 'vi-studio.settings';

class SettingsStore {
  values = $state<SettingsValues>(Object.fromEntries(SCHEMA.map((d) => [d.key, d.default])));
  loaded = $state(false);
  /** Resolved theme (system preference applied). */
  systemDark = $state(true);
  #timer: ReturnType<typeof setTimeout> | undefined;

  get<T>(key: string): T {
    return this.values[key] as T;
  }

  set(key: string, value: unknown) {
    this.values[key] = value;
    this.persist();
  }

  reset(key: string) {
    const d = SCHEMA.find((s) => s.key === key);
    if (d) this.set(key, structuredClone(d.default));
  }

  get theme(): 'dark' | 'light' {
    const t = this.values['appearance.theme'];
    if (t === 'system') return this.systemDark ? 'dark' : 'light';
    return t === 'light' ? 'light' : 'dark';
  }

  async load() {
    try {
      const mq = window.matchMedia('(prefers-color-scheme: dark)');
      this.systemDark = mq.matches;
      mq.addEventListener('change', (e) => (this.systemDark = e.matches));
    } catch {
      /* ignore */
    }
    let raw: string | null = null;
    try {
      raw = await configLoad('settings');
    } catch {
      try {
        raw = localStorage.getItem(LS_KEY);
      } catch {
        /* ignore */
      }
    }
    if (raw) {
      try {
        const parsed = JSON.parse(raw) as SettingsValues;
        for (const [k, v] of Object.entries(parsed)) this.values[k] = v;
      } catch {
        /* corrupt file: keep defaults */
      }
    }
    this.loaded = true;
  }

  /** Replace everything from JSON text (Settings → Edit as JSON). Throws on invalid JSON. */
  replaceJson(text: string) {
    const parsed = JSON.parse(text);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('Settings must be a JSON object');
    for (const d of SCHEMA) this.values[d.key] = d.key in parsed ? parsed[d.key] : d.default;
    this.persist();
  }

  toJson(): string {
    return JSON.stringify($state.snapshot(this.values), null, 2);
  }

  persist() {
    clearTimeout(this.#timer);
    this.#timer = setTimeout(async () => {
      const json = this.toJson();
      try {
        await configSave('settings', json);
      } catch {
        try {
          localStorage.setItem(LS_KEY, json);
        } catch {
          /* ignore */
        }
      }
    }, 300);
  }
}

export const settings = new SettingsStore();
