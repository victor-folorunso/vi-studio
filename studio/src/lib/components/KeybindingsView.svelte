<script lang="ts">
  /** Keyboard Shortcuts editor (Ctrl+K Ctrl+S): list, search, rebind (press keys), reset. */
  import { commands, eventToKey } from '$lib/commands.svelte';

  let q = $state('');
  let recording = $state<string | null>(null);
  let first = $state<string | null>(null);

  const list = $derived(
    commands.all
      .filter((c) => !c.hidden)
      .filter((c) => {
        const ql = q.toLowerCase();
        return !ql || `${c.category}: ${c.title} ${c.id} ${commands.keybindingOf(c.id) ?? ''}`.toLowerCase().includes(ql);
      })
      .sort((a, b) => `${a.category}${a.title}`.localeCompare(`${b.category}${b.title}`)),
  );

  function record(e: KeyboardEvent) {
    if (!recording) return;
    e.preventDefault();
    e.stopPropagation();
    if (e.key === 'Escape') {
      recording = null;
      first = null;
      return;
    }
    if (e.key === 'Enter' && first) {
      commands.setKeybinding(recording, first);
      recording = null;
      first = null;
      return;
    }
    const k = eventToKey(e);
    if (!k) return;
    if (!first) first = k;
    else {
      commands.setKeybinding(recording, `${first} ${k}`);
      recording = null;
      first = null;
    }
  }

  const conflicts = (key: string | undefined) => (key ? commands.all.filter((c) => commands.keybindingOf(c.id) === key).length : 0);
</script>

<svelte:window onkeydowncapture={record} />

<div class="kb">
  <div class="top">
    <div class="search"><i class="ti ti-search"></i><input placeholder="Type to search in keybindings" bind:value={q} spellcheck="false" aria-label="Search keybindings" /></div>
  </div>
  {#if recording}
    <div class="rec">Press the desired key combination, then Enter (or a second key for a chord). Esc cancels. {#if first}<kbd>{first}</kbd>{/if}</div>
  {/if}
  <div class="table" role="table">
    <div class="row head" role="row"><span>Command</span><span>Keybinding</span><span>Source</span><span></span></div>
    {#each list as c (c.id)}
      {@const key = commands.keybindingOf(c.id)}
      <div class="row" role="row">
        <span class="cmd"><small>{c.category}:</small> {c.title}<em>{c.id}</em></span>
        <span>{#if key}{#each key.split(' ') as part, i (i)}<kbd>{part}</kbd>{' '}{/each}{#if conflicts(key) > 1}<i class="ti ti-alert-triangle warn" title="Used by {conflicts(key)} commands"></i>{/if}{:else}<span class="dim">—</span>{/if}</span>
        <span class="dim">{c.id in commands.overrides ? 'User' : 'Default'}</span>
        <span class="acts">
          <button class="ib" title="Change Keybinding" aria-label="Change keybinding" onclick={() => { recording = c.id; first = null; }}><i class="ti ti-pencil"></i></button>
          {#if c.id in commands.overrides}<button class="ib" title="Reset Keybinding" aria-label="Reset keybinding" onclick={() => commands.setKeybinding(c.id, null)}><i class="ti ti-arrow-back-up"></i></button>{/if}
          {#if key}<button class="ib danger" title="Remove Keybinding" aria-label="Remove keybinding" onclick={() => commands.setKeybinding(c.id, '')}><i class="ti ti-x"></i></button>{/if}
        </span>
      </div>
    {/each}
  </div>
</div>

<style>
  .kb { position: absolute; inset: 0; display: flex; flex-direction: column; background: var(--code-bg); }
  .top { padding: 14px 24px; border-bottom: 1px solid var(--line); }
  .search { max-width: 640px; display: flex; align-items: center; gap: 8px; height: 30px; padding: 0 10px; border-radius: var(--r-md); background: var(--bg-0); border: 1px solid var(--line-2); }
  .search input { flex: 1; background: none; border: none; outline: none; color: var(--text); font-size: 13px; }
  .rec { margin: 8px 24px 0; padding: 8px 12px; border-radius: var(--r-md); background: var(--ai-glow-sm); border: 1px solid var(--ai-edge); font-size: 12.5px; }
  .table { flex: 1; overflow: auto; padding: 8px 24px 30px; font-size: 12.5px; }
  .row { display: grid; grid-template-columns: minmax(260px, 2fr) minmax(160px, 1fr) 80px 90px; align-items: center; min-height: 28px; border-bottom: 1px solid var(--line); gap: 8px; }
  .row:hover { background: rgba(255,255,255,0.02); }
  .head { color: var(--text-3); font-size: 11px; text-transform: uppercase; letter-spacing: .06em; position: sticky; top: 0; background: var(--code-bg); }
  .cmd small { color: var(--text-3); }
  .cmd em { margin-left: 8px; font-style: normal; color: var(--text-4); font-size: 10.5px; font-family: var(--mono); }
  .dim { color: var(--text-3); }
  .warn { color: var(--yellow); margin-left: 4px; }
  .acts { display: flex; gap: 2px; justify-content: flex-end; opacity: 0; }
  .row:hover .acts { opacity: 1; }
</style>
