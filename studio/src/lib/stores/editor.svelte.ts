/**
 * Editor groups, tabs, Monaco models (one per open file, so undo survives tab
 * switches), saving, dirty tracking, diagnostics (250 ms compile), navigation
 * history and pushing successful builds to the preview.
 */
import { monaco, languageFor } from '$lib/editor/monaco';
import { registerVi, toMarkers, setLastProgram, forgetModel, setFileUriResolver, getDoc, setLessonOpener, setWorkerSymbols, setRefactorHandler, locToRange, type TextEditLike } from '$lib/editor/vi-language';
import { viService } from '$lib/editor/vi-service';
import { headerIn } from '$lib/editor/containers';
import { entryOf, isLibraryFile } from '$lib/editor/entry';
import { compile, service, type Diagnostic } from '@vi/compiler';
import { api } from '$lib/tauri';
import { settings } from './settings.svelte';
import { notify } from './ui.svelte';
import { choice, dialogs, errMsg } from './dialogs.svelte';
import { output } from './console.svelte';
import { preview } from './preview.svelte';
import { learn } from './learn.svelte';
import { lessonById, LESSONS } from '$lib/learn/lessons';

export type TabKind = 'file' | 'image' | 'binary' | 'markdown' | 'lesson' | 'playground' | 'settings' | 'keybindings' | 'diff';

/** One side of a Source Control diff: committed (HEAD), staged (INDEX), the file on disk, or nothing. */
export type DiffSide = 'HEAD' | 'INDEX' | 'FILE' | 'EMPTY';
/** A read-only diff tab (no `path` on the tab, so it never takes part in saving/dirty checks). */
export interface DiffSpec {
  path: string;
  /** Path on the left (the old name of a renamed file). */
  leftPath: string;
  left: DiffSide;
  right: DiffSide;
}

export interface Tab {
  id: string;
  kind: TabKind;
  title: string;
  /** Project path for file/image/binary/markdown tabs. */
  path?: string;
  lessonId?: string;
  /** Preview (italic) tab: replaced by the next single-click open. */
  preview?: boolean;
  /** For 'diff' tabs. */
  diff?: DiffSpec;
}

export interface Group {
  id: number;
  tabs: Tab[];
  active: string | null;
}

interface Doc {
  model: monaco.editor.ITextModel;
  savedVersion: number;
  savedText: string;
  sub: monaco.IDisposable;
}

export const PLAYGROUND = 'playground.vi';
const IMAGE_EXT = /\.(png|jpe?g|gif|svg|webp|ico|bmp)$/i;
const MAX_TEXT = 5_000_000;

let groupSeq = 1;

function uriFor(path: string) {
  return path === PLAYGROUND ? monaco.Uri.parse('vi-playground:/playground.vi') : monaco.Uri.parse(`vi-project:/${encodeURI(path)}`);
}

class EditorStore {
  groups = $state<Group[]>([{ id: groupSeq, tabs: [], active: null }]);
  activeGroup = $state(groupSeq);
  dirty = $state<Record<string, boolean>>({});
  diagnostics = $state<Record<string, Diagnostic[]>>({});
  cursor = $state({ line: 1, col: 1, selected: 0, selections: 1 });
  eol = $state<'LF' | 'CRLF'>('LF');
  /** Playground hint: snippet has no main container. */
  playgroundNoMain = $state(false);

  #docs = new Map<string, Doc>();
  editors = new Map<number, monaco.editor.IStandaloneCodeEditor>();
  viewStates = new Map<string, monaco.editor.ICodeEditorViewState | null>();
  #closed: Tab[] = [];
  #compileTimers = new Map<string, ReturnType<typeof setTimeout>>();
  #autosaveTimers = new Map<string, ReturnType<typeof setTimeout>>();
  #back: Array<{ path: string; line: number; col: number }> = [];
  #forward: Array<{ path: string; line: number; col: number }> = [];
  #reportedInternal = new Set<string>();

  constructor() {
    registerVi();
    // a file that isn't open yet still has its address: the editor opener opens it (EditorPane)
    setFileUriResolver((file) => uriFor(file));
    setLessonOpener((id) => this.openLesson(id));
    setRefactorHandler((model, edits, files) => this.#applyRefactor(model, edits, files));
  }

  /** Create the new files (never over an existing one), then edit this file as one undo step. */
  async #applyRefactor(model: monaco.editor.ITextModel, edits: TextEditLike[], files: { path: string; text: string }[]) {
    const { workspace } = await import('./workspace.svelte');
    if (!workspace.info) {
      notify.warn('Open a project folder first: this refactor creates files.');
      return;
    }
    for (const nf of files) {
      const exists = this.#docs.has(nf.path) || (await api.fsRead(nf.path).then(() => true, () => false));
      if (exists) {
        notify.error(`${nf.path} already exists. Rename or move it first, then try again.`);
        return;
      }
    }
    const version = model.getVersionId();
    try {
      for (const nf of files) await api.fsWrite(nf.path, model.getEOL() === '\r\n' ? nf.text.replace(/\n/g, '\r\n') : nf.text);
    } catch (e) {
      notify.error(`Could not create the file: ${errMsg(e)}`);
      return;
    }
    if (model.isDisposed() || model.getVersionId() !== version) return;
    model.pushStackElement();
    model.pushEditOperations([], edits.map((e) => ({ range: locToRange(e.range), text: e.newText })), () => null);
    model.pushStackElement();
    await workspace.refresh();
    await workspace.syncViFiles(false, files.map((x) => x.path));
    output.push('compiler', 'system', `Created ${files.map((x) => x.path).join(', ')}`);
    notify.info(files.length === 1 ? `Moved to ${files[0].path}` : `Created ${files.length} files in ${files[0].path.slice(0, files[0].path.lastIndexOf('/') + 1)}`, [
      { label: 'Open', run: () => this.openFile(files[0].path, { pinned: true }) },
    ]);
  }

