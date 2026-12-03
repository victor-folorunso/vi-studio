/**
 * Thin wrappers around Tauri APIs. Outside the desktop app (Vi Studio on the web) the same calls go
 * to the browser stand-in in $lib/web/backend: projects in IndexedDB, the preview in the web player.
 */
import type { UnlistenFn } from '@tauri-apps/api/event';

export const isTauri = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;

/** Vi Studio on the web (GitHub Pages): no Tauri, the browser stand-in instead. */
export const isWeb = !isTauri;

export class NotInTauri extends Error {
  constructor() {
    super('This needs the Vi Studio desktop app.');
  }
}

async function invoke<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  if (!isTauri) return (await import('$lib/web/backend')).webInvoke<T>(cmd, args);
  const { invoke } = await import('@tauri-apps/api/core');
  return invoke<T>(cmd, args);
}

export async function listen<T>(event: string, cb: (payload: T) => void): Promise<UnlistenFn> {
  if (!isTauri) return (await import('$lib/web/backend')).onEvent(event, cb as (p: unknown) => void);
  const { listen } = await import('@tauri-apps/api/event');
  return listen<T>(event, (e) => cb(e.payload));
}

// ── Types shared with Rust ──────────────────────────────────────────────────

export interface ProjectInfo {
  path: string;
  name: string;
}

export interface FileEntry {
  name: string;
  path: string;
  is_dir: boolean;
  children: FileEntry[];
}

export type PreviewState = 'stopped' | 'installing' | 'starting' | 'running' | 'error';

export interface PreviewStatus {
  state: PreviewState;
  webUrl: string | null;
  expUrl: string | null;
  port: number | null;
  tunnel: boolean;
  message: string | null;
  errorKind: 'node-missing' | 'template-missing' | 'ngrok-missing' | 'install-failed' | 'exited' | null;
}

export interface LogLine {
  stream: 'stdout' | 'stderr' | 'system';
  line: string;
}

export interface SearchHit {
  path: string;
  line: number;
  col: number;
  len: number;
  text: string;
}

export interface DirEntry {
  name: string;
  path: string;
  is_dir: boolean;
}

export interface FileInfo {
  size: number;
  is_dir: boolean;
  binary: boolean;
  modified_ms: number;
}

export interface NodeInfo {
  node: string | null;
  npm: string | null;
  npx: string | null;
}

// ── Window ──────────────────────────────────────────────────────────────────

async function win() {
  const { getCurrentWindow } = await import('@tauri-apps/api/window');
  return getCurrentWindow();
}

export const windowControls = {
  async close() {
    if (isTauri) (await win()).close();
  },
  async minimize() {
    if (isTauri) (await win()).minimize();
  },
  async toggleMaximize() {
    if (isTauri) (await win()).toggleMaximize();
  },
};

// ── Dialogs / opener ────────────────────────────────────────────────────────

export async function pickFolder(title: string): Promise<string | null> {
  if (!isTauri) throw new NotInTauri();
  const { open } = await import('@tauri-apps/plugin-dialog');
  const r = await open({ directory: true, multiple: false, title });
  return typeof r === 'string' ? r : null;
}

export async function openExternal(url: string): Promise<void> {
  if (!isTauri) {
    window.open(url, '_blank', 'noopener');
    return;
  }
  const { openUrl } = await import('@tauri-apps/plugin-opener');
  await openUrl(url);
}

// ── Project / files ─────────────────────────────────────────────────────────

