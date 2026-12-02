/**
 * Source control: Git status for the open project, staging, commits, branches, sync and
 * "Publish to GitHub". All git work happens in Rust (src-tauri/src/git.rs); this store keeps
 * the state, asks the questions (confirmations, name/email, URLs) and refreshes (debounced)
 * on window focus, saves and file-watcher events.
 */
import { api, isTauri, listen, openExternal, type GitChange, type GitCommit, type GitInfo, type GitStatus } from '$lib/tauri';
import { choice, dialogs, errMsg } from './dialogs.svelte';
import { contextMenu, notify, type MenuItem } from './ui.svelte';
import { workspace } from './workspace.svelte';
import { editor, type DiffSide } from './editor.svelte';
import { layout } from './layout.svelte';

const SMART_COMMIT_KEY = 'vi-studio.git.smartCommit';

/** Status letter and colour for a change (VS Code style). */
export function letterOf(c: GitChange, staged: boolean): { letter: string; color: string; title: string } {
  if (c.conflict) return { letter: '!', color: 'var(--red)', title: 'Conflict' };
  if (c.x === '?') return { letter: 'U', color: 'var(--green)', title: 'Untracked' };
  const s = staged ? c.x : c.y;
  switch (s) {
    case 'M':
    case 'T':
      return { letter: 'M', color: 'var(--yellow)', title: 'Modified' };
    case 'A':
      return { letter: 'A', color: 'var(--green)', title: 'Added' };
    case 'D':
      return { letter: 'D', color: 'var(--red)', title: 'Deleted' };
    case 'R':
      return { letter: 'R', color: 'var(--blue-bright)', title: 'Renamed' };
    case 'C':
      return { letter: 'C', color: 'var(--blue-bright)', title: 'Copied' };
    default:
      return { letter: s, color: 'var(--text-3)', title: s };
  }
}

