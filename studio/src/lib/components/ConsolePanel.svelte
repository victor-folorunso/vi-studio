<script lang="ts">
  /** Bottom panel: Problems, Output (channels) and Terminal (multiple shells). */
  import ProblemsList from './ProblemsList.svelte';
  import TerminalView from './TerminalView.svelte';
  import { layout, type PanelTab } from '$lib/stores/layout.svelte';
  import { output, CHANNELS } from '$lib/stores/console.svelte';
  import { editor } from '$lib/stores/editor.svelte';
  import { terminals } from '$lib/stores/terminal.svelte';
  import { commands } from '$lib/commands.svelte';
  import { contextMenu } from '$lib/stores/ui.svelte';
  import { tick } from 'svelte';

  let logEl: HTMLDivElement | undefined = $state();
  let stick = true;

  const counts = $derived.by(() => {
    const all = Object.values(editor.diagnostics).flat();
    return { e: all.filter((d) => d.severity === 'error').length, w: all.filter((d) => d.severity === 'warning').length };
  });
  const lines = $derived(output.lines[output.channel]);

  $effect(() => {
    void lines.length;
    if (stick && logEl) tick().then(() => logEl && (logEl.scrollTop = logEl.scrollHeight));
  });

  const TABS: Array<{ id: PanelTab; label: string }> = [
    { id: 'problems', label: 'Problems' },
    { id: 'output', label: 'Output' },
    { id: 'terminal', label: 'Terminal' },
  ];

  function selectTab(id: PanelTab) {
    layout.showPanel(id);
    if (id === 'terminal' && !terminals.tabs.length) terminals.create();
  }
</script>

