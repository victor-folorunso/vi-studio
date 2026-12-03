<script lang="ts">
  /** Frameless window chrome: traffic lights, menu bar, back/forward, command centre, preview pill, device, layout toggles, wordmark. */
  import { isWeb, windowControls } from '$lib/tauri';
  import { commands } from '$lib/commands.svelte';
  import { MENUS } from '$lib/menus';
  import { workspace } from '$lib/stores/workspace.svelte';
  import { preview, DEVICES } from '$lib/stores/preview.svelte';
  import { layout } from '$lib/stores/layout.svelte';
  import { palette } from '$lib/stores/ui.svelte';
  import { editor } from '$lib/stores/editor.svelte';

  let openMenu = $state<number | null>(null);
  let hot = $state(-1);
  let barEl: HTMLDivElement | undefined = $state();

  // Narrow windows: the menu bar folds into one ☰ button so the controls on the right keep their room.
  let chromeW = $state(0);
  let rightW = $state(0);
  let navW = $state(0);
  let menusW = $state(0); // natural width of the full menu bar, measured while it is shown
  let fullMenusW = $state(0);
  $effect(() => {
    if (menusW > 0 && !compact) fullMenusW = menusW;
  });
  const CENTER_MIN = 160;
  const compact = $derived(chromeW > 0 && (fullMenusW || 330) + navW + rightW + CENTER_MIN + 70 > chromeW);
  let compactOpen = $state(false);
  $effect(() => {
    if (!compact) compactOpen = false;
  });
  $effect(() => {
    if (compactOpen && openMenu === null) openMenu = 0;
    if (!compactOpen && compact) openMenu = null;
  });

  const STATE_LABEL: Record<string, string> = { stopped: 'stopped', installing: 'installing', starting: 'starting', running: 'running', error: 'error' };
  const dotClass = $derived(preview.status.state === 'running' ? 'green' : preview.busy ? 'yellow' : preview.status.state === 'error' ? 'red' : '');

  function items(i: number) {
    return MENUS[i].items.map((id) => (id === '-' ? null : commands.get(id))).filter((c, k, all) => c || (k > 0 && all[k - 1]));
  }

  function toggleMenu(i: number) {
    openMenu = openMenu === i ? null : i;
    hot = -1;
  }

  function run(id: string) {
    openMenu = null;
    compactOpen = false;
    commands.run(id);
  }

  /** Alt alone opens the menu bar (keyboard access). */
  let altDown = false;
  function keydown(e: KeyboardEvent) {
    if (e.key === 'Alt') altDown = true;
    else altDown = false;
    if (openMenu === null) return;
    const list = items(openMenu);
    if (e.key === 'Escape') {
      openMenu = null;
      compactOpen = false;
      e.preventDefault();
    } else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      openMenu = (openMenu + (e.key === 'ArrowRight' ? 1 : -1) + MENUS.length) % MENUS.length;
      hot = -1;
      e.preventDefault();
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      const idx = list.map((c, k) => (c ? k : -1)).filter((k) => k >= 0);
      const cur = idx.indexOf(hot);
      hot = idx[(cur + (e.key === 'ArrowDown' ? 1 : -1) + idx.length) % idx.length];
      e.preventDefault();
    } else if (e.key === 'Enter' && hot >= 0) {
      const c = list[hot];
      if (c) run(c.id);
      e.preventDefault();
    }
  }
  function keyup(e: KeyboardEvent) {
    if (e.key === 'Alt' && altDown) {
      altDown = false;
      e.preventDefault();
      if (compact) compactOpen = !compactOpen;
      else openMenu = openMenu === null ? 0 : null;
      hot = -1;
    }
  }
</script>

<svelte:window onkeydown={keydown} onkeyup={keyup} onmousedown={(e) => { if ((openMenu !== null || compactOpen) && !barEl?.contains(e.target as Node)) { openMenu = null; compactOpen = false; } }} />

