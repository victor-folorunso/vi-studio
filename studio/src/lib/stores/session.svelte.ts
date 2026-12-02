/**
 * Session restore + hot exit.
 *  - session.json: last folder, and per folder: open tabs per group, active tab,
 *    cursor/scroll view states, expanded tree folders, layout, terminal count.
 *  - backup.json: unsaved buffers, written every few seconds, restored after a crash or close.
 */
import { configLoad, configSave } from '$lib/tauri';
import { layout, type LayoutState } from './layout.svelte';
import { notify } from './ui.svelte';

interface FolderSession {
  groups: Array<{ tabs: Array<{ kind: string; path?: string; lessonId?: string }>; active: number }>;
  activeGroup: number;
  views: Record<string, unknown>;
  expanded: Record<string, boolean>;
  terminals: string[];
}

interface SessionFile {
  lastFolder: string | null;
  layout?: Partial<LayoutState>;
  folders: Record<string, FolderSession>;
}

async function load<T>(name: string, fallback: T): Promise<T> {
  try {
    const raw = await configLoad(name);
    if (raw) return JSON.parse(raw) as T;
  } catch {
    try {
      const raw = localStorage.getItem(`vi-studio.${name}`);
      if (raw) return JSON.parse(raw) as T;
    } catch {
      /* ignore */
    }
  }
  return fallback;
}

async function store(name: string, value: unknown) {
  const json = JSON.stringify(value);
  try {
    await configSave(name, json);
  } catch {
    try {
      localStorage.setItem(`vi-studio.${name}`, json);
    } catch {
      /* ignore */
    }
  }
}

class SessionStore {
  data: SessionFile = { lastFolder: null, folders: {} };
  #backupTimer: ReturnType<typeof setInterval> | undefined;
  #lastBackup = '';

  async load() {
    this.data = await load<SessionFile>('session', { lastFolder: null, folders: {} });
    if (this.data.layout) layout.apply(this.data.layout);
  }

  async save() {
    const { workspace } = await import('./workspace.svelte');
    const { editor } = await import('./editor.svelte');
    const { terminals } = await import('./terminal.svelte');
    const folder = workspace.info?.path ?? null;
    this.data.lastFolder = folder;
    this.data.layout = $state.snapshot(layout.s);
    if (folder) {
      const views: Record<string, unknown> = {};
      for (const [k, v] of editor.viewStates) if (v) views[k] = v;
      // Current view states of visible editors.
      for (const [gid, ed] of editor.editors) {
        const g = editor.groups.find((x) => x.id === gid);
        const t = g?.tabs.find((x) => x.id === g.active);
        if (t?.path) views[`${gid}:${t.path}`] = ed.saveViewState();
      }
      this.data.folders[folder] = {
        groups: editor.groups.map((g) => ({
          tabs: g.tabs.filter((t) => t.kind !== 'playground' && t.kind !== 'binary').map((t) => ({ kind: t.kind, path: t.path, lessonId: t.lessonId })),
          active: Math.max(0, g.tabs.findIndex((t) => t.id === g.active)),
        })),
        activeGroup: Math.max(0, editor.groups.findIndex((g) => g.id === editor.activeGroup)),
        views: Object.fromEntries(Object.entries(views).map(([k, v]) => [k.replace(/^\d+:/, ''), v])),
        expanded: $state.snapshot(workspace.expanded),
        terminals: terminals.tabs.map((t) => t.shell),
      };
    }
    await store('session', this.data);
  }

  /** After a folder opens: tabs, view states, tree, terminals, then unsaved backups. */
  async restoreFor(folder: string) {
    const { workspace } = await import('./workspace.svelte');
    const { editor } = await import('./editor.svelte');
    const { terminals } = await import('./terminal.svelte');
    const s = this.data.folders[folder];
    if (s) {
      for (const [dir, open] of Object.entries(s.expanded ?? {})) if (open) await workspace.toggle(dir, true);
      for (const [k, v] of Object.entries(s.views ?? {})) editor.viewStates.set(k, v as never);
      for (let gi = 0; gi < s.groups.length; gi++) {
        const g = s.groups[gi];
        if (gi > 0) editor.split();
        const groupId = editor.groups[gi]?.id ?? editor.activeGroup;
        for (const t of g.tabs) {
          if (t.kind === 'lesson' && t.lessonId) editor.openLesson(t.lessonId, groupId);
          else if (t.kind === 'settings') editor.openSettings();
          else if (t.kind === 'keybindings') editor.openKeybindings();
          else if (t.kind === 'markdown' && t.path) editor.openMarkdownPreview(t.path);
          else if (t.path) await editor.openFile(t.path, { pinned: true, group: groupId });
        }
        const grp = editor.groups[gi];
        if (grp && grp.tabs[g.active]) grp.active = grp.tabs[g.active].id;
      }
      // Remove empty groups created by split() when a group had no restorable tabs.
      editor.groups = editor.groups.filter((g, i) => g.tabs.length || i === 0);
      const ag = editor.groups[s.activeGroup] ?? editor.groups[0];
      editor.activeGroup = ag.id;
      for (const shell of s.terminals ?? []) terminals.create(shell);
    }
    const backup = await load<Record<string, Record<string, string>>>('backup', {});
    const buffers = backup[folder];
    if (buffers && Object.keys(buffers).length) {
      for (const [p, text] of Object.entries(buffers)) {
        await editor.restoreBuffer(p, text);
        if (!editor.allTabs().some((t) => t.path === p)) await editor.openFile(p, { pinned: true });
      }
      notify.info(`Restored unsaved changes in ${Object.keys(buffers).length} file(s).`);
    }
  }

  startHotExit() {
    clearInterval(this.#backupTimer);
    this.#backupTimer = setInterval(() => this.backupNow(), 4000);
  }

  async backupNow() {
    const { workspace } = await import('./workspace.svelte');
    const { editor } = await import('./editor.svelte');
    const folder = workspace.info?.path;
    if (!folder) return;
    const buffers = editor.dirtyBuffers();
    const backup = await load<Record<string, Record<string, string>>>('backup', {});
    backup[folder] = buffers;
    const json = JSON.stringify(backup);
    if (json === this.#lastBackup) return;
    this.#lastBackup = json;
    await store('backup', backup);
  }

  async clearBackup() {
    const { workspace } = await import('./workspace.svelte');
    const folder = workspace.info?.path;
    const backup = await load<Record<string, Record<string, string>>>('backup', {});
    if (folder) delete backup[folder];
    this.#lastBackup = '';
    await store('backup', backup);
  }
}

export const session = new SessionStore();