export const api = {
  projectOpen: (path: string) => invoke<ProjectInfo>('project_open', { path }),
  projectCreate: (parent: string, name: string, template: string) =>
    invoke<ProjectInfo>('project_create', { parent, name, template }),
  /** Write a template (blank when omitted) into the open folder; fails if it already has .vi files. */
  projectInit: (template?: string) => invoke<ProjectInfo>('project_init', { template: template ?? null }),
  startupPaths: () => invoke<string[]>('startup_paths'),
  pathIsDir: (path: string) => invoke<boolean>('path_is_dir', { path }),
  projectClose: () => invoke<void>('project_close'),
  recentList: () => invoke<ProjectInfo[]>('recent_list'),
  recentRemove: (path: string) => invoke<void>('recent_remove', { path }),

  fsList: () => invoke<FileEntry[]>('fs_list'),
  fsRead: (path: string) => invoke<string>('fs_read', { path }),
  fsWrite: (path: string, content: string) => invoke<void>('fs_write', { path, content }),
  fsCreate: (path: string, isDir: boolean) => invoke<void>('fs_create', { path, isDir }),
  fsRename: (from: string, to: string) => invoke<void>('fs_rename', { from, to }),
  fsDelete: (path: string) => invoke<void>('fs_delete', { path }),

  previewStart: (projectDir: string, tunnel?: boolean) => invoke<void>('preview_start', { projectDir, tunnel }),
  previewStop: () => invoke<void>('preview_stop'),
  previewStatus: () => invoke<PreviewStatus>('preview_status'),
  previewTunnel: (enabled: boolean) => invoke<void>('preview_tunnel', { enabled }),
  previewWrite: (projectDir: string, files: Record<string, string>) =>
    invoke<string[]>('preview_write', { projectDir, files }),
  checkNode: () => invoke<NodeInfo>('check_node'),

  fsSearch: (query: string, caseSensitive: boolean, wholeWord: boolean) =>
    invoke<SearchHit[]>('fs_search', { query, caseSensitive, wholeWord }),
  listDir: (path: string, exclude: string[]) => invoke<DirEntry[]>('ws_list_dir', { path, exclude }),
  allFiles: (exclude: string[]) => invoke<string[]>('ws_all_files', { exclude }),
  info: (path: string) => invoke<FileInfo>('ws_info', { path }),
  readDataUrl: (path: string) => invoke<string>('ws_read_data_url', { path }),
  transfer: (sources: string[], dest: string, copy: boolean) => invoke<string[]>('ws_transfer', { sources, dest, copy }),
  importPaths: (sources: string[], dest: string) => invoke<string[]>('ws_import', { sources, dest }),
  deletePermanent: (path: string) => invoke<void>('ws_delete_permanent', { path }),
  absPath: (path: string) => invoke<string>('ws_abs_path', { path }),
  watch: () => invoke<void>('ws_watch'),
  unwatch: () => invoke<void>('ws_unwatch'),
  exportExpo: (dest: string) => invoke<string>('ws_export_expo', { dest }),
  /** Write app.json / eas.json for a store build; returns the folder to run `eas build` in. */
  buildPrepare: (manifest: { name: string; id: string; version: string; slug: string; icon: string | null; splash: { color: string; image: string | null } | null; scheme: string | null; website: string | null; ads: { android: string; ios: string } | null; mapsKey: string | null }) =>
    invoke<string>('build_prepare', { manifest }),

  // Local AI (see src-tauri/src/ai.rs)
  aiHardware: () => invoke<import('$lib/ai/catalog').Hardware>('ai_hardware'),
  aiHfFiles: (repo: string) => invoke<Array<{ path: string; size: number; url: string }>>('ai_hf_files', { repo }),
  aiRuntimeRelease: () => invoke<{ tag: string; assets: Array<{ path: string; size: number; url: string }> }>('ai_runtime_release'),
  aiDownload: (id: string, url: string, dest: string, total: number) => invoke<void>('ai_download', { id, url, dest, total }),
  aiCancel: (id: string) => invoke<void>('ai_cancel', { id }),
  aiStatus: () =>
    invoke<{ runtime: string | null; models: Array<{ file: string; size: number }>; server: { port: number; key: string; model: string; ctx: number } | null }>('ai_status'),
  aiInstallRuntime: (archive: string, backend: string, tag: string) => invoke<string>('ai_install_runtime', { archive, backend, tag }),
  aiDeleteModel: (file: string) => invoke<void>('ai_delete_model', { file }),
  aiStart: (model: string, ctx: number, gpuLayers: number, cpuMoe: boolean) =>
    invoke<{ port: number; key: string; model: string; ctx: number }>('ai_start', { model, ctx, gpuLayers, cpuMoe }),
  aiStop: () => invoke<void>('ai_stop'),
  aiServerLog: (lines: number) => invoke<string>('ai_server_log', { lines }),

  termShells: () => invoke<Array<{ id: string; label: string }>>('term_shells'),
  termSpawn: (cwd: string | null, shell: string | null, cols: number, rows: number) =>
    invoke<number>('term_spawn', { cwd, shell, cols, rows }),
  termWrite: (id: number, data: string) => invoke<void>('term_write', { id, data }),
  termResize: (id: number, cols: number, rows: number) => invoke<void>('term_resize', { id, cols, rows }),
  termKill: (id: number) => invoke<void>('term_kill', { id }),

  // Source control (see src-tauri/src/git.rs)
  gitInfo: () => invoke<GitInfo>('git_info'),
  gitDownload: () => invoke<string>('git_download'),
  gitStatus: () => invoke<GitStatus>('git_status'),
  gitInit: () => invoke<GitStatus>('git_init'),
  gitStage: (paths: string[]) => invoke<void>('git_stage', { paths }),
  gitUnstage: (paths: string[]) => invoke<void>('git_unstage', { paths }),
  gitDiscard: (tracked: string[], untracked: string[]) => invoke<void>('git_discard', { tracked, untracked }),
  gitIdentity: () => invoke<{ name: string | null; email: string | null }>('git_identity'),
  gitSetIdentity: (name: string, email: string, global: boolean) => invoke<void>('git_set_identity', { name, email, global }),
  gitCommit: (message: string, all: boolean) => invoke<string>('git_commit', { message, all }),
  gitLog: (limit: number) => invoke<GitCommit[]>('git_log', { limit }),
  gitBranches: () => invoke<GitBranch[]>('git_branches'),
  gitCheckout: (name: string, create: boolean) => invoke<void>('git_checkout', { name, create }),
  gitShow: (path: string, rev: 'HEAD' | 'INDEX') => invoke<string>('git_show', { path, rev }),
  gitFetch: () => invoke<void>('git_fetch'),
  gitPull: () => invoke<void>('git_pull'),
  gitPush: () => invoke<void>('git_push'),
  gitAddRemote: (url: string) => invoke<void>('git_add_remote', { url }),
  gitGhReady: () => invoke<boolean>('git_gh_ready'),
  gitGhCreate: (name: string, isPrivate: boolean) => invoke<string>('git_gh_create', { name, private: isPrivate }),
};