<header class="chrome" data-tauri-drag-region bind:clientWidth={chromeW}>
  {#if !isWeb}
  <div class="tl-lights">
    <button class="tl c" onclick={() => windowControls.close()} aria-label="Close"></button>
    <button class="tl m" onclick={() => windowControls.minimize()} aria-label="Minimize"></button>
    <button class="tl x" onclick={() => windowControls.toggleMaximize()} aria-label="Maximize"></button>
  </div>
  {/if}

  {#if compact}
  <div class="menubar" role="menubar" bind:this={barEl}>
    <div class="mwrap">
      <button class="mtop burger" class:open={compactOpen} title="Menu (Alt)" aria-label="Menu" aria-haspopup="true" aria-expanded={compactOpen} onclick={() => { compactOpen = !compactOpen; hot = -1; }}><i class="ti ti-menu-2"></i></button>
      {#if compactOpen}
        <div class="mdrop tops" role="menu">
          {#each MENUS as m, i (m.label)}
            <button role="menuitem" class:hot={openMenu === i} onmouseenter={() => { openMenu = i; hot = -1; }} onclick={() => { openMenu = i; hot = -1; }}>
              <span>{m.label}</span><i class="ti ti-chevron-right"></i>
            </button>
          {/each}
          {#if openMenu !== null}
            <div class="mdrop sub" role="menu" style="top:{openMenu * 26}px">
              {#each items(openMenu) as c, k (k)}
                {#if c}
                  <button role="menuitem" class:hot={hot === k} onmouseenter={() => (hot = k)} onclick={() => run(c.id)}>
                    <span>{c.title}</span><kbd>{commands.keybindingOf(c.id) ?? ''}</kbd>
                  </button>
                {:else}
                  <div class="sep" role="separator"></div>
                {/if}
              {/each}
            </div>
          {/if}
        </div>
      {/if}
    </div>
  </div>
  {:else}
  <div class="menubar" role="menubar" bind:this={barEl} bind:clientWidth={menusW}>
    {#each MENUS as m, i (m.label)}
      <div class="mwrap">
        <button
          role="menuitem"
          aria-haspopup="true"
          aria-expanded={openMenu === i}
          class="mtop"
          class:open={openMenu === i}
          onclick={() => toggleMenu(i)}
          onmouseenter={() => { if (openMenu !== null) { openMenu = i; hot = -1; } }}
        >{m.label}</button>
        {#if openMenu === i}
          <div class="mdrop" role="menu">
            {#each items(i) as c, k (k)}
              {#if c}
                <button role="menuitem" class:hot={hot === k} onmouseenter={() => (hot = k)} onclick={() => run(c.id)}>
                  <span>{c.title}</span><kbd>{commands.keybindingOf(c.id) ?? ''}</kbd>
                </button>
              {:else}
                <div class="sep" role="separator"></div>
              {/if}
            {/each}
          </div>
        {/if}
      </div>
    {/each}
  </div>
  {/if}

  <div class="nav" bind:clientWidth={navW}>
    <button class="nb sm" title="Go Back (Alt+Left)" aria-label="Go back" onclick={() => commands.run('go.back')}><i class="ti ti-arrow-left"></i></button>
    <button class="nb sm" title="Go Forward (Alt+Right)" aria-label="Go forward" onclick={() => commands.run('go.forward')}><i class="ti ti-arrow-right"></i></button>
  </div>

  <div class="center-zone" data-tauri-drag-region>
    <button class="command-centre" onclick={() => palette.show('')} title="Search files (Ctrl+P), commands (Ctrl+Shift+P)">
      <i class="ti ti-search"></i>
      <span>{workspace.info?.name ?? 'Vi Studio'}{editor.anyDirty ? ' •' : ''}</span>
    </button>
  </div>

  <div class="right" bind:clientWidth={rightW}>
    <div class="pill" class:running={preview.running} title={preview.status.message ?? ''}>
      <span class="dot {dotClass}"></span>
      <span class="ptxt">Preview: {STATE_LABEL[preview.status.state] ?? preview.status.state}</span>
      <button
        class="pbtn"
        disabled={!workspace.info}
        onclick={() => preview.toggle()}
        aria-label={preview.active ? 'Stop preview' : 'Start preview'}
        title={preview.active ? 'Stop preview (Shift+F5)' : 'Start preview (F5)'}
      >
        <i class="ti {preview.active ? 'ti-player-stop-filled' : 'ti-player-play-filled'}"></i>
      </button>
    </div>
    {#if !layout.mobile}
    <select class="device" value={preview.deviceId} onchange={(e) => preview.setDevice(e.currentTarget.value)} aria-label="Device">
      {#each DEVICES as d (d.id)}<option value={d.id}>{d.label}</option>{/each}
    </select>
    <div class="toggles" class:hide={layout.mobile}>
      <button class="nb sm" class:on={!layout.s.leftCollapsed} title="Toggle Side Bar (Ctrl+B)" aria-label="Toggle side bar" onclick={() => layout.toggle('leftCollapsed')}><i class="ti ti-layout-sidebar"></i></button>
      <button class="nb sm" class:on={!layout.s.consoleCollapsed} title="Toggle Panel (Ctrl+J)" aria-label="Toggle panel" onclick={() => layout.toggle('consoleCollapsed')}><i class="ti ti-layout-bottombar"></i></button>
      <button class="nb sm" class:on={!layout.s.rightCollapsed} title="Toggle Preview (Ctrl+Alt+B)" aria-label="Toggle preview" onclick={() => layout.toggle('rightCollapsed')}><i class="ti ti-device-mobile"></i></button>
    </div>
    <span class="wordmark">vi studio</span>
    {/if}
  </div>
</header>

<style>
  .toggles.hide { display: none; }
  .chrome {
    height: var(--chrome-h); background: var(--bg-0); flex-shrink: 0;
    display: flex; align-items: center; gap: 10px; padding: 0 10px 0 12px;
    border-bottom: 1px solid var(--line); position: relative; z-index: 50; user-select: none;
  }
  .menubar { display: flex; align-items: center; gap: 1px; }
  .mwrap { position: relative; }
  .mtop { height: 24px; padding: 0 8px; border: none; border-radius: 5px; background: none; color: var(--text-2); font-size: 12px; }
  .mtop:hover, .mtop.open { background: var(--bg-3); color: var(--text); }
  .mdrop {
    position: absolute; top: 28px; left: 0; min-width: 270px; width: max-content; max-width: min(560px, 92vw); padding: 5px; border-radius: var(--r-md); z-index: 100;
    background: var(--bg-2); border: 1px solid var(--line-2); box-shadow: 0 14px 44px rgba(0,0,0,0.75); animation: fade-in .08s;
  }
  .mdrop button { width: 100%; height: 26px; display: flex; align-items: center; gap: 12px; padding: 0 10px; border: none; border-radius: 5px; background: none; font-size: 12px; text-align: left; color: var(--text); }
  .mdrop button span { flex: 1; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .mdrop button.hot { background: var(--ai-deep); }
  .mdrop kbd { background: none; border: none; color: var(--text-3); padding: 0; white-space: nowrap; flex-shrink: 0; }
  .burger { width: 28px; padding: 0; display: flex; align-items: center; justify-content: center; font-size: 15px; }
  .mdrop.tops { min-width: 150px; }
  .mdrop.tops > button i { color: var(--text-3); font-size: 13px; }
  .mdrop.sub { left: calc(100% - 4px); margin-top: 5px; }
  .sep { height: 1px; background: var(--line-2); margin: 4px 2px; }
  .nav { display: flex; gap: 4px; }
  .center-zone { flex: 1; display: flex; justify-content: center; min-width: 120px; height: 100%; align-items: center; }
  .command-centre {
    width: min(420px, 100%); height: 24px; border-radius: 6px; display: flex; align-items: center; justify-content: center; gap: 8px;
    background: linear-gradient(180deg, rgba(0,0,0,0.45) 0%, rgba(255,255,255,0.01) 100%);
    border: 1px solid rgba(255,255,255,0.06); color: var(--text-2); font-size: 12px;
    box-shadow: 0 1px 0 rgba(255,255,255,0.03) inset, 0 2px 6px rgba(0,0,0,0.55) inset;
  }
  .command-centre:hover { border-color: var(--ai-edge); color: var(--text); }
  .command-centre span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .right { display: flex; align-items: center; gap: 8px; }
  .pill {
    display: flex; align-items: center; gap: 7px; height: 24px; padding: 0 3px 0 10px; border-radius: var(--r-full);
    background: var(--bg-2); border: 1px solid var(--line-2); font-size: 11px; color: var(--text-2); font-family: var(--mono);
  }
  .pill.running { border-color: rgba(0,255,157,0.25); color: var(--text); }
  .pbtn { width: 20px; height: 20px; border-radius: 50%; border: none; display: flex; align-items: center; justify-content: center; font-size: 11px; color: #fff; background: linear-gradient(150deg, var(--ai-bright), var(--ai-mid)); }
  .pill.running .pbtn { background: linear-gradient(150deg, #ff5c7d, var(--red)); }
  .pbtn:disabled { opacity: .35; }
  .device { height: 24px; border-radius: 6px; background: var(--bg-2); border: 1px solid var(--line-2); font-size: 11px; color: var(--text-2); padding: 0 4px; outline: none; }
  .toggles { display: flex; gap: 3px; }
  .right { flex-shrink: 0; }
  @media (max-width: 1100px) { .wordmark, .ptxt { display: none; } }
  @media (max-width: 760px) { .device { max-width: 110px; } }
</style>
