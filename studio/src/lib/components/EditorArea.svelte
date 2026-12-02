<script lang="ts">
  /** Editor groups side by side (split editor, up to 3), or the Welcome page. */
  import EditorGroup from './EditorGroup.svelte';
  import Welcome from './Welcome.svelte';
  import { editor } from '$lib/stores/editor.svelte';
  import { workspace } from '$lib/stores/workspace.svelte';

  const showWelcome = $derived(!workspace.info && !editor.allTabs().length);
</script>

<div class="area">
  {#if showWelcome}
    <Welcome />
  {:else}
    {#each editor.groups as g, i (g.id)}
      {#if i > 0}<div class="gsep"></div>{/if}
      <EditorGroup group={g} />
    {/each}
  {/if}
</div>

<style>
  .area { flex: 1; display: flex; min-width: 0; min-height: 0; position: relative; background: var(--code-bg); }
  .gsep { width: 1px; background: var(--line-2); flex-shrink: 0; }
</style>