  // ── Accessors ─────────────────────────────────────────────────────────────

  get group(): Group {
    return this.groups.find((g) => g.id === this.activeGroup) ?? this.groups[0];
  }
  get activeTab(): Tab | null {
    const g = this.group;
    return g.tabs.find((t) => t.id === g.active) ?? null;
  }
  get activePath(): string | null {
    const t = this.activeTab;
    return t && (t.kind === 'file' || t.kind === 'playground') ? (t.path ?? null) : null;
  }
  allTabs(): Tab[] {
    return this.groups.flatMap((g) => g.tabs);
  }
  model(path: string) {
    return this.#docs.get(path)?.model ?? null;
  }
  openPaths(): string[] {
    return [...this.#docs.keys()].filter((p) => p !== PLAYGROUND);
  }
  get anyDirty() {
    return Object.values(this.dirty).some(Boolean);
  }
  get activeEditor() {
    return this.editors.get(this.activeGroup) ?? [...this.editors.values()][0] ?? null;
  }

  // ── Models ────────────────────────────────────────────────────────────────

  #createDoc(path: string, text: string) {
    const lang = path === PLAYGROUND ? 'vi' : languageFor(path);
    const model = monaco.editor.createModel(text, lang, uriFor(path));
    model.updateOptions({ tabSize: settings.get<number>('editor.tabSize') ?? 2, insertSpaces: true });
    const doc: Doc = { model, savedVersion: model.getAlternativeVersionId(), savedText: text, sub: { dispose() {} } };
    doc.sub = model.onDidChangeContent(() => this.#onChange(path));
    this.#docs.set(path, doc);
    this.dirty[path] = false;
    if (lang === 'vi') this.scheduleCompile(path, 0);
    return doc;
  }

  #disposeDoc(path: string) {
    const d = this.#docs.get(path);
    if (!d) return;
    d.sub.dispose();
    forgetModel(d.model.uri.toString());
    d.model.dispose();
    this.#docs.delete(path);
    delete this.dirty[path];
    delete this.diagnostics[path];
  }

  #onChange(path: string) {
    const d = this.#docs.get(path);
    if (!d) return;
    const isDirty = d.model.getAlternativeVersionId() !== d.savedVersion;
    if (this.dirty[path] !== isDirty) this.dirty[path] = isDirty;
    // Editing pins a preview tab.
    for (const g of this.groups) for (const t of g.tabs) if (t.path === path && t.preview) t.preview = false;
    if (d.model.getLanguageId() === 'vi') this.scheduleCompile(path);
    if (isDirty && path !== PLAYGROUND && settings.get('files.autoSave') === 'afterDelay') {
      clearTimeout(this.#autosaveTimers.get(path));
      this.#autosaveTimers.set(path, setTimeout(() => this.save(path, { auto: true }), settings.get<number>('files.autoSaveDelay') ?? 1000));
    }
  }

  // ── Opening ───────────────────────────────────────────────────────────────

