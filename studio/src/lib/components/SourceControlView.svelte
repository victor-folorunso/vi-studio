<script lang="ts">
  /** Source Control view: set up Git, see changes, stage, commit, branches, sync, publish, recent commits. */
  import { git, letterOf, ago } from '$lib/stores/git.svelte';
  import { workspace } from '$lib/stores/workspace.svelte';
  import { editor } from '$lib/stores/editor.svelte';
  import { terminals } from '$lib/stores/terminal.svelte';
  import { layout } from '$lib/stores/layout.svelte';
  import { contextMenu, type MenuItem } from '$lib/stores/ui.svelte';
  import { commands } from '$lib/commands.svelte';
  import { fileIcon } from '$lib/icons';
  import { isTauri, openExternal, clipboardWrite, type GitChange } from '$lib/tauri';

  let box: HTMLTextAreaElement | undefined = $state();
  let open = $state({ merge: true, staged: true, changes: true, history: true });

  const st = $derived(git.status);
  const staged = $derived(git.staged);
  const unstaged = $derived(git.unstaged);
  const conflicts = $derived(git.conflicts);
  const canCommit = $derived(!git.busy && (staged.length > 0 || unstaged.length > 0));

  $effect(() => {
    if (git.focusTick) box?.focus();
  });

  function commitKey(e: KeyboardEvent) {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      void git.commit();
    }
  }

  const name = (p: string) => p.slice(p.lastIndexOf('/') + 1);
  const dir = (p: string) => (p.includes('/') ? p.slice(0, p.lastIndexOf('/')) : '');

  function rowMenu(e: MouseEvent, c: GitChange, isStaged: boolean) {
    const items: MenuItem[] = [
      { label: 'Open Changes', icon: 'ti-git-compare', run: () => git.open(c, isStaged, true) },
      { label: 'Open File', icon: 'ti-file-text', disabled: c.y === 'D' && !isStaged, run: () => editor.openFile(c.path, { pinned: true }) },
      { separator: true },
      isStaged
        ? { label: 'Unstage Changes', icon: 'ti-minus', run: () => void git.unstage([c]) }
        : { label: 'Stage Changes', icon: 'ti-plus', run: () => void git.stage([c.path]) },
      ...(!isStaged && !c.conflict ? [{ label: 'Discard Changes', icon: 'ti-arrow-back-up', danger: true, run: () => void git.discard([c]) }] : []),
      { separator: true },
      { label: 'Copy Relative Path', icon: 'ti-copy', run: () => clipboardWrite(c.path) },
      { label: 'Reveal in Explorer View', icon: 'ti-files', run: async () => { await workspace.expandTo(c.path); workspace.select(c.path); layout.showView('explorer'); } },
    ];
    contextMenu.show(e, items);
  }

  function moreMenu(e: MouseEvent) {
    const s = git.status;
    contextMenu.show(e, [
      { label: 'Pull', icon: 'ti-arrow-down', disabled: !s?.upstream, run: () => void git.pull() },
      { label: 'Push', icon: 'ti-arrow-up', disabled: !s?.oid, run: () => void git.push() },
      { label: 'Sync (Pull, then Push)', icon: 'ti-arrows-down-up', disabled: !s?.remote, run: () => void git.sync() },
      { label: 'Fetch', icon: 'ti-cloud-download', disabled: !s?.remote, run: () => void git.fetch() },
      { separator: true },
      { label: 'Create Branch…', icon: 'ti-plus', run: () => void git.createBranch() },
      { label: 'Checkout Branch…', icon: 'ti-git-branch', run: () => void git.pickBranch(e) },
      { separator: true },
      { label: 'Stage All Changes', icon: 'ti-plus', disabled: !unstaged.length, run: () => void git.stageAll() },
      { label: 'Unstage All Changes', icon: 'ti-minus', disabled: !staged.length, run: () => void git.unstageAll() },
      { label: 'Discard All Changes…', icon: 'ti-arrow-back-up', danger: true, disabled: !unstaged.length, run: () => void git.discardAll() },
      { separator: true },
      { label: s?.remote ? `Remote: ${s.remoteUrl ?? s.remote}` : 'Publish to GitHub…', icon: 'ti-brand-github', disabled: !!s?.remote, run: () => void git.publish() },
      ...(s?.remoteUrl?.startsWith('https://') ? [{ label: 'Open Remote in Browser', icon: 'ti-external-link', run: () => void openExternal(s.remoteUrl!.replace(/\.git$/, '')) }] : []),
    ]);
  }

  function installMac() {
    terminals.create(undefined, null, 'xcode-select --install', 'Install Git');
    layout.showPanel('terminal');
  }
</script>

