<script lang="ts">
  /** Welcome page (no folder open): New Project, Open Folder, Open File, Start learning, Recent. */
  import { workspace } from '$lib/stores/workspace.svelte';
  import { commands } from '$lib/commands.svelte';
  import { learn } from '$lib/stores/learn.svelte';
  import { LESSONS } from '$lib/learn/lessons';
  import { preview } from '$lib/stores/preview.svelte';
  import { api, isWeb } from '$lib/tauri';
  import { flags } from '$lib/stores/ui.svelte';
  import { TEMPLATES } from '$lib/templates';
  import { base } from '$app/paths';

  const EXAMPLES = TEMPLATES.filter((t) => t.id !== 'blank');
  function openExample(id: string) {
    flags.newProjectTemplate = id;
    flags.newProject = true;
  }
</script>

<div class="welcome">
  <div class="hero">
    <div class="logo">vi<span>studio</span></div>
    <p class="tag">Build real apps: write Vi, watch them run. On your computer, in the browser, even on your phone.</p>
  </div>
  <div class="cols">
    <div class="col">
      <h3>Start</h3>
      <button class="item" onclick={() => commands.run('file.newProject')}><i class="ti ti-sparkles"></i><span>New Project…</span><kbd>Ctrl+Alt+N</kbd></button>
      {#if isWeb}
        <button class="item" onclick={() => commands.run('file.openFolder')}><i class="ti ti-file-zip"></i><span>Open Project File…</span><small>.zip or .vi</small></button>
      {:else}
        <button class="item" onclick={() => commands.run('file.openFolder')}><i class="ti ti-folder-open"></i><span>Open Folder…</span><kbd>Ctrl+K Ctrl+O</kbd></button>
        <button class="item" onclick={() => commands.run('file.openFile')}><i class="ti ti-file"></i><span>Open File…</span><kbd>Ctrl+O</kbd></button>
      {/if}
      <button class="item learnbtn" onclick={() => commands.run(learn.readCount ? 'help.learn' : 'help.startLearning')}>
        <i class="ti ti-book"></i><span>{learn.readCount ? 'Continue learning' : 'Start learning'}</span><small>{learn.readCount} / {LESSONS.length} lessons</small>
      </button>
      {#if isWeb}
        <p class="note"><i class="ti ti-world"></i> <span>Vi Studio on the web. Your projects are saved in this browser only: download a project to keep a copy or to open it on another device. The terminal, Git, store builds and the AI assistant are in the <a href="https://github.com/victor-folorunso/vi-studio/releases/latest" target="_blank" rel="noopener">desktop app</a>. Vi is open source: <a href="https://github.com/victor-folorunso/vi-studio" target="_blank" rel="noopener">help build it on GitHub</a> or <a href="{base}/about/" target="_blank" rel="noopener">read about Vi</a>.</span></p>
      {/if}
      {#if preview.node && !preview.node.node}
        <p class="warn"><i class="ti ti-alert-triangle"></i> Node.js was not found. The live preview needs Node.js LTS from nodejs.org.</p>
      {/if}
    </div>
    <div class="col">
      <h3>{isWeb ? 'Your projects' : 'Recent'}</h3>
      {#each workspace.recent as r (r.path)}
        <div class="recent">
          {#if isWeb}
            <button class="item" onclick={() => workspace.open(r.path)} title="Open {r.name}"><i class="ti ti-folder"></i><span>{r.name}</span></button>
            <button class="ib" aria-label="Download {r.name}" title="Download (.zip)" onclick={() => workspace.downloadProject(r.name)}><i class="ti ti-download"></i></button>
            <button class="ib" aria-label="Delete {r.name}" title="Delete from this browser" onclick={() => workspace.deleteSaved(r.name)}><i class="ti ti-trash"></i></button>
          {:else}
            <button class="item" onclick={() => workspace.open(r.path)} title={r.path}><i class="ti ti-folder"></i><span>{r.name}</span><small>{r.path}</small></button>
            <button class="ib" aria-label="Remove from recent" title="Remove from list" onclick={async () => { await api.recentRemove(r.path).catch(() => {}); workspace.loadRecent(); }}><i class="ti ti-x"></i></button>
          {/if}
        </div>
      {:else}
        <p class="none">{isWeb ? 'No projects yet: start a new one.' : 'No recent folders yet.'}</p>
      {/each}
    </div>
  </div>
  <section class="examples">
    <h3>Examples <small>tap one to make it yours</small></h3>
    <div class="cards">
      {#each EXAMPLES as t (t.id)}
        <button class="card" onclick={() => openExample(t.id)} title="New project from {t.label}">
          <img src="{base}/examples/{t.id}.webp" alt="{t.label} running" loading="lazy" />
          <b><i class="ti {t.icon}"></i>{t.label}</b>
          <small>{t.desc}</small>
        </button>
      {/each}
    </div>
  </section>
</div>

<style>
  .welcome {
    position: absolute; inset: 0; overflow: auto; padding: 8vh 6vw 40px; display: flex; flex-direction: column; gap: 40px;
    background: radial-gradient(ellipse 70% 55% at 50% 30%, var(--ai-glow-sm) 0%, transparent 70%), var(--code-bg);
  }
  .logo { font-family: var(--mono); font-size: 44px; font-weight: 700; letter-spacing: .12em; animation: reveal-blur .8s var(--ease-out-expo) both; }
  .logo span { font-size: 18px; letter-spacing: .3em; color: var(--text-2); margin-left: 14px; font-weight: 400; }
  .tag { color: var(--text-2); font-size: 14px; margin-top: 4px; animation: reveal-up .7s .1s var(--ease-out-expo) both; }
  .cols { display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 36px; max-width: 980px; animation: reveal-up .7s .2s var(--ease-out-expo) both; }
  .col { display: flex; flex-direction: column; gap: 4px; }
  h3 { font-family: var(--font); font-size: 15px; font-weight: 500; color: var(--text); margin-bottom: 8px; }
  .item { display: flex; align-items: center; gap: 10px; min-height: 30px; padding: 4px 8px; border-radius: var(--r-md); border: none; background: none; color: var(--blue-bright); font-size: 13px; text-align: left; flex: 1; min-width: 0; }
  .item:hover { background: rgba(255,255,255,0.03); }
  .item i { font-size: 17px; }
  .item span { white-space: nowrap; }
  .item small { color: var(--text-3); font-size: 11.5px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .item kbd { margin-left: auto; }
  @media (hover: none) { .item kbd { display: none; } }
  .examples { max-width: 980px; animation: reveal-up .7s .3s var(--ease-out-expo) both; }
  .examples h3 small { color: var(--text-3); font-size: 12px; font-weight: 400; margin-left: 8px; }
  .cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 14px; }
  .card { display: flex; flex-direction: column; gap: 6px; padding: 8px 8px 12px; border-radius: 14px; border: 1px solid var(--line-2); background: var(--bg-1); color: var(--text); text-align: left; transition: transform .2s var(--ease-out-expo), border-color .2s; }
  .card:hover { transform: translateY(-3px); border-color: var(--ai-edge); }
  .card img { width: 100%; aspect-ratio: 9 / 15; object-fit: cover; object-position: top; border-radius: 9px; background: #fff; }
  .card b { font-size: 13px; font-weight: 600; display: flex; gap: 6px; align-items: center; }
  .card b i { color: var(--ai-bright); }
  .card small { font-size: 11.5px; color: var(--text-3); line-height: 1.45; }
  .learnbtn { margin-top: 10px; color: var(--ai-bright); border: 1px solid var(--ai-edge); background: var(--ai-glow-sm); }
  .recent { display: flex; align-items: center; }
  .recent .ib { opacity: 0; }
  .recent:hover .ib { opacity: 1; }
  .none { color: var(--text-3); font-size: 12.5px; padding: 4px 8px; }
  .note { margin-top: 14px; font-size: 12.5px; color: var(--text-2); display: flex; gap: 8px; align-items: flex-start; line-height: 1.55; max-width: 420px; }
  .note i { margin-top: 2px; color: var(--blue-bright); }
  .note a { color: var(--blue-bright); }
  @media (hover: none) { .recent .ib { opacity: 1; } }
  .warn { margin-top: 12px; font-size: 12px; color: #ffe9a3; display: flex; gap: 6px; align-items: flex-start; line-height: 1.5; }
  @keyframes reveal-blur { from { opacity: 0; filter: blur(8px); } to { opacity: 1; filter: none; } }
</style>
