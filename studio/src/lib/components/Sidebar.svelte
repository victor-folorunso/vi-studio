<script lang="ts">
  /** Activity bar (icon rail, always visible) + the side bar view (Explorer, Search, Learn, Problems, Assistant). */
  import Explorer from './Explorer.svelte';
  import SearchPanel from './SearchPanel.svelte';
  import LearnPanel from './LearnPanel.svelte';
  import ProblemsList from './ProblemsList.svelte';
  import AssistantView from './AssistantView.svelte';
  import SourceControlView from './SourceControlView.svelte';
  import { git } from '$lib/stores/git.svelte';
  import { layout } from '$lib/stores/layout.svelte';
  import { editor } from '$lib/stores/editor.svelte';
  import { commands } from '$lib/commands.svelte';
  import type { SidebarView } from '$lib/stores/ui.svelte';

  const VIEWS: Array<{ id: SidebarView; icon: string; label: string; key?: string }> = [
    { id: 'explorer', icon: 'ti-files', label: 'Explorer', key: 'Ctrl+Shift+E' },
    { id: 'search', icon: 'ti-search', label: 'Search', key: 'Ctrl+Shift+F' },
    { id: 'learn', icon: 'ti-book', label: 'Learn Vi' },
    { id: 'problems', icon: 'ti-alert-triangle', label: 'Problems', key: 'Ctrl+Shift+M' },
    { id: 'scm', icon: 'ti-git-branch', label: 'Source Control', key: 'Ctrl+Shift+G' },
    { id: 'assistant', icon: 'ti-sparkles', label: 'Assistant', key: 'Ctrl+I' },
  ];
  const errorCount = $derived(Object.values(editor.diagnostics).flat().filter((d) => d.severity === 'error').length);
  git.init(); // Source Control: watches the open project (badge + status bar branch)
  const title = $derived(VIEWS.find((v) => v.id === layout.s.sidebarView)?.label ?? '');
</script>

<div class="activity" aria-label="Activity bar" role="tablist" aria-orientation="vertical">
  {#each VIEWS as v (v.id)}
    <button
      class="act"
      class:on={layout.s.sidebarView === v.id && !layout.s.leftCollapsed}
      role="tab"
      aria-selected={layout.s.sidebarView === v.id && !layout.s.leftCollapsed}
      aria-label={v.label}
      title="{v.label}{v.key ? ` (${v.key})` : ''}"
      onclick={() => layout.activity(v.id)}
    >
      <i class="ti {v.icon}"></i>
      {#if v.id === 'problems' && errorCount}<span class="badge">{errorCount}</span>{/if}
      {#if v.id === 'scm' && git.count}<span class="badge scm">{git.count > 999 ? '999+' : git.count}</span>{/if}
    </button>
  {/each}
  <div class="spacer"></div>
  <button class="act" aria-label="Settings" title="Settings (Ctrl+,)" onclick={() => commands.run('view.settings')}><i class="ti ti-settings"></i></button>
</div>

{#if !layout.s.leftCollapsed || layout.mobile}
  <aside class="sidebar panel" style={layout.mobile ? 'flex:1' : `width:${layout.s.leftWidth}px`} aria-label={title}>
    <div class="panel-head">
      <span class="panel-label">{title}</span>
      <button class="ib" title="Collapse side bar (Ctrl+B)" aria-label="Collapse side bar" onclick={() => layout.toggle('leftCollapsed')}><i class="ti ti-layout-sidebar-left-collapse"></i></button>
    </div>
    {#if layout.s.sidebarView === 'explorer'}<Explorer />
    {:else if layout.s.sidebarView === 'search'}<SearchPanel />
    {:else if layout.s.sidebarView === 'learn'}<LearnPanel />
    {:else if layout.s.sidebarView === 'assistant'}<AssistantView />
    {:else if layout.s.sidebarView === 'scm'}<SourceControlView />
    {:else}<ProblemsList compact />{/if}
  </aside>
{/if}

<style>
  .activity {
    width: var(--rail-w); flex-shrink: 0; display: flex; flex-direction: column; align-items: center; gap: 4px; padding: 8px 0;
    background: var(--bg-0); border-right: 1px solid var(--line);
  }
  .act {
    width: 34px; height: 34px; border-radius: 8px; border: none; background: none; color: var(--text-3); font-size: 19px;
    display: flex; align-items: center; justify-content: center; position: relative; transition: color .12s, background .12s;
  }
  .act:hover { color: var(--text); background: rgba(255,255,255,0.03); }
  .act.on { color: var(--ai-bright); background: linear-gradient(180deg, var(--ai-glow-sm) 0%, rgba(168,85,247,0.03) 100%); box-shadow: var(--raise); }
  .act.on::before { content: ''; position: absolute; left: -5px; top: 8px; bottom: 8px; width: 2px; border-radius: 2px; background: var(--ai-bright); box-shadow: 0 0 8px var(--ai-glow); }
  .badge { position: absolute; right: 1px; bottom: 2px; min-width: 15px; height: 15px; border-radius: 8px; background: var(--red); color: #fff; font-size: 9px; font-family: var(--mono); display: flex; align-items: center; justify-content: center; padding: 0 3px; }
  .badge.scm { background: var(--blue-bright); color: #001018; }
  .spacer { flex: 1; }
  .sidebar { flex-shrink: 0; border-right: 1px solid var(--line); }
</style>