{#snippet row(c: GitChange, isStaged: boolean)}
  {@const l = letterOf(c, isStaged)}
  {@const ic = fileIcon(name(c.path))}
  <div
    class="row"
    role="button"
    tabindex="0"
    title="{c.path}{c.origPath ? ` (renamed from ${c.origPath})` : ''} · {l.title}"
    onclick={() => git.open(c, isStaged)}
    ondblclick={() => git.open(c, isStaged, true)}
    onkeydown={(e) => e.key === 'Enter' && git.open(c, isStaged, true)}
    oncontextmenu={(e) => rowMenu(e, c, isStaged)}
  >
    <i class="ti {ic.icon} fi" style="color:{ic.color}"></i>
    <span class="fname" class:gone={l.letter === 'D'}>{name(c.path)}</span>
    <span class="fdir">{c.origPath && isStaged ? `${c.origPath} →` : dir(c.path)}</span>
    <span class="acts">
      {#if !(c.y === 'D' && !isStaged)}<button class="ib" title="Open File" aria-label="Open file" onclick={(e) => { e.stopPropagation(); editor.openFile(c.path, { pinned: true }); }}><i class="ti ti-file-text"></i></button>{/if}
      {#if isStaged}
        <button class="ib" title="Unstage Changes" aria-label="Unstage" onclick={(e) => { e.stopPropagation(); void git.unstage([c]); }}><i class="ti ti-minus"></i></button>
      {:else}
        {#if !c.conflict}<button class="ib danger" title="Discard Changes" aria-label="Discard changes" onclick={(e) => { e.stopPropagation(); void git.discard([c]); }}><i class="ti ti-arrow-back-up"></i></button>{/if}
        <button class="ib" title={c.conflict ? 'Mark as Resolved (Stage)' : 'Stage Changes'} aria-label="Stage" onclick={(e) => { e.stopPropagation(); void git.stage([c.path]); }}><i class="ti ti-plus"></i></button>
      {/if}
    </span>
    <span class="letter" style="color:{l.color}">{l.letter}</span>
  </div>
{/snippet}

<div class="scm">
  {#if !isTauri}
    <div class="empty"><i class="ti ti-git-branch big"></i><p>Source control needs the Vi Studio desktop app.</p></div>
  {:else if !workspace.info}
    <div class="empty">
      <i class="ti ti-git-branch big"></i>
      <h3>No folder open</h3>
      <p>Open a project folder to track its changes with Git.</p>
      <button class="btn primary" onclick={() => commands.run('file.openFolder')}><i class="ti ti-folder-open"></i>Open Folder</button>
    </div>
  {:else if !git.info}
    <div class="empty"><div class="spinner sm"></div><p>Looking for Git…</p></div>
  {:else if !git.info.version}
    <div class="empty">
      <i class="ti ti-git-branch big"></i>
      <h3>Git isn't installed</h3>
      {#if git.info.canDownload}
        <p>Vi Studio uses Git to save versions of your project and publish it to GitHub. It can download the official Git for Windows (about 50 MB) into its own folder. Nothing else on your computer changes.</p>
        <button class="btn primary" disabled={git.downloading} onclick={() => git.downloadGit()}>
          {#if git.downloading}<span class="spinner sm"></span>Downloading Git…{:else}<i class="ti ti-download"></i>Download Git{/if}
        </button>
        <button class="btn" onclick={() => openExternal('https://git-scm.com/downloads/win')}><i class="ti ti-external-link"></i>Install Git Myself</button>
      {:else if git.info.os === 'macos'}
        <p>On a Mac, Git comes with Apple's Command Line Tools. Run <code>xcode-select --install</code> in a terminal, follow the installer, then check again.</p>
        <button class="btn primary" onclick={installMac}><i class="ti ti-terminal-2"></i>Run in Terminal</button>
      {:else}
        <p>Install Git with your package manager (for example <code>sudo apt install git</code> or <code>sudo dnf install git</code>), then check again.</p>
      {/if}
      <button class="btn" disabled={git.downloading} onclick={() => git.recheck()}><i class="ti ti-refresh"></i>Check Again</button>
    </div>
  {:else if !st && git.error}
    <div class="empty">
      <i class="ti ti-alert-triangle big"></i>
      <p>{git.error}</p>
      <button class="btn" onclick={() => git.refresh()}><i class="ti ti-refresh"></i>Try Again</button>
    </div>
  {:else if !st}
    <div class="empty"><div class="spinner sm"></div></div>
  {:else if !st.repo}
    <div class="empty">
      <i class="ti ti-git-branch big"></i>
      {#if st.parentRepo}
        <h3>Inside another repository</h3>
        <p>This folder is part of the Git repository at <code>{st.parentRepo}</code>. Use Git from a terminal there, or give this project its own repository.</p>
      {:else}
        <h3>No repository yet</h3>
        <p>A Git repository keeps every version you commit, so you can go back, and lets you put the project on GitHub.</p>
      {/if}
      <button class="btn primary" disabled={!!git.busy} onclick={() => git.initRepo()}><i class="ti ti-git-branch"></i>Initialize Repository</button>
      {#if !st.parentRepo}
        <button class="btn" disabled={!!git.busy} onclick={() => git.publish()}><i class="ti ti-brand-github"></i>Publish to GitHub</button>
      {/if}
    </div>
  {:else}
    <div class="bar">
      <button class="branch" title="Checkout Branch…" onclick={(e) => git.pickBranch(e)}>
        <i class="ti ti-git-branch"></i><span>{git.branch ?? 'main'}</span>{#if !st.branch}<small>(detached)</small>{/if}
      </button>
      <span class="grow"></span>
      <button class="ib" title="Commit (Ctrl+Enter)" aria-label="Commit" disabled={!canCommit} onclick={() => git.commit()}><i class="ti ti-check"></i></button>
      <button class="ib" title="Refresh" aria-label="Refresh" onclick={() => git.refresh()}><i class="ti ti-refresh"></i></button>
      <button class="ib" title="More Actions…" aria-label="More actions" onclick={moreMenu}><i class="ti ti-dots"></i></button>
    </div>
    {#if git.busy}<div class="busy"><span class="spinner sm"></span>{git.busy}</div>{/if}

    <div class="commit">
      <textarea
        class="field msg"
        bind:this={box}
        bind:value={git.message}
        rows="3"
        spellcheck="true"
        placeholder={`Message (Ctrl+Enter to commit on "${git.branch ?? 'main'}")`}
        onkeydown={commitKey}
      ></textarea>
      <button class="btn primary wide" disabled={!canCommit} onclick={() => git.commit()}>
        <i class="ti ti-check"></i>{staged.length || !unstaged.length ? 'Commit' : 'Commit All'}
      </button>
      {#if !st.remote && st.oid}
        <button class="btn wide" disabled={!!git.busy} onclick={() => git.publish()}><i class="ti ti-brand-github"></i>Publish to GitHub</button>
      {:else if st.remote && st.oid && !st.upstream && st.branch}
        <button class="btn wide" disabled={!!git.busy} onclick={() => git.push()}><i class="ti ti-cloud-upload"></i>Publish Branch</button>
      {:else if st.ahead || st.behind}
        <button class="btn wide" disabled={!!git.busy} onclick={() => git.sync()}>
          <i class="ti ti-arrows-down-up"></i>Sync Changes {#if st.behind}{st.behind}↓{/if} {#if st.ahead}{st.ahead}↑{/if}
        </button>
      {/if}
    </div>

    <div class="lists">
      {#if conflicts.length}
        <div class="sec">
          <button class="shead" onclick={() => (open.merge = !open.merge)}>
            <i class="ti ti-chevron-{open.merge ? 'down' : 'right'}"></i><span>Merge Changes</span><span class="cnt">{conflicts.length}</span>
          </button>
          {#if open.merge}
            <p class="hint">These files changed on both sides. Open each one, keep the right lines (remove the &lt;&lt;&lt;&lt;&lt;&lt;&lt; ======= &gt;&gt;&gt;&gt;&gt;&gt;&gt; markers), save, then stage it with +.</p>
            {#each conflicts as c (c.path)}{@render row(c, false)}{/each}
          {/if}
        </div>
      {/if}
      {#if staged.length}
        <div class="sec">
          <div class="shead-row">
            <button class="shead" onclick={() => (open.staged = !open.staged)}>
              <i class="ti ti-chevron-{open.staged ? 'down' : 'right'}"></i><span>Staged Changes</span>
            </button>
            <span class="sacts"><button class="ib" title="Unstage All Changes" aria-label="Unstage all" onclick={() => git.unstageAll()}><i class="ti ti-minus"></i></button></span>
            <span class="cnt">{staged.length}</span>
          </div>
          {#if open.staged}{#each staged as c ('s:' + c.path)}{@render row(c, true)}{/each}{/if}
        </div>
      {/if}
      <div class="sec">
        <div class="shead-row">
          <button class="shead" onclick={() => (open.changes = !open.changes)}>
            <i class="ti ti-chevron-{open.changes ? 'down' : 'right'}"></i><span>Changes</span>
          </button>
          {#if unstaged.length}
            <span class="sacts">
              <button class="ib danger" title="Discard All Changes" aria-label="Discard all changes" onclick={() => git.discardAll()}><i class="ti ti-arrow-back-up"></i></button>
              <button class="ib" title="Stage All Changes" aria-label="Stage all" onclick={() => git.stageAll()}><i class="ti ti-plus"></i></button>
            </span>
          {/if}
          <span class="cnt">{unstaged.length}</span>
        </div>
        {#if open.changes}
          {#each unstaged as c ('u:' + c.path)}{@render row(c, false)}{/each}
          {#if !unstaged.length && !staged.length && !conflicts.length}
            <p class="hint">No changes since the last commit.</p>
          {/if}
        {/if}
      </div>

      {#if git.log.length}
        <div class="sec">
          <button class="shead" onclick={() => (open.history = !open.history)}>
            <i class="ti ti-chevron-{open.history ? 'down' : 'right'}"></i><span>Recent Commits</span>
          </button>
          {#if open.history}
            {#each git.log as c (c.hash)}
              <div class="commit-row" title="{c.short} · {c.author} · {new Date(c.time * 1000).toLocaleString()}">
                <i class="ti ti-git-commit"></i>
                <span class="subj">{c.subject}</span>
                <span class="meta">{c.author.split(' ')[0]} · {ago(c.time)}</span>
              </div>
            {/each}
          {/if}
        </div>
      {/if}
    </div>
  {/if}
</div>

<style>
  .scm { flex: 1; display: flex; flex-direction: column; min-height: 0; font-size: 12px; }
  .empty code { font-family: var(--mono); font-size: 11px; background: var(--bg-3); padding: 1px 4px; border-radius: 4px; word-break: break-all; }
  .empty .btn { min-width: 190px; justify-content: center; }
  .bar { display: flex; align-items: center; gap: 2px; padding: 6px 8px 2px 10px; }
  .branch { display: inline-flex; align-items: center; gap: 5px; max-width: 70%; border: none; background: none; color: var(--text-2); font-size: 12px; padding: 2px 4px; border-radius: 4px; }
  .branch span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .branch:hover { background: var(--bg-3); color: var(--text); }
  .branch small { color: var(--text-3); }
  .grow { flex: 1; }
  .ib:disabled { opacity: .35; pointer-events: none; }
  .busy { display: flex; align-items: center; gap: 6px; padding: 2px 12px; color: var(--text-3); font-size: 11.5px; }
  .commit { display: flex; flex-direction: column; gap: 6px; padding: 6px 10px 8px; }
  .msg { height: auto; min-height: 54px; max-height: 200px; resize: vertical; padding: 6px 8px; line-height: 1.45; font-family: var(--font); font-size: 12px; }
  .wide { width: 100%; justify-content: center; }
  .lists { flex: 1; overflow: auto; padding-bottom: 10px; }
  .sec { margin-top: 2px; }
  .shead-row { display: flex; align-items: center; padding-right: 8px; }
  .shead-row:hover .sacts { opacity: 1; }
  .shead { flex: 1; min-width: 0; height: 22px; display: flex; align-items: center; gap: 4px; padding-left: 6px; border: none; background: none; color: var(--text-2); font-size: 11px; font-weight: 600; text-transform: uppercase; letter-spacing: .05em; text-align: left; }
  .sec > .shead { width: 100%; }
  .sacts { display: flex; gap: 1px; opacity: 0; transition: opacity .1s; }
  .cnt { margin-left: 4px; font-size: 10px; background: var(--bg-4); border-radius: 8px; padding: 0 6px; color: var(--text-2); }
  .row { height: 22px; display: flex; align-items: center; gap: 6px; padding: 0 8px 0 22px; cursor: pointer; color: var(--text-2); }
  .row:hover, .row:focus-visible { background: rgba(255,255,255,0.04); color: var(--text); outline: none; }
  .row:hover .acts { display: flex; }
  .fi { font-size: 14px; flex-shrink: 0; }
  .fname { white-space: nowrap; color: var(--text); }
  .fname.gone { text-decoration: line-through; color: var(--text-3); }
  .fdir { flex: 1; min-width: 0; color: var(--text-3); font-size: 11px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .acts { display: none; gap: 1px; }
  .letter { width: 12px; text-align: center; font-family: var(--mono); font-size: 11px; font-weight: 700; flex-shrink: 0; }
  .hint { padding: 4px 14px 6px 22px; color: var(--text-3); line-height: 1.5; }
  .commit-row { height: 22px; display: flex; align-items: center; gap: 6px; padding: 0 10px 0 22px; color: var(--text-2); }
  .commit-row i { color: var(--text-3); font-size: 13px; }
  .subj { flex: 1; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .meta { color: var(--text-3); font-size: 11px; white-space: nowrap; }
</style>
