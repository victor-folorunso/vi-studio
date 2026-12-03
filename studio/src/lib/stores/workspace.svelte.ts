/**
 * Workspace: the open folder, the Explorer tree (lazy), selection, clipboard,
 * file operations and the filesystem watcher.
 */
import { viService } from '$lib/editor/vi-service';
import { entryOf } from '$lib/editor/entry';
import { service } from '@vi/compiler';
import { api, isTauri, isWeb, listen, pickFolder, pickFile, revealInOs, clipboardWrite, type ProjectInfo, type DirEntry } from '$lib/tauri';
import { settings } from './settings.svelte';
import { notify } from './ui.svelte';
import { choice, dialogs, errMsg } from './dialogs.svelte';
import { log } from './console.svelte';
import { editor } from './editor.svelte';
import { preview } from './preview.svelte';
import { terminals } from './terminal.svelte';
import { session } from './session.svelte';

export interface InlineEdit {
  mode: 'create' | 'rename';
  /** Folder the new entry goes into (create) / the entry's folder (rename). */
  parent: string;
  isDir: boolean;
  /** Path being renamed. */
  path?: string;
  value: string;
  error?: string | null;
}

const ILLEGAL = /[\\/:*?"<>|]/;
const RECENT_FILES = 'vi-studio.recent-files';

export function parentOf(p: string) {
  const i = p.lastIndexOf('/');
  return i < 0 ? '' : p.slice(0, i);
}
export function baseName(p: string) {
  return p.slice(p.lastIndexOf('/') + 1);
}
export function joinPath(dir: string, name: string) {
  return dir ? `${dir}/${name}` : name;
}

/** Files the compiler reads: .vi files, and the .js / .ts / .tsx files in src/ (piece 32). */
const isCodeFile = (p: string): boolean => /\.vi$/i.test(p) || (/^src\/.*\.(jsx?|tsx?)$/i.test(p) && !/\.d\.ts$/i.test(p));

class Workspace {
  info = $state<ProjectInfo | null>(null);
  /** Folder path ('' = root) → its entries, once loaded. */
  dirs = $state<Record<string, DirEntry[]>>({});
  expanded = $state<Record<string, boolean>>({});
  selection = $state<string[]>([]);
  focused = $state<string | null>(null);
  edit = $state<InlineEdit | null>(null);
  clipboard = $state<{ paths: string[]; cut: boolean } | null>(null);
  filter = $state('');
  recent = $state.raw<ProjectInfo[]>([]);
  recentFiles = $state.raw<string[]>([]);
  /** The open folder has no .vi file yet: the Explorer offers "Create blank project". */
  noViFiles = $state(false);
  /** All files (Quick Open), refreshed lazily. */
  #allFiles: string[] | null = null;

  get exclude(): string[] {
    return settings.get<string[]>('files.exclude') ?? [];
  }

  async init() {
    await listen<string[]>('fs://changed', (paths) => this.#onChanged(paths));
    await this.loadRecent();
  }

  async loadRecent() {
    this.recent = await api.recentList().catch(() => []);
    try {
      this.recentFiles = JSON.parse(localStorage.getItem(RECENT_FILES) ?? '[]');
    } catch {
      this.recentFiles = [];
    }
  }

  // ── Open / close ──────────────────────────────────────────────────────────

  async open(path: string, opts: { restore?: boolean } = {}) {
    if (!(await editor.confirmCloseAll())) return false;
    try {
      if (preview.active) await preview.stop().catch(() => {});
      editor.closeAllNow();
      terminals.killAll();
      const info = await api.projectOpen(path);
      this.info = info;
      this.dirs = {};
      this.expanded = {};
      this.selection = [];
      this.#allFiles = null;
      preview.projectDir = info.path;
      preview.lastGood = null;
      await this.loadDir('');
      await api.watch().catch((e) => log(`File watcher unavailable: ${e}`, 'stderr'));
      await this.syncViFiles(true);
      await this.syncAssets();
      await this.loadRecent();
      log(`Opened ${info.path}`);
      if (opts.restore !== false) await session.restoreFor(info.path);
      if (!editor.allTabs().length) {
        const entry = entryOf((p) => viService.files.has(p));
        if (entry) await editor.openFile(entry, { pinned: true });
      }
      if (isWeb || settings.get<boolean>('preview.autoStart')) preview.start().catch(() => {});
      return true;
    } catch (e) {
      notify.error(`Could not open the folder: ${errMsg(e)}`);
      return false;
    }
  }

  async openFolderDialog() {
    if (isWeb) return this.openProjectFile();
    try {
      const p = await pickFolder('Open Folder');
      if (p) await this.open(p);
    } catch (e) {
      notify.error(errMsg(e));
    }
  }

  /** Open File: opens the file's folder as the workspace (Studio works on folders), then the file. */
  async openFileDialog() {
    if (isWeb) return this.openProjectFile();
    try {
      const p = await pickFile('Open File');
      if (p) await this.openExternalPath(p);
    } catch (e) {
      notify.error(errMsg(e));
    }
  }

  /** A path from the OS (CLI arg, drop, Open File): folder → open; file → open its folder (if needed) + the file. */
  async openExternalPath(abs: string) {
    const norm = abs.replace(/\\/g, '/');
    const info = await this.#isDir(abs);
    if (info) return this.open(abs);
    const root = this.info?.path.replace(/\\/g, '/');
    if (root && norm.toLowerCase().startsWith(root.toLowerCase() + '/')) {
      await editor.openFile(norm.slice(root.length + 1), { pinned: true });
    } else {
      const dir = norm.slice(0, norm.lastIndexOf('/'));
      if (await this.open(dir)) await editor.openFile(baseName(norm), { pinned: true });
    }
    this.#rememberFile(abs);
  }

  async #isDir(abs: string): Promise<boolean> {
    try {
      return await api.pathIsDir(abs);
    } catch {
      // Not in Tauri (browser dev mode): guess from the extension.
      return !/\.[A-Za-z0-9]{1,6}$/.test(abs);
    }
  }

  #rememberFile(abs: string) {
    this.recentFiles = [abs, ...this.recentFiles.filter((f) => f !== abs)].slice(0, 15);
    try {
      localStorage.setItem(RECENT_FILES, JSON.stringify(this.recentFiles));
    } catch {
      /* ignore */
    }
  }

  async close() {
    if (!(await editor.confirmCloseAll())) return;
    await session.save();
    if (preview.active) await preview.stop().catch(() => {});
    editor.closeAllNow();
    terminals.killAll();
    await api.unwatch().catch(() => {});
    await api.projectClose().catch(() => {});
    this.info = null;
    this.dirs = {};
    preview.projectDir = null;
    await this.loadRecent();
  }

  async newProject(template: string, name: string, parent: string) {
    try {
      const info = await api.projectCreate(parent, name, template);
      await this.open(info.path, { restore: false });
    } catch (e) {
      notify.error(errMsg(e));
    }
  }

  /** Turn the open (empty) folder into a Vi project from a template, then open src/main.vi. */
  async initProject(template?: string) {
    if (!this.info) return;
    try {
      await api.projectInit(template);
      this.#allFiles = null;
      await this.loadDir('');
      await this.syncViFiles(true);
      await this.syncAssets();
      await editor.openFile(entryOf((p) => viService.files.has(p)) ?? 'src/main.vi', { pinned: true });
      if (isWeb || settings.get<boolean>('preview.autoStart')) preview.start().catch(() => {});
    } catch (e) {
      notify.error(errMsg(e));
    }
  }

  // ── Tree ──────────────────────────────────────────────────────────────────

  async loadDir(dir: string) {
    if (!this.info) return;
    try {
      const entries = await api.listDir(dir, this.exclude);
      this.dirs[dir] = entries;
    } catch (e) {
      if (dir) delete this.dirs[dir];
      else notify.error(`Could not list the folder: ${errMsg(e)}`);
    }
  }

  async toggle(dir: string, open?: boolean) {
    const next = open ?? !this.expanded[dir];
    this.expanded[dir] = next;
    if (next && !this.dirs[dir]) await this.loadDir(dir);
  }

  async expandTo(path: string) {
    const parts = path.split('/');
    let cur = '';
    for (let i = 0; i < parts.length - 1; i++) {
      cur = joinPath(cur, parts[i]);
      await this.toggle(cur, true);
    }
  }

  collapseAll() {
    this.expanded = {};
  }

  async refresh() {
    this.#allFiles = null;
    const loaded = Object.keys(this.dirs);
    await Promise.all(loaded.map((d) => this.loadDir(d)));
  }

  isDir(path: string): boolean {
    const e = this.dirs[parentOf(path)]?.find((x) => x.path === path);
    return !!e?.is_dir;
  }

  async allFiles(): Promise<string[]> {
    if (!this.info) return [];
    if (!this.#allFiles) this.#allFiles = await api.allFiles(this.exclude).catch(() => []);
    return this.#allFiles;
  }

  async #onChanged(paths: string[]) {
    this.#allFiles = null;
    const dirs = new Set<string>();
    for (const p of paths) {
      const parent = parentOf(p);
      if (this.dirs[parent]) dirs.add(parent);
      if (this.dirs[p]) dirs.add(p);
    }
    await Promise.all([...dirs].map((d) => this.loadDir(d)));
    for (const p of paths) editor.onDiskChange(p);
    const vi = paths.filter(isCodeFile);
    if (vi.length) await this.syncViFiles(false, vi);
    if (paths.some((p) => /^assets(\/|$)/i.test(p))) await this.syncAssets();
  }

  /** Tell the language worker which files are in assets/, so `\` completes asset paths. */
  async syncAssets() {
    if (!this.info) return;
    viService.setAssets((await this.allFiles()).filter((p) => /^assets\//i.test(p)));
  }

  /**
   * Give the language worker the project's .vi files, so `import` works in the editor and
   * the preview. Open editors win over the disk (unsaved edits count). `only`: just these paths.
   */
  async syncViFiles(replace: boolean, only?: string[]) {
    if (!this.info) return;
    const all = await this.allFiles();
    const allVi = all.filter(isCodeFile);
    this.noViFiles = !all.some((p) => /\.vi$/i.test(p));
    const paths = only ?? allVi;
    const files: Record<string, string | null> = {};
    await Promise.all(paths.slice(0, 2000).map(async (p) => {
      const open = editor.textOf(p);
      if (open !== null) files[p] = open;
      else files[p] = await api.fsRead(p).catch(() => null);
    }));
    viService.setFiles(files, replace);
    editor.recompileOpen();
  }

  // ── Selection ─────────────────────────────────────────────────────────────

  select(path: string, e?: { ctrlKey?: boolean; metaKey?: boolean; shiftKey?: boolean }, visible: string[] = []) {
    if (e?.shiftKey && this.focused && visible.length) {
      const a = visible.indexOf(this.focused);
      const b = visible.indexOf(path);
      if (a >= 0 && b >= 0) {
        this.selection = visible.slice(Math.min(a, b), Math.max(a, b) + 1);
        return;
      }
    }
    if (e?.ctrlKey || e?.metaKey) {
      this.selection = this.selection.includes(path) ? this.selection.filter((p) => p !== path) : [...this.selection, path];
    } else this.selection = [path];
    this.focused = path;
  }

  /** Folder a "New File" should go into: the selected folder, or the selected file's folder. */
  targetDir(): string {
    const f = this.focused;
    if (!f) return '';
    return this.isDir(f) ? f : parentOf(f);
  }

  // ── Inline create / rename ────────────────────────────────────────────────

  async startCreate(isDir: boolean, parent = this.targetDir()) {
    if (!this.info) return;
    if (parent) await this.toggle(parent, true);
    this.edit = { mode: 'create', parent, isDir, value: '' };
  }

  startRename(path = this.focused) {
    if (!path) return;
    this.edit = { mode: 'rename', parent: parentOf(path), isDir: this.isDir(path), path, value: baseName(path) };
  }

  validate(name: string): string | null {
    const e = this.edit;
    if (!e) return null;
    const n = name.trim();
    if (!n) return 'A file or folder name must be provided.';
    if (ILLEGAL.test(n)) return 'The name can’t contain \\ / : * ? " < > |';
    if (n === '.' || n === '..') return 'That name is not allowed.';
    if (/[. ]$/.test(n)) return 'Names can’t end with a dot or a space on Windows.';
    const siblings = this.dirs[e.parent] ?? [];
    if (siblings.some((s) => s.name.toLowerCase() === n.toLowerCase() && s.path !== e.path))
      return `A file or folder ${n} already exists at this location.`;
    return null;
  }

  async commitEdit() {
    const e = this.edit;
    if (!e) return;
    const name = e.value.trim();
    if (e.mode === 'rename' && name === baseName(e.path ?? '')) {
      this.edit = null;
      return;
    }
    const err = this.validate(name);
    if (err) {
      e.error = err;
      return;
    }
    this.edit = null;
    const target = joinPath(e.parent, name);
    try {
      if (e.mode === 'create') {
        await api.fsCreate(target, e.isDir);
        await this.loadDir(e.parent);
        this.selection = [target];
        this.focused = target;
        if (!e.isDir) await editor.openFile(target, { pinned: true });
      } else if (e.path) {
        await editor.beforeRename(e.path);
        await api.fsRename(e.path, target);
        editor.renamed(e.path, target);
        await this.loadDir(e.parent);
        this.selection = [target];
        this.focused = target;
        await this.afterMove([[e.path, target]]);
      }
    } catch (err2) {
      notify.error(errMsg(err2));
    }
  }

  cancelEdit() {
    this.edit = null;
  }

  // ── Delete / clipboard / move ─────────────────────────────────────────────

  async remove(paths = this.selection, permanent = false) {
    if (!paths.length) return;
    const what = paths.length === 1 ? `'${baseName(paths[0])}'` : `the ${paths.length} selected items`;
    if (permanent) {
      const ok = await dialogs.confirm({
        title: 'Delete permanently?',
        message: `Are you sure you want to permanently delete ${what}? This can't be undone.`,
        okLabel: 'Delete permanently',
        danger: true,
      });
      if (!ok) return;
    } else if (settings.get<boolean>('files.confirmDelete')) {
      const ok = await dialogs.confirm({ title: 'Move to Recycle Bin?', message: `Are you sure you want to delete ${what}? You can restore it from the Recycle Bin.`, okLabel: 'Move to Recycle Bin', danger: true });
      if (!ok) return;
    }
    for (const p of paths) {
      try {
        if (permanent) await api.deletePermanent(p);
        else await api.fsDelete(p);
        editor.deleted(p);
      } catch (e) {
        notify.error(errMsg(e));
      }
    }
    this.selection = [];
    await Promise.all([...new Set(paths.map(parentOf))].map((d) => this.loadDir(d)));
  }

  cut(paths = this.selection) {
    if (paths.length) this.clipboard = { paths: [...paths], cut: true };
  }
  copy(paths = this.selection) {
    if (paths.length) this.clipboard = { paths: [...paths], cut: false };
  }

  async paste(dest = this.targetDir()) {
    const c = this.clipboard;
    if (!c) return;
    await this.transfer(c.paths, dest, !c.cut);
    if (c.cut) this.clipboard = null;
  }

  async duplicate(path = this.focused) {
    if (path) await this.transfer([path], parentOf(path), true);
  }

  async transfer(paths: string[], dest: string, copy: boolean) {
    try {
      if (!copy) for (const p of paths) await editor.beforeRename(p);
      const out = await api.transfer(paths, dest, copy);
      if (!copy) paths.forEach((p, i) => out[i] && editor.renamed(p, out[i]));
      await Promise.all([...new Set([dest, ...paths.map(parentOf)])].map((d) => this.loadDir(d)));
      if (dest) this.expanded[dest] = true;
      this.selection = out;
      if (!copy) await this.afterMove(paths.map((p, i) => [p, out[i]] as [string, string]).filter(([, to]) => !!to));
    } catch (e) {
      notify.error(errMsg(e));
    }
  }

  /** Files or folders moved / were renamed: the language worker learns the new names. */
  async afterMove(pairs: Array<[string, string]>) {
    const known = [...new Set([...viService.files.keys()])];
    const moves = new Map<string, string>();
    for (const [from, to] of pairs) {
      if (/\.vi$/i.test(from)) moves.set(from, to);
      else for (const p of known) if (p.startsWith(from + '/')) moves.set(p, to + p.slice(from.length));
    }
    const gone: Record<string, string | null> = {};
    for (const [from] of moves) gone[from] = null;
    if (moves.size) viService.setFiles(gone);
    await this.syncViFiles(false, [...moves.values()]);
  }

  // ── On the web: projects saved in the browser, carried as .zip project files ──

  /** Open a project file (.zip) or a .vi file as a new project saved in this browser. */
  async openProjectFile() {
    const web = await import('$lib/web/projectFile');
    const [file] = await web.pickFiles('.zip,.vi,application/zip');
    if (!file) return;
    try {
      const name = await web.importProjectFile(file);
      await this.open(name, { restore: false });
    } catch (e) {
      notify.error(errMsg(e));
    }
  }

  /** Download a saved project (the open one by default) as a .zip project file. */
  async downloadProject(name = this.info?.name) {
    if (!name) return;
    try {
      await (await import('$lib/web/projectFile')).downloadProject(name);
    } catch (e) {
      notify.error(errMsg(e));
    }
  }

  /** Delete a project saved in this browser (after asking). */
  async deleteSaved(name: string) {
    const ok = await dialogs.confirm({ title: `Delete ${name} from this browser?`, message: 'Its files are removed for good. Download it first if you want to keep a copy.', okLabel: 'Delete', danger: true });
    if (!ok) return;
    try {
      await (await import('$lib/web/backend')).deleteSavedProject(name);
      await this.loadRecent();
    } catch (e) {
      notify.error(errMsg(e));
    }
  }

  /** Add files from this device (images, sounds…) to a folder of the project. */
  async uploadFiles(dest = this.targetDir()) {
    if (!this.info) return;
    const web = await import('$lib/web/projectFile');
    const picked = await web.pickFiles('', true);
    if (!picked.length) return;
    try {
      const out = await (await import('$lib/web/backend')).importFiles(picked, dest);
      await this.loadDir(dest);
      if (dest) await this.toggle(dest, true);
      this.#allFiles = null;
      await this.syncViFiles(false, out);
      await this.syncAssets();
      notify.info(`Added ${out.length} file${out.length === 1 ? '' : 's'} to ${dest || this.info.name}`);
    } catch (e) {
      notify.error(errMsg(e));
    }
  }

  async importExternal(absPaths: string[], dest = this.targetDir()) {
    try {
      const out = await api.importPaths(absPaths, dest);
      await this.loadDir(dest);
      notify.info(`Copied ${out.length} item${out.length === 1 ? '' : 's'} into ${dest || this.info?.name}`);
    } catch (e) {
      notify.error(errMsg(e));
    }
  }

  async copyPath(path = this.focused, relative = false) {
    if (path === null) return;
    await clipboardWrite(relative ? path : await api.absPath(path));
  }

  async reveal(path = this.focused ?? '') {
    try {
      await revealInOs(await api.absPath(path));
    } catch (e) {
      notify.error(errMsg(e));
    }
  }

  openInTerminal(path = this.focused ?? '') {
    const dir = path && !this.isDir(path) ? parentOf(path) : path;
    return dir;
  }
}

export const workspace = new Workspace();
export { isTauri };