/** Short "3 min ago" style time. */
export function ago(unixSeconds: number): string {
  const s = Math.max(0, Date.now() / 1000 - unixSeconds);
  if (s < 60) return 'now';
  const m = Math.floor(s / 60);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} hr`;
  const d = Math.floor(h / 24);
  if (d < 30) return `${d} day${d > 1 ? 's' : ''}`;
  const mo = Math.floor(d / 30);
  if (mo < 12) return `${mo} mo`;
  return `${Math.floor(d / 365)} yr`;
}

class GitStore {
  info = $state<GitInfo | null>(null);
  status = $state<GitStatus | null>(null);
  log = $state.raw<GitCommit[]>([]);
  message = $state('');
  /** Label of the running operation (Committing…, Pushing…), or null. */
  busy = $state<string | null>(null);
  downloading = $state(false);
  /** Last error from refreshing (shown in the view). */
  error = $state<string | null>(null);
  /** Bumped after every refresh; diff tabs reload on it. */
  tick = $state(0);
  /** Asks the commit box to take focus. */
  focusTick = $state(0);

  #timer: ReturnType<typeof setTimeout> | undefined;
  #started = false;
  #project: string | null = null;
  #refreshing = false;
  #again = false;

  get repo() {
    return !!this.status?.repo;
  }
  get branch() {
    return this.status?.branch ?? (this.status?.oid ? this.status.oid.slice(0, 7) : null);
  }
  get conflicts() {
    return this.status?.files.filter((f) => f.conflict) ?? [];
  }
  get staged() {
    return this.status?.files.filter((f) => !f.conflict && f.x !== '.' && f.x !== '?') ?? [];
  }
  get unstaged() {
    return this.status?.files.filter((f) => !f.conflict && (f.y !== '.' || f.x === '?')) ?? [];
  }
  /** Files with changes (each counted once): the activity bar badge. */
  get count() {
    return this.status?.files.length ?? 0;
  }

  /** Once at startup (from the Sidebar). */
  init() {
    if (this.#started) return;
    this.#started = true;
    void this.loadInfo();
    void listen<string[]>('fs://changed', () => this.schedule());
    if (typeof window !== 'undefined') window.addEventListener('focus', () => this.schedule(150));
    $effect.root(() => {
      // Project opened / closed.
      $effect(() => {
        const p = workspace.info?.path ?? null;
        if (p === this.#project) return;
        this.#project = p;
        this.status = null;
        this.log = [];
        this.message = '';
        this.error = null;
        this.schedule(0);
      });
      // Saves (dirty → clean) and edits: cheap, debounced.
      $effect(() => {
        void Object.values(editor.dirty).filter(Boolean).length;
        this.schedule(600);
      });
    });
  }

  async loadInfo() {
    if (!isTauri) return;
    try {
      this.info = await api.gitInfo();
    } catch (e) {
      this.info = { version: null, bundled: false, canDownload: false, os: '' };
      this.error = errMsg(e);
    }
  }

  schedule(ms = 400) {
    clearTimeout(this.#timer);
    this.#timer = setTimeout(() => void this.refresh(), ms);
  }

  async refresh() {
    if (!isTauri || !workspace.info) {
      this.status = null;
      return;
    }
    if (this.#refreshing) {
      this.#again = true;
      return;
    }
    this.#refreshing = true;
    try {
      if (!this.info?.version) await this.loadInfo(); // Git may have been installed meanwhile
      if (!this.info?.version) return;
      const st = await api.gitStatus();
      this.status = st;
      this.error = null;
      this.log = st.repo && st.oid ? await api.gitLog(30).catch(() => []) : [];
    } catch (e) {
      this.error = errMsg(e);
    } finally {
      this.#refreshing = false;
      this.tick++;
      if (this.#again) {
        this.#again = false;
        this.schedule(50);
      }
    }
  }

  /** Run an operation with a busy label; errors become toasts. Returns false on failure. */
  async #op(label: string, fn: () => Promise<unknown>): Promise<boolean> {
    if (this.busy) {
      notify.info(`Wait for "${this.busy}" to finish.`);
      return false;
    }
    this.busy = label;
    try {
      await fn();
      return true;
    } catch (e) {
      notify.error(errMsg(e));
      return false;
    } finally {
      this.busy = null;
      await this.refresh();
    }
  }

  #needProject() {
    if (!workspace.info) {
      notify.warn('Open a project folder first.');
      return false;
    }
    if (!this.info?.version) {
      layout.showView('scm');
      notify.warn('Git isn\'t available yet. Set it up in the Source Control view.');
      return false;
    }
    return true;
  }
  #needRepo() {
    if (!this.#needProject()) return false;
    if (!this.repo) {
      layout.showView('scm');
      notify.warn('This project isn\'t a Git repository yet.', [{ label: 'Initialize Repository', run: () => void this.initRepo() }]);
      return false;
    }
    return true;
  }

  // ── Git itself ────────────────────────────────────────────────────────────

  async downloadGit() {
    if (this.downloading) return;
    this.downloading = true;
    try {
      const v = await api.gitDownload();
      notify.info(`Git is ready (${v}).`);
      await this.loadInfo();
      await this.refresh();
    } catch (e) {
      notify.error(errMsg(e), [{ label: 'Get Git', run: () => void openExternal('https://git-scm.com/downloads') }]);
    } finally {
      this.downloading = false;
    }
  }

  async recheck() {
    this.info = null;
    await this.loadInfo();
    await this.refresh();
  }

  // ── Repository ────────────────────────────────────────────────────────────

  async initRepo() {
    if (!this.#needProject()) return;
    await this.#op('Creating repository…', async () => {
      this.status = await api.gitInit();
      notify.info('Created a Git repository for this project. Your files show up under Changes: write a message and commit them.');
    });
    layout.showView('scm');
  }

  async stage(paths: string[]) {
    await this.#op('Staging…', () => api.gitStage(paths));
  }
  async stageAll() {
    if (!this.#needRepo()) return;
    await this.#op('Staging…', () => api.gitStage([]));
  }
  async unstage(changes: GitChange[]) {
    const paths = changes.flatMap((c) => (c.origPath ? [c.path, c.origPath] : [c.path]));
    await this.#op('Unstaging…', () => api.gitUnstage(paths));
  }
  async unstageAll() {
    if (!this.#needRepo()) return;
    await this.#op('Unstaging…', () => api.gitUnstage([]));
  }

  /** Throw away working-tree changes, after asking. Untracked files go to the Recycle Bin / Trash. */
  async discard(changes: GitChange[]) {
    if (!changes.length) return;
    const untracked = changes.filter((c) => c.x === '?').map((c) => c.path);
    const tracked = changes.filter((c) => c.x !== '?').map((c) => c.path);
    const one = changes.length === 1 ? changes[0].path.slice(changes[0].path.lastIndexOf('/') + 1) : null;
    const title = one ? `Discard changes in ${one}?` : `Discard changes in ${changes.length} files?`;
    const parts: string[] = [];
    if (tracked.length) parts.push(`${tracked.length === 1 && one ? 'The file' : `${tracked.length} file${tracked.length > 1 ? 's' : ''}`} will go back to the last staged or committed version. These edits can't be undone.`);
    if (untracked.length) parts.push(`${untracked.length === 1 && one ? 'This new file' : `${untracked.length} new file${untracked.length > 1 ? 's' : ''}`} will be moved to the Recycle Bin / Trash.`);
    const list = changes.length > 1 ? '\n\n' + changes.slice(0, 8).map((c) => c.path).join('\n') + (changes.length > 8 ? '\n…' : '') : '';
    const r = await choice.choose(title, parts.join('\n') + list, [
      { id: 'cancel', label: 'Cancel' },
      { id: 'discard', label: one ? 'Discard Changes' : `Discard ${changes.length} Files`, danger: true },
    ]);
    if (r !== 'discard') return;
    await this.#op('Discarding…', async () => {
      await api.gitDiscard(tracked, untracked);
      // Open editors without unsaved edits pick up the file from disk through the watcher.
    });
  }

  async discardAll() {
    if (!this.#needRepo()) return;
    await this.discard(this.unstaged);
  }

  // ── Commit ────────────────────────────────────────────────────────────────

  /** First commit on this computer: ask for name and email once. */
  async ensureIdentity(): Promise<boolean> {
    const id = await api.gitIdentity();
    if (id.name && id.email) return true;
    const name = await dialogs.ask({
      title: 'Your name for commits',
      message: 'Git saves a name and email with every commit. Others see them if you share the project (for example on GitHub).',
      value: id.name ?? '',
      placeholder: 'Ada Lovelace',
      okLabel: 'Next',
    });
    if (!name) return false;
    const email = await dialogs.ask({
      title: 'Your email for commits',
      message: 'Use the email of your GitHub account (or GitHub\'s private "noreply" address) so commits link to you.',
      value: id.email ?? '',
      placeholder: 'you@example.com',
      okLabel: 'Next',
    });
    if (!email) return false;
    const scope = await choice.choose('Save your name and email', `${name} <${email}>`, [
      { id: 'global', label: 'For all projects on this computer', primary: true },
      { id: 'local', label: 'Only this project' },
      { id: 'cancel', label: 'Cancel' },
    ]);
    if (!scope || scope === 'cancel') return false;
    try {
      await api.gitSetIdentity(name, email, scope === 'global');
      return true;
    } catch (e) {
      notify.error(errMsg(e));
      return false;
    }
  }

  async commit() {
    if (!this.#needRepo()) return;
    if (this.busy) return;
    if (this.conflicts.length) {
      notify.warn('Resolve the conflicts first: fix the files, then stage them (+).');
      return;
    }
    if (!this.staged.length && !this.unstaged.length) {
      notify.info('There are no changes to commit.');
      return;
    }
    if (!this.message.trim()) {
      layout.showView('scm');
      this.focusTick++;
      notify.info('Type a message that says what you changed, then commit.');
      return;
    }
    let all = false;
    if (!this.staged.length) {
      let always = false;
      try {
        always = localStorage.getItem(SMART_COMMIT_KEY) === 'always';
      } catch {
        /* ignore */
      }
      if (!always) {
        const r = await choice.choose(
          'There are no staged changes to commit.',
          'Would you like to stage all your changes and commit them directly?',
          [
            { id: 'yes', label: 'Yes', primary: true },
            { id: 'always', label: 'Always' },
            { id: 'cancel', label: 'Cancel' },
          ],
        );
        if (!r || r === 'cancel') return;
        if (r === 'always')
          try {
            localStorage.setItem(SMART_COMMIT_KEY, 'always');
          } catch {
            /* ignore */
          }
      }
      all = true;
    }
    if (!(await this.ensureIdentity())) return;
    const msg = this.message;
    await this.#op('Committing…', async () => {
      const hash = await api.gitCommit(msg, all);
      if (this.message === msg) this.message = '';
      notify.info(`Committed ${hash}.${this.status?.remote ? '' : ' To back it up online, use Publish to GitHub.'}`);
    });
  }

  // ── Branches ──────────────────────────────────────────────────────────────

  async createBranch() {
    if (!this.#needRepo()) return;
    const name = await dialogs.ask({ title: 'Create Branch', message: 'A branch is a separate line of work. The new branch starts from where you are now.', placeholder: 'new-feature', okLabel: 'Create' });
    if (!name) return;
    await this.#op('Creating branch…', () => api.gitCheckout(name.trim().replace(/\s+/g, '-'), true));
  }

  /** Branch picker (a menu near `at`, or at the top centre when run from the palette). */
  async pickBranch(at?: { clientX: number; clientY: number }) {
    if (!this.#needRepo()) return;
    let list: Awaited<ReturnType<typeof api.gitBranches>> = [];
    try {
      list = await api.gitBranches();
    } catch (e) {
      notify.error(errMsg(e));
      return;
    }
    const pos = at ?? { clientX: Math.round(window.innerWidth / 2 - 120), clientY: 60 };
    const local = list.filter((b) => !b.remote);
    const remote = list.filter((b) => b.remote && !local.some((l) => b.name.endsWith('/' + l.name)));
    const items: MenuItem[] = [
      { label: 'Create New Branch…', icon: 'ti-plus', run: () => void this.createBranch() },
      { separator: true },
      ...local.map((b) => ({
        label: b.name + (b.current ? '  (current)' : ''),
        icon: 'ti-git-branch',
        disabled: b.current,
        run: () => void this.#op(`Switching to ${b.name}…`, () => api.gitCheckout(b.name, false)),
      })),
      ...(remote.length ? [{ separator: true } as MenuItem] : []),
      ...remote.map((b) => ({ label: b.name, icon: 'ti-cloud', run: () => void this.#op(`Switching to ${b.name}…`, () => api.gitCheckout(b.name, false)) })),
    ];
    if (!local.length) items.push({ label: `${this.branch ?? 'main'} (no commits yet)`, disabled: true });
    contextMenu.show(pos, items);
  }

  // ── Sync ──────────────────────────────────────────────────────────────────

  async pull() {
    if (!this.#needRepo()) return;
    if (!this.status?.upstream) {
      notify.info(this.status?.remote ? 'This branch isn\'t on the remote yet: push it first.' : 'There\'s no remote yet. Use Publish to GitHub first.');
      return;
    }
    if (await this.#op('Pulling…', () => api.gitPull())) notify.info('Pulled the latest changes.');
  }

  async push(): Promise<void> {
    if (!this.#needRepo()) return;
    if (!this.status?.remote) return this.publish();
    if (await this.#op('Pushing…', () => api.gitPush())) notify.info('Pushed your commits.');
  }

  /** Pull, then push (the status bar's sync button). */
  async sync(): Promise<void> {
    if (!this.#needRepo()) return;
    if (!this.status?.remote) return this.publish();
    if (!this.status.upstream) return this.push();
    const ok = await this.#op('Syncing…', async () => {
      await api.gitPull();
      await api.gitPush();
    });
    if (ok) notify.info('Synced with the remote.');
  }

  async fetch() {
    if (!this.#needRepo()) return;
    await this.#op('Fetching…', () => api.gitFetch());
  }

  // ── Publish to GitHub ─────────────────────────────────────────────────────

  async publish(): Promise<void> {
    if (!this.#needProject()) return;
    if (!this.repo) {
      const r = await choice.choose('Publish to GitHub', 'This project isn\'t a Git repository yet. Create one and commit all the files first?', [
        { id: 'yes', label: 'Create and Commit', primary: true },
        { id: 'cancel', label: 'Cancel' },
      ]);
      if (r !== 'yes') return;
      await this.initRepo();
      if (!this.repo) return;
    }
    if (this.status?.remote) {
      notify.info(`This repository already has a remote (${this.status.remoteUrl ?? this.status.remote}).`);
      return this.push();
    }
    if (!this.status?.oid) {
      const r = await choice.choose('Publish to GitHub', 'There are no commits yet. Commit all the files now?', [
        { id: 'yes', label: 'Commit All', primary: true },
        { id: 'cancel', label: 'Cancel' },
      ]);
      if (r !== 'yes') return;
      if (!(await this.ensureIdentity())) return;
      const msg = this.message.trim() || 'First commit';
      if (!(await this.#op('Committing…', () => api.gitCommit(msg, true)))) return;
      this.message = '';
    }
    const name = (workspace.info?.name ?? 'vi-app').trim().replace(/[^A-Za-z0-9._-]+/g, '-').replace(/^-+/, '') || 'vi-app';

    const gh = await api.gitGhReady().catch(() => false);
    if (gh) {
      const r = await choice.choose('Publish to GitHub', `The GitHub CLI is signed in, so Vi Studio can create the repository "${name}" for you.`, [
        { id: 'private', label: 'Private Repository', primary: true },
        { id: 'public', label: 'Public Repository' },
        { id: 'browser', label: 'Use the Browser Instead' },
        { id: 'cancel', label: 'Cancel' },
      ]);
      if (!r || r === 'cancel') return;
      if (r !== 'browser') {
        let url = '';
        const ok = await this.#op('Publishing…', async () => {
          url = await api.gitGhCreate(name, r === 'private');
        });
        if (ok) notify.info(`Published to GitHub${url ? `: ${url}` : '.'}`, url ? [{ label: 'Open on GitHub', run: () => void openExternal(url) }] : []);
        return;
      }
    }

    const go = await choice.choose(
      'Publish to GitHub',
      `1. Your browser opens GitHub's "New repository" page (sign in or create a free account if asked).\n2. Keep the name "${name}", leave "Add a README" off, and click Create repository.\n3. Copy the repository's HTTPS address and paste it into Vi Studio.`,
      [
        { id: 'go', label: 'Open GitHub', primary: true },
        { id: 'have', label: 'I Already Have a URL' },
        { id: 'cancel', label: 'Cancel' },
      ],
    );
    if (!go || go === 'cancel') return;
    if (go === 'go') await openExternal(`https://github.com/new?name=${encodeURIComponent(name)}`);
    const url = await dialogs.ask({
      title: 'Repository URL',
      message: 'Paste the address of the new GitHub repository.',
      placeholder: `https://github.com/your-name/${name}.git`,
      okLabel: 'Publish',
    });
    if (!url) return;
    const ok = await this.#op('Publishing…', async () => {
      await api.gitAddRemote(url.trim());
      await api.gitPush();
    });
    if (ok) {
      const web = url.trim().replace(/\.git$/, '');
      notify.info('Published to GitHub.', web.startsWith('https://') ? [{ label: 'Open on GitHub', run: () => void openExternal(web) }] : []);
    } else {
      notify.info('If a sign-in window opened, finish signing in, then use Push to try again.');
    }
  }

  // ── Opening changes ───────────────────────────────────────────────────────

  /** Click on a change: a diff tab (or the file itself for conflicts). */
  open(c: GitChange, staged: boolean, pinned = false) {
    if (c.conflict) return editor.openFile(c.path, { pinned: true });
    let left: DiffSide;
    let right: DiffSide;
    if (staged) {
      left = 'HEAD';
      right = 'INDEX';
    } else if (c.x === '?') {
      left = 'EMPTY';
      right = 'FILE';
    } else {
      left = 'INDEX';
      right = c.y === 'D' ? 'EMPTY' : 'FILE';
    }
    editor.openDiff({ path: c.path, leftPath: staged && c.origPath ? c.origPath : c.path, left, right }, { pinned });
  }
}

export const git = new GitStore();
