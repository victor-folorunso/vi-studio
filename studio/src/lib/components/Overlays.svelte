<script lang="ts">
  /** Modal dialogs (prompt / confirm / choice), toasts and the context menu. */
  import { dialogs, choice } from '$lib/stores/dialogs.svelte';
  import { notify, contextMenu } from '$lib/stores/ui.svelte';
  import { tick } from 'svelte';

  let input: HTMLInputElement | undefined = $state();
  let value = $state('');
  let menuEl: HTMLDivElement | undefined = $state();
  let menuPos = $state({ x: 0, y: 0 });
  let menuIndex = $state(-1);

  $effect(() => {
    const d = dialogs.current;
    if (d?.kind === 'prompt') {
      value = d.value ?? '';
      tick().then(() => {
        input?.focus();
        if (input) input.setSelectionRange(0, d.selectTo ?? value.length);
      });
    }
  });

  $effect(() => {
    const m = contextMenu.open;
    if (!m) return;
    menuIndex = -1;
    menuPos = { x: m.x, y: m.y };
    tick().then(() => {
      if (!menuEl) return;
      const r = menuEl.getBoundingClientRect();
      menuPos = { x: Math.min(m.x, window.innerWidth - r.width - 6), y: Math.min(m.y, window.innerHeight - r.height - 6) };
      menuEl.focus();
    });
  });

  function menuKey(e: KeyboardEvent) {
    const items = contextMenu.open?.items ?? [];
    const enabled = items.map((it, i) => (!it.separator && !it.disabled ? i : -1)).filter((i) => i >= 0);
    if (e.key === 'Escape') contextMenu.close();
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const cur = enabled.indexOf(menuIndex);
      const n = e.key === 'ArrowDown' ? cur + 1 : cur - 1;
      menuIndex = enabled[(n + enabled.length) % enabled.length] ?? -1;
    } else if (e.key === 'Enter' && menuIndex >= 0) {
      e.preventDefault();
      const it = items[menuIndex];
      contextMenu.close();
      it.run?.();
    }
  }

  function dialogKey(e: KeyboardEvent) {
    if (e.key === 'Escape') {
      e.stopPropagation();
      dialogs.close(null);
    }
  }
</script>

<svelte:window onkeydowncapture={(e) => { if (e.key === 'Escape' && choice.current) { e.stopPropagation(); choice.close(null); } }} />