export interface GitInfo {
  version: string | null;
  bundled: boolean;
  canDownload: boolean;
  os: string;
}
export interface GitChange {
  path: string;
  origPath: string | null;
  /** Index status ('.' = unchanged, '?' = untracked). */
  x: string;
  /** Working tree status. */
  y: string;
  conflict: boolean;
}
export interface GitStatus {
  repo: boolean;
  parentRepo: string | null;
  branch: string | null;
  oid: string | null;
  upstream: string | null;
  ahead: number;
  behind: number;
  files: GitChange[];
  remote: string | null;
  remoteUrl: string | null;
  merging: boolean;
}
export interface GitCommit {
  hash: string;
  short: string;
  subject: string;
  author: string;
  time: number;
}
export interface GitBranch {
  name: string;
  current: boolean;
  remote: boolean;
  upstream: string | null;
}

// ── Config files in the app config dir (settings, learn progress, session, backup) ──

export async function configLoad(name: string): Promise<string | null> {
  return invoke<string | null>('config_load', { name });
}
export async function configSave(name: string, json: string): Promise<void> {
  return invoke<void>('config_save', { name, json });
}

export async function pickFile(title: string): Promise<string | null> {
  if (!isTauri) throw new NotInTauri();
  const { open } = await import('@tauri-apps/plugin-dialog');
  const r = await open({ directory: false, multiple: false, title });
  return typeof r === 'string' ? r : null;
}

export async function revealInOs(absPath: string): Promise<void> {
  if (!isTauri) throw new NotInTauri();
  const { revealItemInDir } = await import('@tauri-apps/plugin-opener');
  await revealItemInDir(absPath);
}

/** Native OS file drops onto the window. */
export async function onFileDrop(cb: (paths: string[]) => void): Promise<UnlistenFn> {
  if (!isTauri) return () => {};
  const { getCurrentWebview } = await import('@tauri-apps/api/webview');
  return getCurrentWebview().onDragDropEvent((e) => {
    if (e.payload.type === 'drop') cb(e.payload.paths);
  });
}

export async function onCloseRequested(cb: () => Promise<boolean>): Promise<UnlistenFn> {
  if (!isTauri) return () => {};
  const w = await win();
  return w.onCloseRequested(async (e) => {
    const allow = await cb();
    if (!allow) e.preventDefault();
  });
}

export async function clipboardWrite(text: string) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    /* ignore */
  }
}
