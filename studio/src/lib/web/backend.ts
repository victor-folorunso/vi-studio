/**
 * Vi Studio on the web: the browser stand-in for the desktop app's Rust commands (src-tauri/src).
 * Same command names, arguments and results, so the rest of Studio doesn't change. Projects live in
 * IndexedDB (db.ts); the preview is the web player (studio/player), fed through IndexedDB too.
 * Commands that need the computer (terminal, Git, store builds, the local AI) say so.
 */
import { base } from '$app/paths';
import { transform } from 'sucrase';
import * as store from './db';
import type { StoredFile } from './db';
import { templateFiles } from './templates';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Args = Record<string, any>;

// ── Events (the desktop app's `listen`) ─────────────────────────────────────

const listeners = new Map<string, Set<(payload: unknown) => void>>();
export function onEvent(event: string, cb: (payload: unknown) => void): () => void {
  if (!listeners.has(event)) listeners.set(event, new Set());
  listeners.get(event)!.add(cb);
  return () => {
    listeners.get(event)?.delete(cb);
  };
}
function emit(event: string, payload: unknown) {
  for (const cb of listeners.get(event) ?? []) cb(payload);
}

// ── The open project, kept in memory and written through to IndexedDB ──────

const IGNORED = new Set(['.vi', 'node_modules', '.git', '.expo']);
let project: string | null = null;
let files = new Map<string, StoredFile>();

function need(): string {
  if (!project) throw new Error('No project is open');
  return project;
}

/** A path inside the project: relative, forward slashes, no `..`. */
function clean(path: string): string {
  const p = String(path ?? '').replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
  if (p.split('/').some((s) => s === '..')) throw new Error(`${path} is outside the project`);
  return p;
}
const parentOf = (p: string) => (p.includes('/') ? p.slice(0, p.lastIndexOf('/')) : '');
const nameOf = (p: string) => p.slice(p.lastIndexOf('/') + 1);
const exists = (p: string) => p === '' || files.has(p);
const isDir = (p: string) => p === '' || !!files.get(p)?.dir;
const under = (p: string, dir: string) => p === dir || p.startsWith(dir + '/');
const naturalCmp = (a: string, b: string) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });

/** Add the folders above `p` that aren't stored yet. */
function withParents(p: string, put: Map<string, StoredFile>) {
  for (let d = parentOf(p); d && !files.has(d); d = parentOf(d)) {
    const entry: StoredFile = { dir: true, mtime: Date.now() };
    files.set(d, entry);
    put.set(d, entry);
  }
}

async function save(put: Map<string, StoredFile>, del: string[] = []) {
  await store.writeFiles(need(), put, del);
}

function children(dir: string): string[] {
  const out: string[] = [];
  for (const p of files.keys()) if (p !== '' && parentOf(p) === dir) out.push(p);
  return out;
}

const TEXT_EXT = /\.(vi|ts|tsx|js|jsx|json|md|txt|css|html|svg|xml|ya?ml|toml|gitignore|env|csv)$/i;
const MIME: Record<string, string> = {
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', svg: 'image/svg+xml', webp: 'image/webp',
  ico: 'image/x-icon', bmp: 'image/bmp', mp3: 'audio/mpeg', wav: 'audio/wav', ogg: 'audio/ogg', m4a: 'audio/mp4',
  aac: 'audio/aac', mp4: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime', ttf: 'font/ttf', otf: 'font/otf',
  json: 'application/json', txt: 'text/plain',
};
const extOf = (p: string) => (p.includes('.') ? p.slice(p.lastIndexOf('.') + 1).toLowerCase() : '');