  #putTab(tab: Tab, opts: { preview?: boolean; group?: number } = {}) {
    const g = this.groups.find((x) => x.id === (opts.group ?? this.activeGroup)) ?? this.groups[0];
    this.activeGroup = g.id;
    const existing = g.tabs.find((t) => t.id === tab.id);
    if (existing) {
      if (!opts.preview) existing.preview = false;
      if (tab.lessonId) {
        existing.lessonId = tab.lessonId;
        existing.title = tab.title;
      }
      g.active = existing.id;
      return existing;
    }
    tab.preview = !!opts.preview;
    const pv = opts.preview ? g.tabs.findIndex((t) => t.preview && !this.dirty[t.path ?? '']) : -1;
    if (pv >= 0) {
      const old = g.tabs[pv];
      g.tabs[pv] = tab;
      this.#releaseTab(old);
    } else {
      const ai = g.tabs.findIndex((t) => t.id === g.active);
      g.tabs.splice(ai >= 0 ? ai + 1 : g.tabs.length, 0, tab);
    }
    g.active = tab.id;
    return tab;
  }

  /** Drop the model when no tab in any group shows it any more. */
  #releaseTab(tab: Tab) {
    if (!tab.path || (tab.kind !== 'file' && tab.kind !== 'playground')) return;
    if (this.allTabs().some((t) => t.path === tab.path && (t.kind === 'file' || t.kind === 'playground'))) return;
    this.#disposeDoc(tab.path);
  }

  async openFile(path: string, opts: { pinned?: boolean; group?: number; line?: number; col?: number; force?: boolean } = {}) {
    this.#pushNav();
    const title = path.slice(path.lastIndexOf('/') + 1);
    const previewTab = !opts.pinned;
    if (IMAGE_EXT.test(path) && !/\.svg$/i.test(path)) {
      this.#putTab({ id: `file:${path}`, kind: 'image', title, path }, { preview: previewTab, group: opts.group });
      return;
    }
    if (!this.#docs.has(path)) {
      try {
        if (!opts.force) {
          const info = await api.info(path);
          if (info.binary || info.size > MAX_TEXT) {
            this.#putTab({ id: `file:${path}`, kind: IMAGE_EXT.test(path) ? 'image' : 'binary', title, path }, { preview: previewTab, group: opts.group });
            return;
          }
        }
        const text = await api.fsRead(path);
        if (!this.#docs.has(path)) this.#createDoc(path, text);
        this.eol = text.includes('\r\n') ? 'CRLF' : 'LF';
      } catch (e) {
        notify.error(`Could not open ${title}: ${errMsg(e)}`);
        return;
      }
    }
    const tab = this.#putTab({ id: `file:${path}`, kind: 'file', title, path }, { preview: previewTab, group: opts.group });
    if (tab.kind === 'binary') {
      tab.kind = 'file';
    }
    if (opts.line) queueMicrotask(() => this.reveal(path, opts.line!, opts.col ?? 1));
  }

  openLesson(id: string, group?: number) {
    // An unknown id (an old link) opens the Reference rather than doing nothing.
    const l = lessonById(id) ?? lessonById('reference') ?? LESSONS[0];
    if (!l) return;
    id = l.id;
    this.#putTab({ id: 'lesson', kind: 'lesson', title: `Learn: ${l.title}`, lessonId: id }, { group });
    learn.markRead(id);
  }

  lessonStep(delta: number) {
    const t = this.activeTab;
    if (t?.kind !== 'lesson' || !t.lessonId) return;
    const i = LESSONS.findIndex((l) => l.id === t.lessonId);
    const next = LESSONS[i + delta];
    if (next) this.openLesson(next.id);
  }

  openMarkdownPreview(path = this.activePath, toSide = false) {
    if (!path) return;
    let group = this.activeGroup;
    if (toSide) group = this.#ensureGroupRight();
    this.#putTab({ id: `md:${path}`, kind: 'markdown', title: `Preview ${path.slice(path.lastIndexOf('/') + 1)}`, path }, { group });
  }

  openSettings() {
    this.#putTab({ id: 'settings', kind: 'settings', title: 'Settings' });
  }
  /** Source Control: side-by-side, read-only diff of one file. */
  openDiff(spec: DiffSpec, opts: { pinned?: boolean } = {}) {
    const name = spec.path.slice(spec.path.lastIndexOf('/') + 1);
    const where = spec.right === 'INDEX' ? 'Index' : spec.left === 'EMPTY' ? 'Untracked' : spec.right === 'EMPTY' ? 'Deleted' : 'Working Tree';
    this.#putTab({ id: `diff:${spec.left}:${spec.right}:${spec.path}`, kind: 'diff', title: `${name} (${where})`, diff: spec }, { preview: !opts.pinned });
  }
  openKeybindings() {
    this.#putTab({ id: 'keybindings', kind: 'keybindings', title: 'Keyboard Shortcuts' });
  }

  /** Try it (Learn): put a snippet in the playground tab and compile it into the preview. */
  openPlayground(code: string) {
    const d = this.#docs.get(PLAYGROUND);
    if (d) d.model.setValue(code);
    else this.#createDoc(PLAYGROUND, code);
    this.#putTab({ id: 'playground', kind: 'playground', title: PLAYGROUND, path: PLAYGROUND });
    this.scheduleCompile(PLAYGROUND, 0);
  }

  async openExternal(path: string) {
    await this.openFile(path, { force: true, pinned: true });
  }

  activate(groupId: number, tabId: string) {
    const g = this.groups.find((x) => x.id === groupId);
    if (!g) return;
    this.activeGroup = groupId;
    g.active = tabId;
    const t = g.tabs.find((x) => x.id === tabId);
    if (t?.path && this.#docs.has(t.path)) {
      const text = this.#docs.get(t.path)!.model.getValue();
      this.eol = text.includes('\r\n') ? 'CRLF' : 'LF';
      if (t.kind === 'file' || t.kind === 'playground') this.scheduleCompile(t.path, 0);
    }
  }

  pin(tab: Tab) {
    tab.preview = false;
  }

  // ── Closing ───────────────────────────────────────────────────────────────

  async closeTab(groupId: number, tabId: string, force = false): Promise<boolean> {
    const g = this.groups.find((x) => x.id === groupId);
    const tab = g?.tabs.find((t) => t.id === tabId);
    if (!g || !tab) return true;
    const lastView = tab.path && this.allTabs().filter((t) => t.path === tab.path && t.kind === tab.kind).length === 1;
    if (!force && lastView && tab.path && this.dirty[tab.path] && tab.kind !== 'playground') {
      const r = await choice.choose(`Do you want to save the changes you made to ${tab.title}?`, "Your changes will be lost if you don't save them.", [
        { id: 'save', label: 'Save', primary: true },
        { id: 'discard', label: "Don't Save" },
        { id: 'cancel', label: 'Cancel' },
      ]);
      if (r === 'save') {
        if (!(await this.save(tab.path))) return false;
      } else if (r !== 'discard') return false;
    }
    const i = g.tabs.indexOf(tab);
    g.tabs.splice(i, 1);
    this.#closed.push({ ...tab, preview: false });
    if (g.active === tabId) g.active = g.tabs[Math.min(i, g.tabs.length - 1)]?.id ?? null;
    this.#releaseTab(tab);
    if (!g.tabs.length && this.groups.length > 1) {
      this.groups = this.groups.filter((x) => x.id !== g.id);
      this.editors.delete(g.id);
      if (this.activeGroup === g.id) this.activeGroup = this.groups[0].id;
    }
    return true;
  }

  async closeMany(groupId: number, pick: (t: Tab, i: number, all: Tab[]) => boolean) {
    const g = this.groups.find((x) => x.id === groupId);
    if (!g) return;
    for (const t of g.tabs.filter((t, i, all) => pick(t, i, all))) if (!(await this.closeTab(groupId, t.id))) break;
  }

  closeActive() {
    const t = this.activeTab;
    if (t) return this.closeTab(this.activeGroup, t.id);
  }

  async reopenClosed() {
    const t = this.#closed.pop();
    if (!t) return;
    if (t.kind === 'file' && t.path) await this.openFile(t.path, { pinned: true });
    else if (t.kind === 'lesson' && t.lessonId) this.openLesson(t.lessonId);
    else if (t.kind === 'settings') this.openSettings();
    else if (t.kind === 'keybindings') this.openKeybindings();
    else if (t.kind === 'markdown' && t.path) this.openMarkdownPreview(t.path);
    else if (t.path) await this.openFile(t.path, { pinned: true });
  }

  /** Before closing the folder/app: Save All / Don't Save / Cancel. */
  async confirmCloseAll(): Promise<boolean> {
    const dirty = Object.entries(this.dirty).filter(([p, d]) => d && p !== PLAYGROUND).map(([p]) => p);
    if (!dirty.length) return true;
    const r = await choice.choose(
      `Do you want to save the changes to ${dirty.length} file${dirty.length > 1 ? 's' : ''}?`,
      dirty.slice(0, 8).join('\n') + (dirty.length > 8 ? '\n…' : '') + "\n\nYour changes will be lost if you don't save them.",
      [
        { id: 'save', label: 'Save All', primary: true },
        { id: 'discard', label: "Don't Save" },
        { id: 'cancel', label: 'Cancel' },
      ],
    );
    if (r === 'save') return this.saveAll();
    return r === 'discard';
  }

  closeAllNow() {
    for (const p of [...this.#docs.keys()]) this.#disposeDoc(p);
    this.groups = [{ id: ++groupSeq, tabs: [], active: null }];
    this.activeGroup = groupSeq;
    this.editors.clear();
    this.viewStates.clear();
    this.#closed = [];
    this.#back = [];
    this.#forward = [];
  }

  cycleTab(delta: number) {
    const g = this.group;
    if (!g.tabs.length) return;
    const i = g.tabs.findIndex((t) => t.id === g.active);
    const n = g.tabs[(i + delta + g.tabs.length) % g.tabs.length];
    this.activate(g.id, n.id);
  }

  moveTab(fromGroup: number, tabId: string, toGroup: number, index: number) {
    const from = this.groups.find((g) => g.id === fromGroup);
    const to = this.groups.find((g) => g.id === toGroup);
    if (!from || !to) return;
    const i = from.tabs.findIndex((t) => t.id === tabId);
    if (i < 0) return;
    const [tab] = from.tabs.splice(i, 1);
    if (from === to && index > i) index--;
    const dup = to.tabs.findIndex((t) => t.id === tabId);
    if (dup >= 0) to.tabs.splice(dup, 1);
    to.tabs.splice(Math.min(index, to.tabs.length), 0, tab);
    to.active = tab.id;
    this.activeGroup = to.id;
    if (from.active === tabId) from.active = from.tabs[Math.min(i, from.tabs.length - 1)]?.id ?? null;
    if (!from.tabs.length && this.groups.length > 1) {
      this.groups = this.groups.filter((g) => g.id !== from.id);
      this.editors.delete(from.id);
    }
  }

  // ── Split ─────────────────────────────────────────────────────────────────

  #ensureGroupRight(): number {
    const idx = this.groups.findIndex((g) => g.id === this.activeGroup);
    if (idx < this.groups.length - 1) return this.groups[idx + 1].id;
    if (this.groups.length >= 3) return this.groups[this.groups.length - 1].id;
    const g: Group = { id: ++groupSeq, tabs: [], active: null };
    this.groups.splice(idx + 1, 0, g);
    return g.id;
  }

  split() {
    const t = this.activeTab;
    if (!t) return;
    const target = this.#ensureGroupRight();
    const g = this.groups.find((x) => x.id === target)!;
    if (!g.tabs.some((x) => x.id === t.id)) g.tabs.push({ ...t, preview: false });
    g.active = t.id;
    this.activeGroup = target;
  }

  async openToSide(path: string) {
    const target = this.#ensureGroupRight();
    await this.openFile(path, { pinned: true, group: target });
  }

  focusGroup(n: number) {
    const g = this.groups[n];
    if (g) {
      this.activeGroup = g.id;
      this.editors.get(g.id)?.focus();
    }
  }

  // ── Saving ────────────────────────────────────────────────────────────────

  #prepareForSave(path: string) {
    const d = this.#docs.get(path);
    if (!d) return;
    const m = d.model;
    const edits: monaco.editor.IIdentifiedSingleEditOperation[] = [];
    if (settings.get('editor.formatOnSave') && m.getLanguageId() === 'vi') {
      const ed = [...this.editors.values()].find((e) => e.getModel() === m);
      ed?.getAction('editor.action.formatDocument')?.run();
    }
    if (settings.get('files.trimTrailingWhitespace')) {
      for (let l = 1; l <= m.getLineCount(); l++) {
        const t = m.getLineContent(l);
        const trimmed = t.replace(/\s+$/, '');
        if (trimmed.length !== t.length) edits.push({ range: new monaco.Range(l, trimmed.length + 1, l, t.length + 1), text: '' });
      }
    }
    if (settings.get('files.insertFinalNewline')) {
      const last = m.getLineCount();
      if (m.getLineContent(last).length > 0) edits.push({ range: new monaco.Range(last, m.getLineMaxColumn(last), last, m.getLineMaxColumn(last)), text: m.getEOL() });
    }
    if (edits.length) m.pushEditOperations([], edits, () => null);
  }

  /**
   * `auto`: an automatic save (auto save, preview compile). It writes the text as it is:
   * trimming whitespace or formatting would pull the cursor's indentation out from under
   * the person typing.
   */
  async save(path: string | null = this.activePath, opts: { auto?: boolean } = {}): Promise<boolean> {
    if (!path) return false;
    if (path === PLAYGROUND) return opts.auto ? false : this.saveAs(PLAYGROUND);
    const d = this.#docs.get(path);
    if (!d) return false;
    clearTimeout(this.#autosaveTimers.get(path));
    if (!opts.auto) this.#prepareForSave(path);
    const text = d.model.getValue();
    try {
      await api.fsWrite(path, text);
      d.savedVersion = d.model.getAlternativeVersionId();
      d.savedText = text;
      this.dirty[path] = false;
      return true;
    } catch (e) {
      notify.error(`Could not save ${path}: ${errMsg(e)}`);
      return false;
    }
  }

  async saveAs(path: string | null = this.activePath): Promise<boolean> {
    if (!path) return false;
    const d = this.#docs.get(path);
    if (!d) return false;
    const { workspace } = await import('./workspace.svelte');
    if (!workspace.info) {
      notify.warn('Open a project folder first, then use Save As to keep this file.');
      return false;
    }
    const name = await dialogs.ask({ title: 'Save As', message: 'Path inside the project folder', value: path === PLAYGROUND ? 'playground.vi' : path, okLabel: 'Save', selectTo: (path === PLAYGROUND ? 'playground' : path.replace(/\.[^.]+$/, '')).length });
    if (!name) return false;
    try {
      await api.fsWrite(name, d.model.getValue());
      await workspace.refresh();
      await this.openFile(name, { pinned: true });
      if (path !== PLAYGROUND) {
        d.savedVersion = d.model.getAlternativeVersionId();
        this.dirty[path] = false;
      }
      return true;
    } catch (e) {
      notify.error(errMsg(e));
      return false;
    }
  }

  async saveAll(): Promise<boolean> {
    let ok = true;
    for (const [p, isDirty] of Object.entries(this.dirty)) if (isDirty && p !== PLAYGROUND) ok = (await this.save(p)) && ok;
    return ok;
  }

  /** Files changed on disk (watcher). */
  async onDiskChange(path: string) {
    const d = this.#docs.get(path);
    if (!d) return;
    let disk: string;
    try {
      disk = await api.fsRead(path);
    } catch {
      return; // deleted: keep the buffer
    }
    if (disk === d.savedText || disk === d.model.getValue()) {
      d.savedText = disk;
      return;
    }
    if (!this.dirty[path]) {
      d.model.pushEditOperations([], [{ range: d.model.getFullModelRange(), text: disk }], () => null);
      d.savedVersion = d.model.getAlternativeVersionId();
      d.savedText = disk;
      this.dirty[path] = false;
    } else {
      notify.warn(`${path} changed on disk, and you have unsaved changes.`, [
        { label: 'Keep mine', run: () => (d.savedText = disk) },
        {
          label: 'Load disk version',
          run: () => {
            d.model.pushEditOperations([], [{ range: d.model.getFullModelRange(), text: disk }], () => null);
            d.savedVersion = d.model.getAlternativeVersionId();
            d.savedText = disk;
            this.dirty[path] = false;
          },
        },
      ]);
    }
  }

  async beforeRename(_path: string) {
    /* models are moved after the rename succeeds */
  }

  /** A file or folder moved: move open models/tabs along (contents and dirty state kept). */
  renamed(from: string, to: string) {
    for (const [p, d] of [...this.#docs]) {
      if (p !== from && !p.startsWith(from + '/')) continue;
      const np = to + p.slice(from.length);
      const text = d.model.getValue();
      const wasDirty = this.dirty[p];
      const saved = d.savedText;
      this.#disposeDoc(p);
      const nd = this.#createDoc(np, text);
      nd.savedText = saved;
      if (wasDirty) {
        nd.savedVersion = -1;
        this.dirty[np] = true;
      }
    }
    for (const g of this.groups)
      for (const t of g.tabs) {
        if (!t.path || (t.path !== from && !t.path.startsWith(from + '/'))) continue;
        const np = to + t.path.slice(from.length);
        const wasActive = g.active === t.id;
        t.path = np;
        t.id = `${t.kind === 'markdown' ? 'md' : 'file'}:${np}`;
        t.title = np.slice(np.lastIndexOf('/') + 1);
        if (wasActive) g.active = t.id;
      }
  }

  deleted(path: string) {
    for (const g of this.groups)
      for (const t of [...g.tabs]) if (t.path && (t.path === path || t.path.startsWith(path + '/'))) this.closeTab(g.id, t.id, true);
  }

  // ── Compile → diagnostics → preview ───────────────────────────────────────

  scheduleCompile(path: string, delay = 150) {
    clearTimeout(this.#compileTimers.get(path));
    this.#compileTimers.set(path, setTimeout(() => this.#compile(path), delay));
  }

  /** The file whose build goes to the phone: the playground while it's active, else main.vi (or the active .vi file). */
  get previewEntry(): string | null {
    const a = this.activeTab;
    if (a?.kind === 'playground') return PLAYGROUND;
    const entry = entryOf((p) => this.#docs.has(p) || viService.files.has(p));
    if (entry) return entry;
    if (a?.path?.endsWith('.vi') && a.kind === 'file') return a.path;
    return null;
  }

  /** Replace an open file's text (one undo step; saved if it had no unsaved changes). False when it isn't open. */
  async replaceText(path: string, text: string): Promise<boolean> {
    const d = this.#docs.get(path);
    if (!d || d.model.isDisposed()) return false;
    const wasClean = !this.dirty[path];
    const eolText = d.model.getEOL() === '\r\n' ? text.replace(/\r?\n/g, '\r\n') : text;
    d.model.pushStackElement();
    d.model.pushEditOperations([], [{ range: d.model.getFullModelRange(), text: eolText }], () => null);
    d.model.pushStackElement();
    if (wasClean) await this.save(path, { auto: true });
    return true;
  }

  /** Text of an open .vi file (unsaved edits count), or null when it isn't open. */
  textOf(path: string): string | null {
    const d = this.#docs.get(path);
    return d && !d.model.isDisposed() ? d.model.getValue() : null;
  }

  /** Project files changed (imports may resolve differently now): re-check every open .vi file. */
  recompileOpen() {
    for (const [p, d] of this.#docs) if (!d.model.isDisposed() && d.model.getLanguageId() === 'vi') this.scheduleCompile(p, 60);
    this.recompileEntry();
  }

  /** Rebuild the preview entry (an imported file changed). */
  recompileEntry() {
    const e = this.previewEntry;
    if (e) this.scheduleCompile(e, 50);
  }

  /** Every .vi file of the project, so each file sees every name (not for the Learn playground). */
  #projectList(fileName: string): (() => string[]) | undefined {
    return fileName === PLAYGROUND ? undefined : () => [...viService.files.keys()];
  }

  /** UI-thread fallback when the worker isn't available. */
  #compileHere(source: string, fileName: string, model: monaco.editor.ITextModel): ReturnType<typeof compile> {
    getDoc(model); // warm the language-service document for this version
    try {
      return compile(source, { fileName, files: (p: string) => viService.files.get(p) ?? null, listFiles: this.#projectList(fileName), autoMain: fileName === PLAYGROUND, library: isLibraryFile(fileName, (p) => this.#docs.has(p) || viService.files.has(p)) });
    } catch (e) {
      const msg = `Compiler crashed: ${errMsg(e)}`;
      output.push('compiler', 'stderr', msg);
      return { files: {}, ok: false, program: null, kind: null, imports: [], diagnostics: [{ message: msg, severity: 'error', line: 1, col: 1, endLine: 1, endCol: 2, code: 'internal' }] };
    }
  }

  /** The entry isn't open in a tab: build it from the project's copy (imports still resolve). */
  async #compileClosed(path: string) {
    const text = viService.files.get(path);
    if (text === undefined) return;
    let result: ReturnType<typeof compile>;
    try {
      result = compile(text, { fileName: path, files: (p: string) => this.textOf(p) ?? viService.files.get(p) ?? null, listFiles: this.#projectList(path), autoMain: path === PLAYGROUND, library: isLibraryFile(path, (p) => this.#docs.has(p) || viService.files.has(p)) });
    } catch (e) {
      const msg = `Compiler crashed: ${errMsg(e)}`;
      result = { files: {}, ok: false, program: null, kind: null, imports: [], diagnostics: [{ message: msg, severity: 'error', line: 1, col: 1, endLine: 1, endCol: 2, code: 'internal' }] };
    }
    this.diagnostics[path] = result.diagnostics;
    await this.#publish(path, result);
  }

  async #compile(path: string) {
    const d = this.#docs.get(path);
    if (!d || d.model.isDisposed()) {
      if (path === this.previewEntry) await this.#compileClosed(path);
      return;
    }
    const source = d.model.getValue();
    const version = d.model.getVersionId();
    const fileName = path; // project-relative: imports resolve against it
    let result: ReturnType<typeof compile>;
    if (viService.available) {
      // Off the UI thread: createDocument + compile in the language worker.
      const out = await viService.compile(d.model, fileName);
      if (d.model.isDisposed() || d.model.getVersionId() !== version) return; // superseded by a newer edit
      if (out) {
        result = out.result;
        setWorkerSymbols(d.model, out.version, out.symbols);
      } else if (viService.available) return; // cancelled
      else result = this.#compileHere(source, fileName, d.model);
    } else {
      result = this.#compileHere(source, fileName, d.model);
    }
    if (d.model.isDisposed()) return;
    // Problems that belong to an imported file are reported there, not on this model.
    const own = result.diagnostics.filter((x) => !x.file || x.file === path);
    const foreign = result.diagnostics.filter((x) => x.file && x.file !== path);
    monaco.editor.setModelMarkers(d.model, 'vi', toMarkers(own));
    for (const x of foreign) {
      const m = this.#docs.get(x.file!)?.model;
      if (m && !m.isDisposed()) monaco.editor.setModelMarkers(m, 'vi-import', toMarkers(foreign.filter((y) => y.file === x.file)));
    }
    setLastProgram(d.model, result.program);
    this.diagnostics[path] = result.diagnostics;
    for (const diag of result.diagnostics)
      if (diag.code === 'internal' && !this.#reportedInternal.has(diag.message)) {
        this.#reportedInternal.add(diag.message);
        output.push('compiler', 'stderr', `${path}: ${diag.message}`);
      }
    if (path === PLAYGROUND) this.playgroundNoMain = result.kind === null && !result.diagnostics.some((x) => x.severity === 'error' && !/Nothing to run|No main/.test(x.message));
    // A library file changed: the entry that imports it rebuilds.
    if (path !== this.previewEntry) {
      if (path !== PLAYGROUND) this.recompileEntry();
      return;
    }
    await this.#publish(path, result);
  }

  /** The entry compiled: update the error badge and send the build to the phone (or the console). */
  async #publish(path: string, result: ReturnType<typeof compile>) {
    const errors = result.diagnostics.filter((x) => x.severity === 'error');
    preview.errorCount = errors.length;
    preview.firstErrorLine = errors[0]?.line ?? null;
    preview.firstErrorFile = errors[0] ? (errors[0].file ?? path) : null;
    if (result.ok && result.kind === 'console') {
      // Console programs run right in Studio (no Expo needed).
      output.push('compiler', 'system', `✔ ${path} compiled (console program)`);
      preview.setEntryKind('console', result.files['console.js'] ?? null);
      return;
    }
    if (result.ok) preview.setEntryKind('app', null);
    if (result.ok && Object.keys(result.files).length) {
      output.push('compiler', 'system', `✔ ${path} compiled (${Object.keys(result.files).join(', ')})`);
      if (preview.running && path !== PLAYGROUND && this.dirty[path]) await this.save(path, { auto: true }); // autosave on preview compile
      await preview.write(result.files);
    }
  }

  // ── Navigation ────────────────────────────────────────────────────────────

  #pushNav() {
    const p = this.activePath;
    const ed = this.activeEditor;
    if (!p || !ed) return;
    const pos = ed.getPosition();
    if (!pos) return;
    this.#back.push({ path: p, line: pos.lineNumber, col: pos.column });
    if (this.#back.length > 50) this.#back.shift();
    this.#forward = [];
  }

  async navigate(dir: -1 | 1) {
    const from = dir < 0 ? this.#back : this.#forward;
    const to = dir < 0 ? this.#forward : this.#back;
    const loc = from.pop();
    if (!loc) return;
    const p = this.activePath;
    const pos = this.activeEditor?.getPosition();
    if (p && pos) to.push({ path: p, line: pos.lineNumber, col: pos.column });
    const back = this.#back;
    const fwd = this.#forward;
    await this.openFile(loc.path, { pinned: true });
    this.#back = back;
    this.#forward = fwd;
    this.reveal(loc.path, loc.line, loc.col);
  }

  get canGoBack() {
    return this.#back.length > 0;
  }

  /** Scroll to and select a position (opening the file if needed). */
  /** Inspect pick: open the container's definition (the preview entry first, then imported files). */
  async revealContainer(name: string) {
    const entry = this.previewEntry;
    const order = [...new Set([entry, ...this.#docs.keys(), ...viService.files.keys()].filter((p): p is string => !!p && p.endsWith('.vi')))];
    for (const p of order) {
      const text = this.textOf(p) ?? viService.files.get(p);
      if (!text) continue;
      const line = headerIn(text, name);
      if (line) {
        const col = text.split(/\r?\n/)[line - 1].indexOf(name) + 1;
        await this.reveal(p, line, col, col + name.length);
        return true;
      }
    }
    notify.info(`Couldn't find the container '${name}' in the project.`);
    return false;
  }

  // ── Edits made on the phone (Inspect: pick, drag to move, layout bar) ──────

  /** The .vi file that defines container `name` (open text wins), or null. */
  fileDefining(name: string): { path: string; text: string } | null {
    const order = [...new Set([this.previewEntry, ...this.#docs.keys(), ...viService.files.keys()].filter((p): p is string => !!p && p.endsWith('.vi')))];
    for (const p of order) {
      const text = this.textOf(p) ?? viService.files.get(p);
      if (text && service.definesContainer(text, name)) return { path: p, text };
    }
    return null;
  }

  #errorsIn(path: string, text: string): Diagnostic[] {
    try {
      const files = (p: string) => (p === path ? text : (this.textOf(p) ?? viService.files.get(p) ?? null));
      const r = compile(text, { fileName: path, files, listFiles: this.#projectList(path), library: isLibraryFile(path, (p) => this.#docs.has(p) || viService.files.has(p)) });
      return r.diagnostics.filter((d) => d.severity === 'error' && (!d.file || d.file === path));
    } catch (e) {
      return [{ message: errMsg(e), severity: 'error', line: 1, col: 1, endLine: 1, endCol: 2, code: 'internal' }];
    }
  }

  /** Apply a layout edit to a file unless it adds compile errors (one undo step). */
  async applyLayoutEdit(path: string, before: string, after: string): Promise<boolean> {
    if (after === before) return true;
    const was = this.#errorsIn(path, before).length;
    const now = this.#errorsIn(path, after);
    if (now.length > was) {
      notify.info(`That change would break the code, so it wasn't made: ${now[0].message}`);
      return false;
    }
    if (!this.#docs.has(path)) await this.openFile(path, { pinned: true });
    return this.replaceText(path, after);
  }

  /** A container was clicked on the phone: open its code. When the same definition shows several times, say so. */
  async pickFromPreview(m: { name: string; path?: string; count?: number; repeated?: boolean }) {
    preview.picked = m.name;
    if (!(await this.revealContainer(m.name))) return;
    const n = m.count ?? 1;
    if (n < 2 && !m.repeated) return;
    const segs = (m.path ?? '').split('.');
    const parent = segs.length > 1 ? segs[segs.length - 2] : null;
    const made = parent ? ` made by '${parent}'` : '';
    const what = m.repeated ? `repeated with repeat_by${made}` : `shown ${n} times${made}`;
    notify.info(
      `'${m.name}' is one container ${what}. Editing its code changes every copy.`,
      parent ? [{ label: "Show where it's created", run: () => void this.revealUse(parent, m.name) }] : [],
    );
  }

  /** Put the cursor on the place inside `parent` that uses `child` (its children list or repeat line). */
  async revealUse(parent: string, child: string) {
    const f = this.fileDefining(parent);
    if (!f) return void notify.info(`Couldn't find the container '${parent}' in the project.`);
    const lines = f.text.split(/\r?\n/);
    const start = headerIn(f.text, parent);
    if (!start) return;
    const ind = (s: string) => s.length - s.trimStart().length;
    const top = ind(lines[start - 1]);
    const re = new RegExp(`\\b${child.replace(/[^\w]/g, '')}\\b`);
    for (let i = start; i < lines.length; i++) {
      const t = lines[i];
      if (t.trim() && ind(t) <= top) break;
      const m = re.exec(t);
      if (m) return this.reveal(f.path, i + 1, m.index + 1, m.index + 1 + child.length);
    }
    return this.reveal(f.path, start, 1);
  }

  /** A container was dragged on the phone: move it in its parent's children list. */
  async moveFromPreview(m: { name: string; path: string; target: string; targetPath: string; where: service.DropPlace; repeated?: boolean; targetRepeated?: boolean }) {
    if (m.repeated) return void notify.info(`'${m.name}' is one copy made by repeat_by. Drag the container that repeats it instead.`);
    if (m.targetRepeated && m.where !== 'inside') return void notify.info(`'${m.target}' is one copy made by repeat_by, so nothing can sit next to just that one. Drop inside it or next to its parent.`);
    const segs = m.path.split('.');
    const from = segs[segs.length - 2];
    if (!from) return;
    const tsegs = m.targetPath.split('.');
    const targetParent = tsegs.length > 1 ? tsegs[tsegs.length - 2] : undefined;
    const file = this.fileDefining(from);
    if (!file) return void notify.info(`Couldn't find the container '${from}' in the project.`);
    const r = service.moveContainer(file.text, { child: m.name, from, target: m.target, targetParent, where: m.where });
    if (!r.ok) return void notify.info(r.error);
    if (await this.applyLayoutEdit(file.path, file.text, r.text)) preview.picked = m.name;
  }

  /** Set attributes of a container (null removes one), from the layout bar. One undo step. */
  async setContainerAttributes(name: string, values: Record<string, string | null>): Promise<boolean> {
    const file = this.fileDefining(name);
    if (!file) return false;
    let text = file.text;
    for (const [attr, value] of Object.entries(values)) {
      const r = service.setAttribute(text, name, attr, value);
      if (!r.ok) {
        notify.info(r.error);
        return false;
      }
      text = r.text;
    }
    return this.applyLayoutEdit(file.path, file.text, text);
  }

  async reveal(path: string, line: number, col = 1, endCol?: number) {
    if (!this.#docs.has(path) || !this.allTabs().some((t) => t.path === path && (t.kind === 'file' || t.kind === 'playground'))) {
      await this.openFile(path, { pinned: true });
    } else {
      const g = this.groups.find((x) => x.tabs.some((t) => t.path === path && x.active === t.id)) ?? this.groups.find((x) => x.tabs.some((t) => t.path === path));
      const t = g?.tabs.find((x) => x.path === path && (x.kind === 'file' || x.kind === 'playground'));
      if (g && t) this.activate(g.id, t.id);
    }
    // Wait for the group's editor to switch models.
    setTimeout(() => {
      const ed = [...this.editors.values()].find((e) => e.getModel() === this.model(path));
      if (!ed) return;
      const r = new monaco.Range(line, col, line, endCol ?? col);
      ed.setSelection(r);
      ed.revealRangeInCenterIfOutsideViewport(r);
      ed.focus();
    }, 30);
  }

  /** Run a Monaco action in the focused/active editor. */
  action(id: string) {
    const ed = this.activeEditor;
    if (!ed) return;
    ed.focus();
    ed.getAction(id)?.run();
  }

  setEol(eol: 'LF' | 'CRLF') {
    const m = this.activePath ? this.model(this.activePath) : null;
    if (!m) return;
    m.pushEOL(eol === 'LF' ? monaco.editor.EndOfLineSequence.LF : monaco.editor.EndOfLineSequence.CRLF);
    this.eol = eol;
  }

  setLanguage(lang: string) {
    const m = this.activePath ? this.model(this.activePath) : null;
    if (m) monaco.editor.setModelLanguage(m, lang);
  }

  /** Hot exit: dirty buffers to back up. */
  dirtyBuffers(): Record<string, string> {
    const out: Record<string, string> = {};
    for (const [p, d] of this.#docs) if (this.dirty[p] && p !== PLAYGROUND) out[p] = d.model.getValue();
    return out;
  }

  /** Restore a backed-up buffer: the file opens with the unsaved text (marked dirty). */
  async restoreBuffer(path: string, text: string) {
    if (!this.#docs.has(path)) {
      try {
        const disk = await api.fsRead(path);
        const d = this.#createDoc(path, disk);
        d.model.pushEditOperations([], [{ range: d.model.getFullModelRange(), text }], () => null);
      } catch {
        /* file gone */
      }
    }
  }

  applyEditorSettings() {
    const tabSize = settings.get<number>('editor.tabSize') ?? 2;
    for (const d of this.#docs.values()) d.model.updateOptions({ tabSize, insertSpaces: true });
  }
}

export const editor = new EditorStore();
