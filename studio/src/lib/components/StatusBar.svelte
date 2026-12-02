<script lang="ts">
  /** Status bar: problems, preview state | Ln/Col, selection, indentation, encoding, EOL, language, notifications. */
  import { editor } from '$lib/stores/editor.svelte';
  import { preview } from '$lib/stores/preview.svelte';
  import { settings } from '$lib/stores/settings.svelte';
  import { layout } from '$lib/stores/layout.svelte';
  import { commands } from '$lib/commands.svelte';
  import { contextMenu, notify, palette } from '$lib/stores/ui.svelte';
  import { MENUS } from '$lib/menus';
  import { git } from '$lib/stores/git.svelte';

  const counts = $derived.by(() => {
    const all = Object.values(editor.diagnostics).flat();
    return { e: all.filter((d) => d.severity === 'error').length, w: all.filter((d) => d.severity === 'warning').length };
  });
  const lang = $derived.by(() => {
    const p = editor.activePath;
    if (!p) return null;
    void editor.diagnostics[p];
    const id = editor.model(p)?.getLanguageId();
    return id === 'vi' ? 'Vi' : id === 'plaintext' ? 'Plain Text' : id ? id[0].toUpperCase() + id.slice(1) : null;
  });

  function runMenu(e: MouseEvent) {
    const run = MENUS.find((m) => m.label === 'Run')!;
    contextMenu.show(e, run.items.filter((i) => i !== '-').map((id) => ({ label: commands.get(id)?.title, keybinding: commands.keybindingOf(id), run: () => commands.run(id) })));
  }
  function bell(e: MouseEvent) {
    const h = notify.history.slice(0, 12);
    contextMenu.show(e, h.length ? h.map((t) => ({ label: t.text.slice(0, 90), icon: t.kind === 'error' ? 'ti-circle-x' : t.kind === 'warning' ? 'ti-alert-triangle' : 'ti-info-circle' })) : [{ label: 'No new notifications', disabled: true }]);
  }
</script>

<footer class="status" role="status">
  {#if git.status?.repo}
    <button class="si" title="Checkout Branch…" onclick={(e) => git.pickBranch(e)}><i class="ti ti-git-branch"></i>{git.branch ?? 'main'}</button>
    <button class="si" title={git.busy ?? (git.status.remote ? (git.status.upstream ? 'Sync Changes (pull, then push)' : 'Publish Branch') : 'Publish to GitHub')} disabled={!!git.busy} onclick={() => git.sync()}>
      <i class="ti {git.busy ? 'ti-loader-2 spin' : git.status.remote ? 'ti-refresh' : 'ti-cloud-upload'}"></i>{#if git.status.behind}{git.status.behind}↓{/if}{#if git.status.ahead} {git.status.ahead}↑{/if}
    </button>
  {/if}
  <button class="si" onclick={() => layout.showPanel('problems')} title="Problems (Ctrl+Shift+M)">
    <i class="ti ti-circle-x"></i>{counts.e}<i class="ti ti-alert-triangle"></i>{counts.w}
  </button>
  <button class="si" onclick={runMenu} title="Run menu">
    <span class="pdot {preview.running ? 'ok' : preview.busy ? 'busy' : preview.status.state === 'error' ? 'bad' : ''}"></span>
    Preview: {preview.status.state}{#if preview.running && preview.status.port} :{preview.status.port}{/if}
  </button>
  {#if commands.chordHint}<span class="si chord">{commands.chordHint}</span>{/if}
  <div class="spacer"></div>
  {#if editor.activePath}
    <button class="si" onclick={() => palette.show(':')} title="Go to Line (Ctrl+G)">Ln {editor.cursor.line}, Col {editor.cursor.col}{#if editor.cursor.selected} ({editor.cursor.selected} selected){/if}{#if editor.cursor.selections > 1} · {editor.cursor.selections} selections{/if}</button>
    <button class="si" title="Indentation" onclick={(e) => contextMenu.show(e, [1, 2, 4, 8].map((n) => ({ label: `Spaces: ${n}`, run: () => settings.set('editor.tabSize', n) })))}>Spaces: {settings.get('editor.tabSize')}</button>
    <span class="si">UTF-8</span>
    <button class="si" title="Select End of Line Sequence" onclick={(e) => contextMenu.show(e, [{ label: 'LF', run: () => editor.setEol('LF') }, { label: 'CRLF', run: () => editor.setEol('CRLF') }])}>{editor.eol}</button>
    <button class="si" title="Select Language Mode" onclick={() => palette.show('', 'language')}>{lang}</button>
  {/if}
  <button class="si" title="Notifications" aria-label="Notifications" onclick={bell}><i class="ti ti-bell"></i></button>
</footer>

<style>
  .status {
    height: 24px; flex-shrink: 0; display: flex; align-items: center; padding: 0 6px; gap: 2px;
    background: linear-gradient(90deg, var(--ai-dark), var(--bg-2) 40%); border-top: 1px solid var(--line-ai); font-size: 11.5px; color: var(--text-2);
  }
  .si { display: flex; align-items: center; gap: 4px; height: 20px; padding: 0 7px; border: none; border-radius: 3px; background: none; color: inherit; font-size: 11.5px; white-space: nowrap; }
  button.si:hover { background: rgba(255,255,255,0.07); color: var(--text); }
  .si i { font-size: 13px; }
  .spacer { flex: 1; }
  .chord { color: var(--yellow); }
  .spin { animation: spin-fast 0.8s linear infinite; }
  .pdot { width: 7px; height: 7px; border-radius: 50%; background: var(--text-3); }
  .pdot.ok { background: var(--green); box-shadow: 0 0 6px var(--green-glow); }
  .pdot.busy { background: var(--yellow); }
  .pdot.bad { background: var(--red); }
</style>