function bytesToBase64(bytes: Uint8Array): string {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
function dataUrl(p: string, f: StoredFile): string {
  const mime = MIME[extOf(p)] ?? 'application/octet-stream';
  const bytes = f.bin ?? new TextEncoder().encode(f.text ?? '');
  return `data:${mime};base64,${bytesToBase64(bytes)}`;
}

/** Text files are stored as text (the editor opens them); everything else as bytes. */
export function toStored(path: string, bytes: Uint8Array): StoredFile {
  let text: string | null = null;
  if (TEXT_EXT.test(path) || !path.includes('.')) {
    try {
      text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    } catch {
      text = null;
    }
  }
  return text !== null && !text.includes('\0') ? { text, mtime: Date.now() } : { bin: bytes, mtime: Date.now() };
}

// ── Projects ────────────────────────────────────────────────────────────────

const NAME_BAD = /[\\/:*?"<>|]/;

async function open(name: string) {
  const p = await store.getProject(name);
  if (!p) throw new Error(`There is no project called ${name} in this browser`);
  files = await store.readProject(name);
  project = name;
  await store.putProject({ name, opened: Date.now() });
  store.persistStorage();
  return { name, path: name };
}

/** A new project from a template, or from files (an opened .zip / .vi). */
export async function createProject(name: string, from: Map<string, StoredFile>) {
  name = name.trim();
  if (!name || NAME_BAD.test(name) || name === '.' || name === '..') throw new Error('Pick a project name without / \\ : * ? " < > |');
  if (await store.getProject(name)) throw new Error(`A project called ${name} is already saved in this browser`);
  await store.putProject({ name, opened: Date.now() });
  await store.writeFiles(name, from);
  return { name, path: name };
}

/** A free project name: "name", "name 2", "name 3"… */
export async function freeName(name: string): Promise<string> {
  const taken = new Set((await store.listProjects()).map((p) => p.name.toLowerCase()));
  if (!taken.has(name.toLowerCase())) return name;
  for (let n = 2; ; n++) if (!taken.has(`${name} ${n}`.toLowerCase())) return `${name} ${n}`;
}

/** Files of the open project (or of another saved one), for download. */
export async function projectFiles(name?: string): Promise<Map<string, StoredFile>> {
  if (!name || name === project) return new Map(files);
  return store.readProject(name);
}

export async function deleteSavedProject(name: string): Promise<void> {
  if (name === project) throw new Error('Close the project before deleting it');
  await store.deleteProject(name);
}

/** Put files the person picked (or dropped) into folder `dest` of the open project. */
export async function importFiles(picked: File[], dest: string): Promise<string[]> {
  need();
  const dir = clean(dest);
  const put = new Map<string, StoredFile>();
  const out: string[] = [];
  for (const f of picked) {
    const rel = clean((f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name);
    const target = freePath(dir ? `${dir}/${rel}` : rel);
    const entry = toStored(target, new Uint8Array(await f.arrayBuffer()));
    withParents(target, put);
    files.set(target, entry);
    put.set(target, entry);
    out.push(target);
  }
  await save(put);
  changed(out);
  return out;
}

function freePath(p: string): string {
  if (!files.has(p)) return p;
  const dir = parentOf(p);
  const name = nameOf(p);
  const dot = name.lastIndexOf('.');
  const [stem, ext] = dot > 0 ? [name.slice(0, dot), name.slice(dot)] : [name, ''];
  for (let n = 1; ; n++) {
    const cand = `${stem} copy${n === 1 ? '' : ` ${n}`}${ext}`;
    const full = dir ? `${dir}/${cand}` : cand;
    if (!files.has(full)) return full;
  }
}

function changed(paths: string[]) {
  emit('fs://changed', paths);
}

// ── The preview (web player) ────────────────────────────────────────────────

/** The web player (built from studio/player into static/player). */
export const PLAYER_URL = `${base}/player/index.html`;
type Status = { state: string; webUrl: string | null; expUrl: string | null; port: number | null; tunnel: boolean; message: string | null; errorKind: null };
let status: Status = { state: 'stopped', webUrl: null, expUrl: null, port: null, tunnel: false, message: null, errorKind: null };
const setStatus = (s: Partial<Status>) => {
  status = { ...status, ...s };
  emit('preview://status', status);
};
const log = (line: string, stream: 'system' | 'stderr' = 'system') => emit('preview://log', { stream, line });

let lastBuild: Record<string, string> = {};
let warnedPackages = '';

function playerDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('vi-player', 1);
    open.onupgradeneeded = () => open.result.createObjectStore('build');
    open.onsuccess = () => resolve(open.result);
    open.onerror = () => reject(open.error);
  });
}

