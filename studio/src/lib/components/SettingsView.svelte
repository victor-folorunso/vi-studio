<script lang="ts">
  /** Settings UI (Ctrl+,): searchable, grouped, with "Edit as JSON". */
  import { settings, SCHEMA, type SettingDef } from '$lib/stores/settings.svelte';
  import { errMsg } from '$lib/stores/dialogs.svelte';

  let q = $state('');
  let asJson = $state(false);
  let json = $state('');
  let jsonError = $state<string | null>(null);

  const groups = $derived.by(() => {
    const ql = q.toLowerCase();
    const list = SCHEMA.filter((d) => !ql || `${d.key} ${d.title} ${d.description}`.toLowerCase().includes(ql));
    const out: Record<string, SettingDef[]> = {};
    for (const d of list) (out[d.group] ??= []).push(d);
    return Object.entries(out);
  });

  function openJson() {
    json = settings.toJson();
    jsonError = null;
    asJson = true;
  }
  function saveJson() {
    try {
      settings.replaceJson(json);
      jsonError = null;
      asJson = false;
    } catch (e) {
      jsonError = errMsg(e);
    }
  }
  const isDefault = (d: SettingDef) => JSON.stringify(settings.values[d.key]) === JSON.stringify(d.default);
</script>

<div class="settings">
  <div class="top">
    <div class="search"><i class="ti ti-search"></i><input placeholder="Search settings" bind:value={q} spellcheck="false" aria-label="Search settings" /></div>
    {#if asJson}
      <button class="btn" onclick={() => (asJson = false)}><i class="ti ti-forms"></i>Back to UI</button>
      <button class="btn primary" onclick={saveJson}><i class="ti ti-device-floppy"></i>Save JSON</button>
    {:else}
      <button class="btn" onclick={openJson}><i class="ti ti-braces"></i>Edit as JSON</button>
    {/if}
  </div>
  {#if asJson}
    <div class="json">
      {#if jsonError}<div class="jerr">{jsonError}</div>{/if}
      <textarea bind:value={json} spellcheck="false" aria-label="Settings JSON"></textarea>
    </div>
  {:else}
    <div class="body">
      {#each groups as [g, defs] (g)}
        <h2>{g}</h2>
        {#each defs as d (d.key)}
          <div class="item" class:modified={!isDefault(d)}>
            <div class="label">
              <span class="title">{d.group}: <b>{d.title}</b></span>
              {#if !isDefault(d)}<button class="reset" title="Reset to default" onclick={() => settings.reset(d.key)}><i class="ti ti-arrow-back-up"></i></button>{/if}
            </div>
            <div class="desc">{d.description} <code>{d.key}</code></div>
            {#if d.type === 'boolean'}
              <label class="check"><input type="checkbox" checked={!!settings.values[d.key]} onchange={(e) => settings.set(d.key, e.currentTarget.checked)} /> {d.title}</label>
            {:else if d.type === 'enum'}
              <select class="field" value={settings.values[d.key]} onchange={(e) => settings.set(d.key, e.currentTarget.value)}>
                {#each d.options ?? [] as o (o.value)}<option value={o.value}>{o.label}</option>{/each}
              </select>
            {:else if d.type === 'number'}
              <input class="field" type="number" min={d.min} max={d.max} value={settings.values[d.key]} onchange={(e) => settings.set(d.key, Math.max(d.min ?? -Infinity, Math.min(d.max ?? Infinity, Number(e.currentTarget.value))))} />
            {:else if d.type === 'list'}
              <input class="field" value={(settings.values[d.key] as string[]).join(', ')} onchange={(e) => settings.set(d.key, e.currentTarget.value.split(',').map((s) => s.trim()).filter(Boolean))} />
            {:else}
              <input class="field wide" value={settings.values[d.key]} onchange={(e) => settings.set(d.key, e.currentTarget.value)} />
            {/if}
          </div>
        {/each}
      {:else}
        <p class="none">No settings found.</p>
      {/each}
    </div>
  {/if}
</div>

<style>
  .settings { position: absolute; inset: 0; display: flex; flex-direction: column; background: var(--code-bg); }
  .top { display: flex; gap: 8px; padding: 14px 24px; border-bottom: 1px solid var(--line); align-items: center; }
  .search { flex: 1; max-width: 640px; display: flex; align-items: center; gap: 8px; height: 30px; padding: 0 10px; border-radius: var(--r-md); background: var(--bg-0); border: 1px solid var(--line-2); }
  .search:focus-within { border-color: var(--ai-edge); }
  .search input { flex: 1; background: none; border: none; outline: none; color: var(--text); font-size: 13px; }
  .body { flex: 1; overflow: auto; padding: 8px 24px 40px; max-width: 820px; }
  h2 { font-family: var(--font); font-size: 18px; margin: 22px 0 6px; }
  .item { padding: 10px 12px; border-left: 2px solid transparent; margin-left: -12px; }
  .item:hover { background: rgba(255,255,255,0.02); }
  .item.modified { border-left-color: var(--ai); }
  .label { display: flex; align-items: center; gap: 6px; font-size: 13px; color: var(--text-2); }
  .label b { color: var(--text); font-weight: 600; }
  .reset { background: none; border: none; color: var(--text-3); }
  .reset:hover { color: var(--ai-bright); }
  .desc { font-size: 12px; color: var(--text-3); margin: 3px 0 7px; }
  .desc code { font-size: 10.5px; opacity: .7; }
  .field { max-width: 320px; }
  .field.wide { max-width: 560px; }
  .check { display: flex; gap: 8px; align-items: center; font-size: 12.5px; color: var(--text-2); }
  .json { flex: 1; display: flex; flex-direction: column; padding: 12px 24px 24px; gap: 8px; min-height: 0; }
  textarea { flex: 1; resize: none; background: var(--bg-0); color: var(--text); border: 1px solid var(--line-2); border-radius: var(--r-md); padding: 12px; font-family: var(--mono); font-size: 13px; outline: none; }
  .jerr { color: #ff8aa3; font-size: 12px; }
  .none { color: var(--text-3); padding: 20px 0; }
</style>
