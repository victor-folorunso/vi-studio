<script lang="ts">
  /** Diagnostics across open files, grouped by file, filterable by severity and text. Click → jump. */
  import { editor } from '$lib/stores/editor.svelte';
  import { fileIcon } from '$lib/icons';

  let { compact = false }: { compact?: boolean } = $props();

  let text = $state('');
  let show = $state({ error: true, warning: true, info: true });
  let collapsed = $state<Record<string, boolean>>({});

  const groups = $derived(
    Object.entries(editor.diagnostics)
      .map(([path, ds]) => [path, ds.filter((d) => show[d.severity] && (!text || d.message.toLowerCase().includes(text.toLowerCase()) || path.toLowerCase().includes(text.toLowerCase())))] as const)
      .filter(([, ds]) => ds.length)
      .sort(([a], [b]) => a.localeCompare(b)),
  );
  const total = $derived(groups.reduce((n, [, ds]) => n + ds.length, 0));
  /** Problems the editor can fix in one click (see compiler/src/service/codeActions.ts). */
  const FIXABLE = new Set(['codegen/unknown-container', 'codegen/unknown-function', 'codegen/unknown-attribute', 'codegen/missing-main', 'link/local-import', 'codegen/duplicate-attribute', 'parse/expected-colon']);
  async function fix(path: string, d: { line: number; col: number; endLine: number; endCol: number }) {
    await editor.reveal(path, d.line, d.col, d.endLine === d.line ? d.endCol : undefined);
    // reveal moves the cursor a moment later; then open the fix menu there
    setTimeout(() => editor.action('editor.action.quickFix'), 90);
  }
</script>

<div class="problems" class:compact>
  <div class="filters">
    <input class="field" placeholder="Filter (e.g. text, main.vi)" bind:value={text} spellcheck="false" aria-label="Filter problems" />
    <button class="sev" class:on={show.error} title="Errors" aria-label="Show errors" onclick={() => (show.error = !show.error)}><i class="ti ti-circle-x err"></i></button>
    <button class="sev" class:on={show.warning} title="Warnings" aria-label="Show warnings" onclick={() => (show.warning = !show.warning)}><i class="ti ti-alert-triangle warn"></i></button>
    <button class="sev" class:on={show.info} title="Infos" aria-label="Show infos" onclick={() => (show.info = !show.info)}><i class="ti ti-info-circle info"></i></button>
  </div>
  <div class="list" role="tree">
    {#each groups as [path, ds] (path)}
      {@const ic = fileIcon(path)}
      <button class="fhead" role="treeitem" aria-selected="false" aria-expanded={!collapsed[path]} onclick={() => (collapsed[path] = !collapsed[path])}>
        <i class="ti {collapsed[path] ? 'ti-chevron-right' : 'ti-chevron-down'}"></i>
        <i class="ti {ic.icon}" style="color:{ic.color}"></i>
        <span>{path.slice(path.lastIndexOf('/') + 1)}</span><small>{path}</small><span class="cnt">{ds.length}</span>
      </button>
      {#if !collapsed[path]}
        {#each ds as d, i (i)}
          <div class="row">
            <button class="item" onclick={() => editor.reveal(path, d.line, d.col, d.endLine === d.line ? d.endCol : undefined)}>
              <i class="ti {d.severity === 'error' ? 'ti-circle-x err' : d.severity === 'warning' ? 'ti-alert-triangle warn' : 'ti-info-circle info'}"></i>
              <span class="msg">{d.message}</span>
              {#if d.code}<span class="code">{d.code}</span>{/if}
              <span class="loc">[Ln {d.line}, Col {d.col}]</span>
            </button>
            {#if d.code && FIXABLE.has(d.code)}
              <button class="fix" title="Show the ways to fix this" onclick={() => fix(path, d)}><i class="ti ti-bulb"></i>Fix</button>
            {/if}
          </div>
        {/each}
      {/if}
    {:else}
      <div class="empty-msg">{total === 0 && !text ? 'No problems have been detected in the open files.' : 'No problems match the filter.'}</div>
    {/each}
  </div>
</div>

<style>
  .problems { flex: 1; display: flex; flex-direction: column; min-height: 0; font-size: 12px; }
  .filters { display: flex; gap: 4px; padding: 6px 10px; align-items: center; }
  .filters .field { height: 24px; font-size: 11.5px; max-width: 320px; }
  .compact .filters .field { max-width: none; }
  .sev { width: 24px; height: 22px; border-radius: 4px; border: 1px solid transparent; background: none; opacity: .4; }
  .sev.on { opacity: 1; border-color: var(--line-2); background: var(--bg-3); }
  .list { flex: 1; overflow: auto; padding-bottom: 10px; }
  .fhead { width: 100%; height: 22px; display: flex; align-items: center; gap: 6px; padding-left: 8px; background: none; border: none; color: var(--text); text-align: left; font-size: 12px; }
  .fhead small { color: var(--text-3); font-size: 11px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .cnt { margin-left: auto; margin-right: 10px; font-size: 10px; background: var(--bg-4); border-radius: 8px; padding: 0 6px; }
  .item { width: 100%; min-height: 22px; display: flex; align-items: center; gap: 6px; padding: 2px 10px 2px 34px; background: none; border: none; color: var(--text-2); text-align: left; font-size: 12px; }
  .row { display: flex; align-items: center; }
  .row:hover { background: rgba(255,255,255,0.03); }
  .row .item { flex: 1; min-width: 0; }
  .item:hover { color: var(--text); }
  .fix { flex: none; display: inline-flex; align-items: center; gap: 3px; height: 18px; margin-right: 8px; padding: 0 6px; border: 1px solid var(--line-2); border-radius: 4px; background: var(--bg-3); color: var(--text-2); font-size: 11px; cursor: pointer; }
  .fix:hover { color: var(--text); }
  .msg { flex: 1; min-width: 0; }
  .compact .msg { white-space: normal; }
  .code, .loc { color: var(--text-3); font-size: 11px; font-family: var(--mono); white-space: nowrap; }
  .err { color: var(--red); }
  .warn { color: var(--yellow); }
  .info { color: var(--blue-bright); }
  .empty-msg { padding: 10px 14px; color: var(--text-3); }
</style>