<section class="console panel" aria-label="Panel">
  <div class="phead" role="tablist">
    {#each TABS as t (t.id)}
      <button class="ptab" class:active={layout.s.panelTab === t.id} role="tab" aria-selected={layout.s.panelTab === t.id} onclick={() => selectTab(t.id)}>
        {t.label}
        {#if t.id === 'problems' && counts.e + counts.w}<span class="badge" class:red={counts.e}>{counts.e + counts.w}</span>{/if}
      </button>
    {/each}
    <div class="spacer"></div>
    {#if layout.s.panelTab === 'output'}
      <select class="chan" bind:value={output.channel} aria-label="Output channel">
        {#each CHANNELS as c (c.id)}<option value={c.id}>{c.label}</option>{/each}
      </select>
      <button class="ib" title="Clear Output" aria-label="Clear output" onclick={() => output.clear()}><i class="ti ti-clear-all"></i></button>
    {:else if layout.s.panelTab === 'terminal'}
      <button class="ib" title="New Terminal (Ctrl+Shift+`)" aria-label="New terminal" onclick={() => commands.run('terminal.new')}><i class="ti ti-plus"></i></button>
      <button
        class="ib"
        title="Choose shell"
        aria-label="Choose shell"
        onclick={(e) => contextMenu.show(e, terminals.shells.map((s) => ({ label: `New ${s.label}`, icon: 'ti-terminal-2', run: () => { terminals.create(s.id); layout.showPanel('terminal'); } })))}
      ><i class="ti ti-chevron-down"></i></button>
      <button class="ib" title="Clear Terminal" aria-label="Clear terminal" onclick={() => terminals.clear()}><i class="ti ti-clear-all"></i></button>
      <button class="ib danger" title="Kill Terminal" aria-label="Kill terminal" onclick={() => terminals.kill()}><i class="ti ti-trash"></i></button>
    {/if}
    <button class="ib" title={layout.s.panelMaximized ? 'Restore Panel Size' : 'Maximize Panel Size'} aria-label="Maximize panel" onclick={() => layout.toggle('panelMaximized')}><i class="ti {layout.s.panelMaximized ? 'ti-chevron-down' : 'ti-chevron-up'}"></i></button>
    <button class="ib" title="Hide Panel (Ctrl+J)" aria-label="Hide panel" onclick={() => layout.toggle('consoleCollapsed')}><i class="ti ti-x"></i></button>
  </div>

  <div class="pbody">
    {#if layout.s.panelTab === 'problems'}
      <ProblemsList />
    {:else if layout.s.panelTab === 'output'}
      <div class="log" bind:this={logEl} onscroll={() => logEl && (stick = logEl.scrollHeight - logEl.scrollTop - logEl.clientHeight < 30)} role="log">
        {#each lines as l (l.id)}
          <div class="ln {l.stream}"><span class="t">{l.time}</span><span class="x">{l.line}</span></div>
        {:else}
          <div class="ln system"><span class="x">No output yet.</span></div>
        {/each}
      </div>
    {/if}
    <!-- Terminals stay mounted (hidden) so shells keep running while other tabs are shown. -->
    <div class="terms" class:hidden={layout.s.panelTab !== 'terminal'}>
      <div class="term-area">
        {#each terminals.tabs as t (t.key)}
          <TerminalView key={t.key} visible={layout.s.panelTab === 'terminal' && terminals.active === t.key} />
        {/each}
        {#if !terminals.tabs.length}
          <div class="empty"><button class="btn" onclick={() => commands.run('terminal.new')}><i class="ti ti-terminal-2"></i>New Terminal</button></div>
        {/if}
      </div>
      {#if terminals.tabs.length > 1}
        <div class="term-list" role="tablist" aria-label="Terminals">
          {#each terminals.tabs as t (t.key)}
            <div class="titem" class:active={terminals.active === t.key}>
              <button class="tmain" role="tab" aria-selected={terminals.active === t.key} onclick={() => (terminals.active = t.key)} ondblclick={() => commands.run('terminal.rename')}>
                <i class="ti ti-terminal-2"></i><span>{t.title}</span>{#if t.exited}<small>exited</small>{/if}
              </button>
              <button class="ib danger" aria-label="Kill {t.title}" onclick={() => terminals.kill(t.key)}><i class="ti ti-trash"></i></button>
            </div>
          {/each}
        </div>
      {/if}
    </div>
  </div>
</section>

<style>
  .console { height: 100%; border-top: 1px solid var(--line); }
  .phead { height: 32px; flex-shrink: 0; display: flex; align-items: center; gap: 2px; padding: 0 8px; }
  .ptab { height: 26px; padding: 0 10px; border: none; background: none; color: var(--text-3); font-size: 11px; letter-spacing: .06em; text-transform: uppercase; border-bottom: 1px solid transparent; display: flex; align-items: center; gap: 6px; }
  .ptab:hover { color: var(--text-2); }
  .ptab.active { color: var(--text); border-bottom-color: var(--ai-bright); }
  .badge { font-size: 9.5px; min-width: 16px; padding: 0 4px; border-radius: 8px; background: var(--bg-5); color: var(--text); font-family: var(--mono); letter-spacing: 0; }
  .badge.red { background: var(--red); }
  .spacer { flex: 1; }
  .chan { height: 22px; font-size: 11px; background: var(--bg-2); border: 1px solid var(--line-2); border-radius: 4px; color: var(--text-2); outline: none; }
  .pbody { flex: 1; min-height: 0; display: flex; position: relative; }
  .log { flex: 1; overflow: auto; padding: 4px 12px 10px; font-family: var(--mono); font-size: 11.5px; line-height: 1.55; user-select: text; }
  .ln { display: flex; gap: 10px; white-space: pre-wrap; word-break: break-word; }
  .ln .t { color: var(--text-4); flex-shrink: 0; }
  .ln.stdout .x { color: var(--text-2); }
  .ln.stderr .x { color: #ff9bb0; }
  .ln.system .x { color: var(--blue-flash); }
  .terms { position: absolute; inset: 0; display: flex; }
  .terms.hidden { visibility: hidden; pointer-events: none; }
  .term-area { flex: 1; position: relative; min-width: 0; }
  .term-list { width: 170px; border-left: 1px solid var(--line); overflow: auto; padding: 4px; flex-shrink: 0; }
  .titem { display: flex; align-items: center; border-radius: 4px; }
  .titem.active { background: rgba(124,58,237,0.16); }
  .tmain { flex: 1; min-width: 0; display: flex; align-items: center; gap: 6px; height: 24px; background: none; border: none; color: var(--text-2); font-size: 12px; text-align: left; }
  .tmain span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .tmain small { color: var(--text-3); font-size: 10px; }
  .titem .ib { opacity: 0; }
  .titem:hover .ib { opacity: 1; }
  .empty { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; }
</style>
