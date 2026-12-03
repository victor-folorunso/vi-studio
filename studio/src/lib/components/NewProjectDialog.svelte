<script lang="ts">
  /** New Project wizard (name, location, template) and the About dialog. */
  import { flags } from '$lib/stores/ui.svelte';
  import { workspace } from '$lib/stores/workspace.svelte';
  import { isTauri, isWeb, pickFolder } from '$lib/tauri';
  import { tick } from 'svelte';
  import { TEMPLATES, DEFAULT_TEMPLATE } from '$lib/templates';

  const LOC_KEY = 'vi-studio.newProjectParent';

  let name = $state('my-app');
  let parent = $state('');
  let template = $state(DEFAULT_TEMPLATE);
  let busy = $state(false);
  let nameEl: HTMLInputElement | undefined = $state();

  const nameError = $derived(!name.trim() ? 'Enter a name.' : /[<>:"/\\|?*]/.test(name) ? 'The name contains characters that are not allowed.' : '');

  $effect(() => {
    if (flags.newProject) {
      busy = false;
      if (flags.newProjectTemplate) {
        template = flags.newProjectTemplate;
        name = template === 'blank' ? 'my-app' : `my-${template}`;
        flags.newProjectTemplate = '';
      }
      try {
        parent = localStorage.getItem(LOC_KEY) ?? parent;
      } catch {
        /* ignore */
      }
      if (isWeb) parent = 'browser';
      else if (!parent && isTauri) {
        import('@tauri-apps/api/path').then((p) => p.documentDir()).then((d) => (parent ||= d)).catch(() => {});
      }
      tick().then(() => nameEl?.select());
    }
  });

  async function browse() {
    const p = await pickFolder('Choose where to create the project').catch(() => null);
    if (p) parent = p;
  }

  async function create() {
    if (nameError || !parent || busy) return;
    busy = true;
    try {
      if (!isWeb) localStorage.setItem(LOC_KEY, parent);
    } catch {
      /* ignore */
    }
    flags.newProject = false;
    await workspace.newProject(template, name.trim(), parent);
    busy = false;
  }

  function key(e: KeyboardEvent) {
    if (e.key === 'Escape') {
      e.stopPropagation();
      flags.newProject = false;
      flags.about = false;
    }
  }
</script>

{#if flags.newProject}
  <div class="scrim" role="presentation" onmousedown={(e) => e.target === e.currentTarget && (flags.newProject = false)} onkeydown={key}>
    <form class="dlg" aria-label="New project" onsubmit={(e) => { e.preventDefault(); create(); }}>
      <h2>New Project</h2>
      <label class="lbl" for="np-name">Name</label>
      <input id="np-name" class="field" bind:this={nameEl} bind:value={name} spellcheck="false" autocomplete="off" />
      {#if nameError}<small class="err">{nameError}</small>{/if}
      {#if isWeb}
        <small class="hint">Saved in this browser. Use File → Download Project to keep a copy.</small>
      {:else}
      <label class="lbl" for="np-loc">Location</label>
      <div class="row">
        <input id="np-loc" class="field" bind:value={parent} spellcheck="false" placeholder="Choose a folder" />
        <button type="button" class="btn" onclick={browse}>Browse…</button>
      </div>
      {#if parent && name}<small class="hint">Creates {parent.replace(/[\\/]$/, '')}{parent.includes('\\') ? '\\' : '/'}{name.trim()}</small>{/if}
      {/if}
      <span class="lbl">Template</span>
      <div class="tpls" role="radiogroup" aria-label="Template">
        {#each TEMPLATES as t (t.id)}
          <button type="button" class="tpl" role="radio" aria-checked={template === t.id} class:on={template === t.id} onclick={() => (template = t.id)}>
            <i class="ti {t.icon}"></i><b>{t.label}</b><small>{t.desc}</small><code>{t.files}</code>
          </button>
        {/each}
      </div>
      <small class="hint">Every template is split into files the way the lessons teach: everything in src/: settings in config.vi, the app in main.vi, its pieces in their own files. Every file sees the others, so nothing needs importing.</small>
      <div class="actions">
        <button type="button" class="btn" onclick={() => (flags.newProject = false)}>Cancel</button>
        <button type="submit" class="btn primary" disabled={!!nameError || !parent || busy}>Create</button>
      </div>
    </form>
  </div>
{/if}

{#if flags.about}
  <div class="scrim" role="presentation" onmousedown={(e) => e.target === e.currentTarget && (flags.about = false)} onkeydown={key}>
    <div class="dlg about" role="dialog" aria-label="About Vi Studio">
      <div class="wordmark big">vi <span>studio</span></div>
      <p>The editor for the Vi language: write a .vi file and see it run on a phone.</p>
      <p class="muted">Tauri 2 · SvelteKit · Monaco · Expo preview</p>
      <div class="actions"><button class="btn primary" onclick={() => (flags.about = false)}>OK</button></div>
    </div>
  </div>
{/if}

<style>
  .scrim { position: fixed; inset: 0; z-index: 900; background: rgba(2, 2, 10, 0.6); display: flex; align-items: flex-start; justify-content: center; padding-top: 12vh; }
  .dlg {
    width: min(520px, 92vw); max-height: calc(100dvh - 24px); overflow-y: auto; overscroll-behavior: contain; padding: 18px; border-radius: var(--r-lg); display: flex; flex-direction: column; gap: 6px;
    background: linear-gradient(160deg, var(--bg-3), var(--bg-2)); border: 1px solid var(--line-2); box-shadow: 0 24px 70px rgba(0,0,0,0.75);
    animation: reveal-scale .18s var(--ease-out-expo);
  }
  h2 { font-family: var(--font-display); font-size: 18px; margin-bottom: 6px; }
  .lbl { font-size: 11.5px; color: var(--text-2); margin-top: 6px; }
  .row { display: flex; gap: 6px; }
  .row .field { flex: 1; }
  .err { color: var(--red); font-size: 11.5px; }
  .hint { color: var(--text-3); font-size: 11px; line-height: 1.5; overflow-wrap: anywhere; }
  .tpls { display: grid; grid-template-columns: repeat(2, 1fr); gap: 6px; }
  .tpl { display: grid; grid-template-columns: 24px 1fr; grid-template-rows: auto auto auto; column-gap: 8px; text-align: left; padding: 8px 10px; border-radius: var(--r-md); border: 1px solid var(--line-2); background: var(--bg-1); color: var(--text); }
  .tpl i { grid-row: span 3; font-size: 20px; color: var(--text-2); align-self: center; }
  .tpl b { font-size: 12.5px; font-weight: 600; }
  .tpl small { font-size: 11px; color: var(--text-3); }
  .tpl code { font-family: var(--mono); font-size: 10px; color: var(--text-3); opacity: 0.8; margin-top: 2px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .tpl.on { border-color: var(--ai-edge); background: var(--ai-deep); }
  .tpl.on i { color: var(--ai-bright); }
  .tpl.on small, .tpl.on code { color: var(--text-2); }
  .actions { display: flex; justify-content: flex-end; gap: 8px; margin-top: 12px; }
  .about { align-items: center; text-align: center; gap: 10px; }
  .about p { font-size: 13px; color: var(--text-2); }
  .about .muted { font-size: 11.5px; color: var(--text-3); }
  .wordmark.big { font-size: 28px; }
</style>