/** Compile the generated TypeScript to plain JavaScript and hand it to the player. */
async function writePreview(out: Record<string, string>): Promise<string[]> {
  const written = Object.keys(out).filter((k) => lastBuild[k] !== out[k]);
  lastBuild = { ...out };
  const modules: Record<string, string> = {};
  for (const [path, code] of Object.entries(out)) {
    if (path === 'vi-packages.json') {
      try {
        const list: string[] = JSON.parse(code).packages ?? [];
        const key = list.join(',');
        if (list.length && key !== warnedPackages) {
          log(`⚠ Packages (${list.join(', ')}) aren't available in the web preview: they work in the desktop app and in phone builds.`, 'stderr');
        }
        warnedPackages = key;
      } catch {
        /* ignore */
      }
      continue;
    }
    if (!/\.(tsx?|jsx?)$/i.test(path)) continue;
    try {
      modules[path.replace(/\.(tsx?|jsx)$/i, '.js')] = transform(code, {
        transforms: ['typescript', 'jsx', 'imports'],
        jsxRuntime: 'automatic',
        production: true,
        filePath: path,
      }).code;
    } catch (e) {
      log(`${path}: ${e instanceof Error ? e.message : e}`, 'stderr');
      return [];
    }
  }
  const assets: Record<string, string> = {};
  for (const [p, f] of files) {
    if (f.dir || p.split('/').some((s) => IGNORED.has(s))) continue;
    if (/^(image|audio|video|font)\//.test(MIME[extOf(p)] ?? '')) assets[p] = dataUrl(p, f);
  }
  const build = { modules, assets, stamp: Date.now() };
  const db = await playerDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction('build', 'readwrite');
    tx.objectStore('build').put(build, 'current');
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
  try {
    const ch = new BroadcastChannel('vi-player');
    ch.postMessage({ stamp: build.stamp });
    ch.close();
  } catch {
    /* the Reload button still works */
  }
  return written;
}

// ── Commands ────────────────────────────────────────────────────────────────

const DESKTOP_ONLY: Record<string, string> = {
  ai: 'The local AI assistant',
  term: 'The terminal',
  git: 'Source control',
  build: 'Store builds',
};

export async function webInvoke<T>(cmd: string, a: Args = {}): Promise<T> {
  return (await run(cmd, a)) as T;
}

async function run(cmd: string, a: Args): Promise<unknown> {
  switch (cmd) {
    // projects
    case 'startup_paths':
      return [];
    case 'recent_list':
      return (await store.listProjects()).map((p) => ({ name: p.name, path: p.name }));
    case 'recent_remove':
      return; // the list is the saved projects; deleting one is its own action
    case 'path_is_dir':
      return !!(await store.getProject(a.path));
    case 'project_open':
      return open(a.path);
    case 'project_create': {
      const name = String(a.name).trim();
      return createProject(name, templateFiles(a.template ?? 'blank', name));
    }
    case 'project_init': {
      const name = need();
      if ([...files.keys()].some((p) => p.toLowerCase().endsWith('.vi'))) throw new Error('This project already has .vi files.');
      const put = templateFiles(a.template ?? 'blank', name);
      for (const [p, f] of [...put]) {
        if (files.has(p)) put.delete(p);
        else files.set(p, f);
      }
      await save(put);
      return { name, path: name };
    }
    case 'project_close':
      project = null;
      files = new Map();
      return;

    // files
    case 'fs_list': {
      need();
      const tree = (dir: string): unknown[] =>
        children(dir)
          .filter((p) => !IGNORED.has(nameOf(p)))
          .sort((x, y) => Number(isDir(y)) - Number(isDir(x)) || naturalCmp(nameOf(x), nameOf(y)))
          .map((p) => ({ name: nameOf(p), path: p, is_dir: isDir(p), children: isDir(p) ? tree(p) : [] }));
      return tree('');
    }
    case 'fs_read': {
      need();
      const p = clean(a.path);
      const f = files.get(p);
      if (!f || f.dir) throw new Error(`${p}: not found`);
      return f.text ?? new TextDecoder().decode(f.bin);
    }
    case 'fs_write': {
      need();
      const p = clean(a.path);
      const put = new Map<string, StoredFile>();
      withParents(p, put);
      const entry: StoredFile = { text: String(a.content), mtime: Date.now() };
      files.set(p, entry);
      put.set(p, entry);
      await save(put);
      return;
    }
    case 'fs_create': {
      need();
      const p = clean(a.path);
      if (exists(p)) throw new Error(`${p} already exists`);
      const put = new Map<string, StoredFile>();
      withParents(p, put);
      const entry: StoredFile = a.isDir ? { dir: true, mtime: Date.now() } : { text: '', mtime: Date.now() };
      files.set(p, entry);
      put.set(p, entry);
      await save(put);
      changed([p]);
      return;
    }
    case 'fs_rename':
      return move(clean(a.from), clean(a.to));
    case 'fs_delete':
    case 'ws_delete_permanent': {
      need();
      const p = clean(a.path);
      if (!p) throw new Error('Refusing to delete the project');
      const gone = [...files.keys()].filter((k) => under(k, p));
      for (const k of gone) files.delete(k);
      await save(new Map(), gone);
      changed([p]);
      return;
    }
    case 'fs_search':
      return search(String(a.query), !!a.caseSensitive, !!a.wholeWord);

    // the Explorer
    case 'ws_list_dir': {
      need();
      const dir = clean(a.path);
      const ex = new Set<string>(a.exclude ?? []);
      return children(dir)
        .filter((p) => !ex.has(nameOf(p)))
        .map((p) => ({ name: nameOf(p), path: p, is_dir: isDir(p) }))
        .sort((x, y) => Number(y.is_dir) - Number(x.is_dir) || naturalCmp(x.name, y.name));
    }
    case 'ws_all_files': {
      need();
      const ex = new Set<string>(a.exclude ?? []);
      return [...files.entries()].filter(([p, f]) => !f.dir && !p.split('/').some((s) => ex.has(s))).map(([p]) => p);
    }
    case 'ws_info': {
      need();
      const p = clean(a.path);
      const f = p === '' ? ({ dir: true, mtime: 0 } as StoredFile) : files.get(p);
      if (!f) throw new Error(`${p}: not found`);
      const size = f.bin?.length ?? (f.text !== undefined ? new TextEncoder().encode(f.text).length : 0);
      return { size, is_dir: !!f.dir, binary: !!f.bin, modified_ms: f.mtime };
    }
    case 'ws_read_data_url': {
      need();
      const p = clean(a.path);
      const f = files.get(p);
      if (!f || f.dir) throw new Error(`${p}: not found`);
      return dataUrl(p, f);
    }
    case 'ws_transfer':
      return transfer((a.sources as string[]).map(clean), clean(a.dest), !!a.copy);
    case 'ws_abs_path':
      return `${need()}/${clean(a.path)}`;
    case 'ws_watch':
    case 'ws_unwatch':
      return;
    case 'ws_import':
      throw new Error('In the browser, use Upload Files… to add files.');
    case 'ws_export_expo':
      throw new Error('Exporting an Expo project needs the Vi Studio desktop app. Download the project and open it there.');

    // settings and other config files
    case 'config_load':
      return store.configGet(a.name);
    case 'config_save':
      return store.configPut(a.name, a.json);

    // the preview
    case 'check_node':
      return { node: 'browser', npm: null, npx: null };
    case 'preview_status':
      return status;
    case 'preview_start':
      setStatus({ state: 'running', webUrl: PLAYER_URL, message: null });
      log('▶ The preview runs in this browser');
      return;
    case 'preview_stop':
      setStatus({ state: 'stopped', webUrl: null });
      return;
    case 'preview_tunnel':
      return;
    case 'preview_write':
      return writePreview(a.files);
  }
  const area = Object.keys(DESKTOP_ONLY).find((k) => cmd.startsWith(k + '_'));
  throw new Error(`${area ? DESKTOP_ONLY[area] : 'This'} needs the Vi Studio desktop app.`);
}

async function move(from: string, to: string) {
  need();
  if (!files.has(from)) throw new Error(`${from}: not found`);
  if (exists(to)) throw new Error(`${to} already exists`);
  if (under(to, from)) throw new Error(`Can't put ${nameOf(from)} inside itself`);
  const put = new Map<string, StoredFile>();
  const del: string[] = [];
  withParents(to, put);
  for (const [k, f] of [...files]) {
    if (!under(k, from)) continue;
    const nk = to + k.slice(from.length);
    files.delete(k);
    files.set(nk, f);
    del.push(k);
    put.set(nk, f);
  }
  await save(put, del);
  changed([from, to]);
}

async function transfer(sources: string[], dest: string, copy: boolean): Promise<string[]> {
  need();
  if (!isDir(dest)) throw new Error(`${dest} is not a folder`);
  const out: string[] = [];
  for (const src of sources) {
    if (!files.has(src)) continue;
    if (under(dest, src)) throw new Error(`Can't put ${nameOf(src)} inside itself`);
    if (!copy && parentOf(src) === dest) continue;
    const target = freePath(dest ? `${dest}/${nameOf(src)}` : nameOf(src));
    if (copy) {
      const put = new Map<string, StoredFile>();
      for (const [k, f] of [...files]) {
        if (!under(k, src)) continue;
        const nk = target + k.slice(src.length);
        const c = { ...f, mtime: Date.now() };
        files.set(nk, c);
        put.set(nk, c);
      }
      await save(put);
    } else {
      await move(src, target);
    }
    out.push(target);
  }
  changed(out);
  return out;
}

function search(query: string, caseSensitive: boolean, wholeWord: boolean) {
  need();
  if (!query) return [];
  const needle = caseSensitive ? query : query.toLowerCase();
  const word = /[\p{L}\p{N}_]/u;
  const hits: unknown[] = [];
  for (const [p, f] of files) {
    if (f.text === undefined || p.split('/').some((s) => IGNORED.has(s))) continue;
    const lines = f.text.split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      const hay = caseSensitive ? lines[i] : lines[i].toLowerCase();
      let start = 0;
      for (;;) {
        const at = hay.indexOf(needle, start);
        if (at < 0) break;
        const end = at + needle.length;
        const ok = !wholeWord || (!word.test(hay[at - 1] ?? '') && !word.test(hay[end] ?? ''));
        if (ok) {
          hits.push({ path: p, line: i + 1, col: [...hay.slice(0, at)].length + 1, len: [...needle].length, text: lines[i].slice(0, 400) });
          if (hits.length >= 2000) return hits;
        }
        start = Math.max(end, at + 1);
      }
    }
  }
  return hits;
}