{#if dialogs.current}
  {@const d = dialogs.current}
  <div class="backdrop" role="presentation" onmousedown={(e) => e.target === e.currentTarget && dialogs.close(null)}>
    <div class="modal" role="dialog" aria-modal="true" aria-label={d.title} tabindex="-1" onkeydown={dialogKey}>
      <h3>{d.title}</h3>
      {#if d.message}<p>{d.message}</p>{/if}
      {#if d.kind === 'prompt'}
        <form onsubmit={(e) => { e.preventDefault(); if (value.trim()) dialogs.close(value.trim()); }}>
          <input class="field" bind:this={input} bind:value placeholder={d.placeholder} spellcheck="false" />
          <div class="row">
            <button type="button" class="btn" onclick={() => dialogs.close(null)}>Cancel</button>
            <button type="submit" class="btn primary" disabled={!value.trim()}>{d.okLabel ?? 'OK'}</button>
          </div>
        </form>
      {:else}
        <div class="row">
          <button class="btn" onclick={() => dialogs.close(false)}>Cancel</button>
          <!-- svelte-ignore a11y_autofocus -->
          <button class="btn primary" class:danger={d.danger} autofocus onclick={() => dialogs.close(true)}>{d.okLabel ?? 'OK'}</button>
        </div>
      {/if}
    </div>
  </div>
{/if}

{#if choice.current}
  {@const c = choice.current}
  <div class="backdrop" role="presentation">
    <div class="modal" role="alertdialog" aria-modal="true" aria-label={c.title}>
      <h3><i class="ti ti-alert-triangle warn"></i>{c.title}</h3>
      {#if c.message}<p class="pre">{c.message}</p>{/if}
      <div class="row">
        {#each c.buttons as b, i (b.id)}
          <!-- svelte-ignore a11y_autofocus -->
          <button class="btn" class:primary={b.primary} autofocus={i === 0} onclick={() => choice.close(b.id)}>{b.label}</button>
        {/each}
      </div>
    </div>
  </div>
{/if}

{#if contextMenu.open}
  <div class="menu-catcher" role="presentation" onmousedown={() => contextMenu.close()} oncontextmenu={(e) => { e.preventDefault(); contextMenu.close(); }}></div>
  <div class="ctx" role="menu" tabindex="-1" bind:this={menuEl} style="left:{menuPos.x}px;top:{menuPos.y}px" onkeydown={menuKey}>
    {#each contextMenu.open.items as it, i (i)}
      {#if it.separator}
        <div class="sep" role="separator"></div>
      {:else}
        <button
          role="menuitem"
          class:hot={i === menuIndex}
          class:danger={it.danger}
          disabled={it.disabled}
          onmouseenter={() => (menuIndex = i)}
          onclick={() => { contextMenu.close(); it.run?.(); }}
        >
          <i class="ti {it.icon ?? ''}"></i><span>{it.label}</span>{#if it.keybinding}<kbd>{it.keybinding}</kbd>{/if}
        </button>
      {/if}
    {/each}
  </div>
{/if}

<div class="toasts" aria-live="polite">
  {#each notify.toasts as t (t.id)}
    <div class="toast {t.kind}" role="status">
      <i class="ti {t.kind === 'error' ? 'ti-circle-x' : t.kind === 'warning' ? 'ti-alert-triangle' : 'ti-info-circle'}"></i>
      <div class="tbody">
        <div class="ttext">{t.text}</div>
        {#if t.actions.length}
          <div class="tactions">
            {#each t.actions as a (a.label)}
              <button class="btn" onclick={() => { notify.dismiss(t.id); a.run(); }}>{a.label}</button>
            {/each}
          </div>
        {/if}
      </div>
      <button class="ib" aria-label="Dismiss" onclick={() => notify.dismiss(t.id)}><i class="ti ti-x"></i></button>
    </div>
  {/each}
</div>

<style>
  .backdrop { position: fixed; inset: 0; z-index: 900; background: rgba(0,0,8,0.55); backdrop-filter: blur(2px); display: flex; align-items: flex-start; justify-content: center; padding-top: 14vh; animation: fade-in .12s; }
  .modal {
    width: min(460px, 92vw); padding: 18px 18px 14px; border-radius: var(--r-lg);
    background: linear-gradient(160deg, var(--bg-3), var(--bg-2)); border: 1px solid var(--line-2);
    box-shadow: var(--card-raise-ai), 0 30px 80px rgba(0,0,0,0.7); animation: reveal-scale .18s var(--ease-out-expo);
    display: flex; flex-direction: column; gap: 10px; outline: none;
  }
  h3 { font-family: var(--font); font-size: 14px; font-weight: 600; display: flex; gap: 8px; align-items: center; }
  .warn { color: var(--yellow); }
  p { font-size: 12.5px; color: var(--text-2); line-height: 1.55; }
  p.pre { white-space: pre-wrap; font-family: var(--font); }
  form { display: flex; flex-direction: column; gap: 10px; }
  .row { display: flex; gap: 8px; justify-content: flex-end; margin-top: 4px; }
  .btn.danger { background: linear-gradient(150deg, #ff5c7d, var(--red)); box-shadow: 0 3px 10px var(--red-glow); }

  .menu-catcher { position: fixed; inset: 0; z-index: 950; }
  .ctx {
    position: fixed; z-index: 960; min-width: 220px; width: max-content; max-width: min(480px, 92vw); padding: 5px; border-radius: var(--r-md);
    background: var(--bg-2); border: 1px solid var(--line-2); box-shadow: 0 12px 40px rgba(0,0,0,0.7), 0 0 0 1px rgba(168,85,247,0.08);
    outline: none; animation: fade-in .08s;
  }
  .ctx button {
    width: 100%; display: flex; align-items: center; gap: 8px; height: 26px; padding: 0 8px; border: none; border-radius: 5px;
    background: none; font-size: 12px; color: var(--text); text-align: left;
  }
  .ctx button i { width: 14px; font-size: 14px; color: var(--text-2); }
  .ctx button span { flex: 1; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .ctx button.hot:not(:disabled) { background: var(--ai-deep); }
  .ctx button.danger span { color: #ff8aa3; }
  .ctx button:disabled { opacity: .4; }
  .ctx kbd { background: none; border: none; color: var(--text-3); white-space: nowrap; flex-shrink: 0; }
  .sep { height: 1px; background: var(--line-2); margin: 4px 2px; }

  .toasts { position: fixed; right: 14px; bottom: 34px; z-index: 980; display: flex; flex-direction: column; gap: 8px; width: min(400px, 90vw); pointer-events: none; }
  .toast {
    pointer-events: auto; display: flex; gap: 10px; align-items: flex-start; padding: 10px 10px 10px 12px; border-radius: var(--r-md);
    background: linear-gradient(160deg, var(--bg-3), var(--bg-2)); border: 1px solid var(--line-2);
    box-shadow: 0 10px 34px rgba(0,0,0,0.7); animation: reveal-left .25s var(--ease-out-expo); font-size: 12.5px;
  }
  .toast > i { font-size: 17px; margin-top: 1px; color: var(--blue-bright); }
  .toast.warning > i { color: var(--yellow); }
  .toast.error > i { color: var(--red); }
  .toast.error { border-color: rgba(255,26,75,0.3); }
  .tbody { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 8px; }
  .ttext { line-height: 1.5; word-break: break-word; }
  .tactions { display: flex; gap: 6px; flex-wrap: wrap; }
  .tactions .btn { height: 24px; font-size: 11.5px; }
</style>
