<script lang="ts">
  /** Right panel: the Expo web build in an <iframe> inside a CSS-drawn device frame. */
  import QrPopover from './QrPopover.svelte';
  import LayoutBar from './LayoutBar.svelte';
  import { preview, DEVICES } from '$lib/stores/preview.svelte';
  import { layout } from '$lib/stores/layout.svelte';
  import { workspace } from '$lib/stores/workspace.svelte';
  import { editor } from '$lib/stores/editor.svelte';
  import { flags } from '$lib/stores/ui.svelte';
  import { commands } from '$lib/commands.svelte';
  import { isWeb, openExternal } from '$lib/tauri';
  import { output } from '$lib/stores/console.svelte';
  import { onMount, untrack } from 'svelte';

  let stageW = $state(0);
  let stageH = $state(0);
  let loading = $state(true);
  let now = $state(new Date());

  onMount(() => {
    const t = setInterval(() => (now = new Date()), 15000);
    return () => clearInterval(t);
  });

  // On a phone the app fills the view: no drawn device around it.
  const bare = $derived(layout.mobile);
  // While another view is showing, the stage measures 0 × 0: keep the app at its last real size.
  let keptW = $state(390);
  let keptH = $state(760);
  $effect(() => {
    if (stageW > 0 && stageH > 0) {
      keptW = stageW;
      keptH = stageH;
    }
  });
  const d = $derived(
    bare
      ? { id: 'bare', label: '', w: keptW, h: keptH, radius: 0, bezel: 0, notch: 'none' as const, statusBar: 0, homeBar: 0 }
      : preview.device,
  );
  const rotated = $derived(preview.rotated && !bare);
  const sw = $derived(rotated ? d.h : d.w);
  const sh = $derived(rotated ? d.w : d.h);
  const bodyW = $derived(sw + d.bezel * 2);
  const bodyH = $derived(sh + d.bezel * 2);
  const fit = $derived(bare ? 1 : stageW && stageH ? Math.min((stageW - 32) / bodyW, (stageH - 32) / bodyH, 1.4) : 0.5);
  const scale = $derived(bare ? 1 : Math.max(0.1, fit * preview.zoom));
  const time = $derived(now.toTimeString().slice(0, 5));
  const statusH = $derived(rotated ? 0 : d.statusBar);
  // Safe area the app must keep clear of: the home bar, and the notch side in landscape.
  // (Portrait: the status bar is drawn above the app, so the top needs none.)
  const homeH = $derived(d.homeBar ?? 20);
  const sideH = $derived(rotated && d.notch !== 'camera' ? 44 : 0);
  const insets = $derived(`0,${sideH},${homeH},${sideH}`);
  // On the web the player doesn't reload itself on a new build (vi_swap): Studio loads the new
  // build in a hidden second frame and swaps it in once it is drawn, so the phone never flashes white.
  const src = $derived(preview.running && preview.status.webUrl ? `${preview.status.webUrl}?r=${preview.reloadKey}&vi_insets=${insets}${isWeb ? '&vi_swap=1' : ''}` : null);
  const consoleMode = $derived(!!preview.consoleScript);

  // Two fixed frames that never move in the page (moving an iframe reloads it): one shows the
  // app, the other loads the next build underneath and takes over once it has drawn.
  let slots = $state<[string | null, string | null]>([null, null]);
  let shown = $state(0);
  let frameEls = $state<[HTMLIFrameElement | null, HTMLIFrameElement | null]>([null, null]);
  const frameEl = $derived(frameEls[shown] ?? null);
  let buildSeq = 0;
  let pendingTint: typeof tint = null;
  let swapTimer: ReturnType<typeof setTimeout> | undefined;
  $effect(() => {
    clearTimeout(swapTimer);
    const url = src;
    slots = untrack(() => shown) === 0 ? [url, null] : [null, url];
  });
  /** A new build is stored: load it beside the running app (web only). */
  function loadNext() {
    if (!src || !slots[shown]) return;
    clearTimeout(swapTimer);
    const other = 1 - shown;
    const next = `${src}&vi_b=${++buildSeq}`;
    slots = other === 0 ? [next, slots[1]] : [slots[0], next];
    pendingTint = null;
    swapTimer = setTimeout(() => swapTo(other), 8000);
  }
  function swapTo(slot: number) {
    if (slot === shown || !slots[slot]) return;
    clearTimeout(swapTimer);
    shown = slot;
    slots = slot === 0 ? [slots[0], null] : [null, slots[1]];
    if (pendingTint) tint = pendingTint;
    pendingTint = null;
    appReady = true;
    sendState();
  }
  function sendState() {
    toApp({ type: 'inspect', on: preview.inspecting });
    toApp({ type: 'moveMode', on: preview.moving });
    toApp({ type: 'highlight', name: preview.inspecting ? preview.highlight : null });
  }
  let consoleEl = $state<HTMLDivElement | null>(null);
  let appReady = $state(false);
  // Edge-to-edge: the app tells us the colour touching the top / bottom of its screen.
  let tint = $state<{ top: string; bottom: string; dark: boolean; bottomDark: boolean } | null>(null);

  function toApp(msg: Record<string, unknown>) {
    try {
      frameEl?.contentWindow?.postMessage({ source: 'vi-studio', ...msg }, '*');
    } catch {
      /* the app isn't there yet */
    }
  }

  onMount(() => {
    const onMsg = (e: MessageEvent) => {
      const next = 1 - shown;
      const nextEl = slots[next] ? frameEls[next] : null;
      if (nextEl && e.source === nextEl.contentWindow) {
        const n = e.data as { source?: string; type?: string; top?: string; bottom?: string; dark?: boolean; bottomDark?: boolean } | null;
        if (n?.source !== 'vi-app') return;
        if (n.type === 'tint') pendingTint = { top: n.top ?? '#FFFFFF', bottom: n.bottom ?? '#FFFFFF', dark: !!n.dark, bottomDark: !!n.bottomDark };
        // Give the new app a moment to draw its first screen before it takes over.
        if (n.type === 'ready') setTimeout(() => swapTo(next), 250);
        if (n.type === 'error') swapTo(next);
        if (n.type !== 'error') return;
      }
      if (!frameEl || e.source !== frameEl.contentWindow) return;
      const m = e.data as { source?: string; type?: string; message?: string; name?: string; path?: string; count?: number; repeated?: boolean; target?: string; targetPath?: string; where?: 'before' | 'after' | 'inside'; targetRepeated?: boolean; on?: boolean; x?: number; y?: number; top?: string; bottom?: string; dark?: boolean; bottomDark?: boolean } | null;
      if (!m || m.source !== 'vi-app') return;
      if (m.type === 'error' && m.message) {
        output.push('preview', 'stderr', `The app stopped: ${m.message}`);
      } else if (m.type === 'warn' && m.message) {
        output.push('preview', 'system', `⚠ ${m.message}`);
      } else if (m.type === 'tint') {
        tint = { top: m.top ?? '#FFFFFF', bottom: m.bottom ?? '#FFFFFF', dark: !!m.dark, bottomDark: !!m.bottomDark };
      } else if (m.type === 'ready') {
        appReady = true;
        sendState();
      } else if (m.type === 'hover') preview.hovered = m.name ?? null;
      else if (m.type === 'pick' && m.name) {
        // Jump to the code; Inspect stays on so you can keep clicking around.
        preview.menu = null;
        void editor.pickFromPreview({ name: m.name, path: m.path, count: m.count, repeated: m.repeated });
      } else if (m.type === 'menu' && m.name && frameEl) {
        // The phone is scaled: map the app's page pixels to window pixels.
        const r = frameEl.getBoundingClientRect();
        const k = frameEl.offsetWidth ? r.width / frameEl.offsetWidth : 1;
        preview.menu = { name: m.name, path: m.path ?? m.name, count: m.count ?? 1, repeated: !!m.repeated, x: r.left + (m.x ?? 0) * k, y: r.top + (m.y ?? 0) * k };
      } else if (m.type === 'move' && m.name && m.target && m.path && m.targetPath && m.where) {
        void editor.moveFromPreview({ name: m.name, path: m.path, target: m.target, targetPath: m.targetPath, where: m.where, repeated: m.repeated, targetRepeated: m.targetRepeated });
      } else if (m.type === 'inspect') {
        // Esc inside the phone turns Inspect off, like the button.
        if (!m.on) {
          preview.inspecting = false;
          preview.moving = false;
          preview.hovered = null;
          preview.picked = null;
          preview.menu = null;
        }
      }
    };
    window.addEventListener('message', onMsg);
    // Esc anywhere in Studio turns Inspect off (when nothing else wants Esc).
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && preview.inspecting && !e.defaultPrevented) preview.inspecting = false;
    };
    window.addEventListener('keydown', onKey);
    let channel: BroadcastChannel | null = null;
    if (isWeb) {
      try {
        channel = new BroadcastChannel('vi-player');
        channel.onmessage = () => loadNext();
      } catch {
        /* old browser: the Reload button still works */
      }
    }
    return () => {
      channel?.close();
      clearTimeout(swapTimer);
      window.removeEventListener('message', onMsg);
      window.removeEventListener('keydown', onKey);
    };
  });

  $effect(() => {
    void src;
    appReady = false;
    tint = null;
  });
  $effect(() => {
    const on = preview.inspecting;
    if (!on) {
      preview.moving = false;
      preview.menu = null;
    }
    if (appReady) toApp({ type: 'inspect', on });
  });
  $effect(() => {
    const on = preview.moving;
    if (on && !preview.inspecting) preview.inspecting = true;
    if (appReady) toApp({ type: 'moveMode', on });
  });
  // One switch: with Inspect off nothing is outlined, not even the container at the cursor.
  $effect(() => {
    const name = preview.inspecting ? preview.highlight : null;
    if (appReady) toApp({ type: 'highlight', name });
  });
  // Follow the console's output.
  $effect(() => {
    void preview.consoleLines.length;
    if (consoleEl) queueMicrotask(() => consoleEl && (consoleEl.scrollTop = consoleEl.scrollHeight));
  });

  $effect(() => {
    void src;
    loading = true;
  });

  function goToError() {
    const file = preview.firstErrorFile ?? editor.previewEntry;
    if (file && preview.firstErrorLine) editor.reveal(file, preview.firstErrorLine);
    else layout.showPanel('problems');
  }
</script>

{#if layout.s.rightCollapsed && !layout.mobile}
  <aside class="rail-panel panel" aria-label="Preview (collapsed)">
    <div class="rail">
      <button class="rb" title="Show preview" aria-label="Show preview" onclick={() => layout.toggle('rightCollapsed')}><i class="ti ti-device-mobile"></i></button>
      <div class="rdiv"></div>
      <button class="rb" title={preview.active ? 'Stop preview' : 'Start preview'} aria-label="Start or stop preview" disabled={!workspace.info} onclick={() => preview.toggle()}><i class="ti {preview.active ? 'ti-player-stop' : 'ti-player-play'}"></i></button>
      {#if !isWeb}<button class="rb" title="Open on phone (QR)" aria-label="QR code" onclick={() => commands.run('run.qr')}><i class="ti ti-qrcode"></i></button>{/if}
      {#if preview.errorCount}<span class="rail-badge" title="{preview.errorCount} errors">{preview.errorCount}</span>{/if}
    </div>
  </aside>
{:else}
  <aside class="preview panel" style={layout.mobile ? 'flex:1' : `width:${layout.s.rightWidth}px`} aria-label="Phone preview">
    <div class="panel-head">
      <span class="dot {preview.running ? 'green' : preview.busy ? 'yellow' : preview.status.state === 'error' ? 'red' : ''}"></span>
      <span class="panel-label">Preview</span>
      {#if !bare}
      <select class="dev" value={preview.deviceId} onchange={(e) => preview.setDevice(e.currentTarget.value)} aria-label="Device">
        {#each DEVICES as dv (dv.id)}<option value={dv.id}>{dv.label}</option>{/each}
      </select>
      <button class="nb sm" class:on={preview.rotated} title="Rotate" aria-label="Rotate" onclick={() => (preview.rotated = !preview.rotated)}><i class="ti ti-rotate-clockwise-2"></i></button>
      <button class="nb sm" title="Zoom out" aria-label="Zoom out" onclick={() => (preview.zoom = Math.max(0.4, preview.zoom - 0.1))}><i class="ti ti-zoom-out"></i></button>
      <button class="nb sm" title="Zoom in (reset: double-click the phone)" aria-label="Zoom in" onclick={() => (preview.zoom = Math.min(2, preview.zoom + 0.1))}><i class="ti ti-zoom-in"></i></button>
      {/if}
      <button class="nb sm" class:on={preview.inspecting} title={preview.inspecting ? 'Inspect is on: hover the phone to outline a container, click one to open its code, right-click one for layout options. Click to turn off (Esc).' : 'Inspect: outline containers on the phone (the one at your cursor, or the one you hover) and click to open their code'} aria-label="Inspect" disabled={!src || consoleMode} onclick={() => (preview.inspecting = !preview.inspecting)}><i class="ti ti-focus-2"></i></button>
      <button class="nb sm" class:on={preview.moving} title={preview.moving ? 'Move is on: press a container on the phone and drag it before, after or inside another. Click to turn off.' : 'Move: drag containers on the phone to rearrange them (the code changes, no coordinates)'} aria-label="Move" disabled={!src || consoleMode} onclick={() => (preview.moving = !preview.moving)}><i class="ti ti-arrows-move"></i></button>
      <button class="nb sm" title={consoleMode ? 'Run again' : 'Reload'} aria-label="Reload" disabled={!preview.running && !consoleMode} onclick={() => (consoleMode ? preview.runConsole() : preview.reloadKey++)}><i class="ti ti-refresh"></i></button>
      <button class="nb sm" title={isWeb ? 'Open the app full screen in a new tab' : 'Open in browser'} aria-label="Open in browser" disabled={!preview.status.webUrl} onclick={() => preview.status.webUrl && openExternal(preview.status.webUrl)}><i class="ti ti-external-link"></i></button>
      {#if !isWeb}<button class="nb sm" class:on={flags.qrOpen} title="Open on phone (QR)" aria-label="QR code" onclick={() => (flags.qrOpen = !flags.qrOpen)}><i class="ti ti-qrcode"></i></button>{/if}
      {#if !layout.mobile}<button class="ib" title="Collapse preview" aria-label="Collapse preview" onclick={() => layout.toggle('rightCollapsed')}><i class="ti ti-layout-sidebar-right-collapse"></i></button>{/if}
    </div>
    {#if flags.qrOpen}<QrPopover />{/if}
    {#if preview.menu && preview.inspecting && !consoleMode}<LayoutBar menu={preview.menu} onclose={() => (preview.menu = null)} />{/if}

    <div class="stage" bind:clientWidth={stageW} bind:clientHeight={stageH}>
      {#if preview.node && !preview.node.node}
        <div class="empty">
          <i class="ti ti-brand-nodejs big" style="color:#5fa04e"></i>
          <h3>Node.js is needed for the live preview</h3>
          <p>Vi Studio runs your app with Expo, which needs <b>Node.js LTS</b>. Install it from nodejs.org, then restart Vi Studio.</p>
          <button class="btn primary" onclick={() => openExternal('https://nodejs.org/en/download')}><i class="ti ti-download"></i>Get Node.js LTS</button>
        </div>
      {:else}
        <div
          class="device"
          class:landscape={rotated}
          class:bare
          class:tablet={d.id === 'tablet'}
          style="width:{bodyW}px;height:{bodyH}px;border-radius:{d.radius + d.bezel}px;transform:translate(-50%,-50%) scale({scale})"
          ondblclick={() => (preview.zoom = 1)}
          role="presentation"
        >
          <div class="btn-side a"></div><div class="btn-side b"></div><div class="btn-side c"></div>
          <div class="screen" style="inset:{d.bezel}px;border-radius:{d.radius}px">
            {#if statusH}
              <div class="statusbar" class:light={consoleMode || tint?.dark} style="height:{statusH}px;background:{consoleMode ? '#0d0d16' : (tint?.top ?? '#fff')}">
                <span class="time">{time}</span>
                <span class="icons"><i class="ti ti-antenna-bars-5"></i><i class="ti ti-wifi"></i><i class="ti ti-battery-3"></i></span>
              </div>
            {/if}
            <div class="app" style="top:{statusH}px">
              {#if consoleMode}
                <div class="console" style="padding-bottom:{homeH}px;padding-left:{sideH}px;padding-right:{sideH}px">
                  <div class="c-head">
                    <span class="c-dot {preview.consoleStatus}"></span>
                    <span class="c-title">{preview.consoleStatus === 'running' ? 'Running…' : preview.consoleStatus === 'error' ? 'Stopped with an error' : preview.consoleStatus === 'stopped' ? 'Stopped' : `Done${preview.consoleMs !== null ? ` · ${preview.consoleMs} ms` : ''}`}</span>
                    {#if preview.consoleStatus === 'running'}
                      <button class="c-btn" onclick={() => preview.stopConsole()}><i class="ti ti-player-stop"></i>Stop</button>
                    {:else}
                      <button class="c-btn" onclick={() => preview.runConsole()}><i class="ti ti-refresh"></i>Run again</button>
                    {/if}
                  </div>
                  <div class="c-lines" bind:this={consoleEl}>
                    {#each preview.consoleLines as l, i (i)}<div class="c-line {l.kind}">{l.text}</div>{/each}
                    {#if !preview.consoleLines.length && preview.consoleStatus === 'done'}<div class="c-line dim">(nothing printed: use print(…) to show values)</div>{/if}
                  </div>
                </div>
              {:else if src}
                {#each [0, 1] as i}
                  {#if slots[i]}
                    <iframe bind:this={frameEls[i]} class:next={i !== shown} title="App preview" src={slots[i]} style="width:{sw}px;height:{sh - statusH}px" onload={() => (loading = false)}></iframe>
                  {/if}
                {/each}
                {#if preview.hovered && preview.inspecting}<div class="inspect-tag">{preview.hovered}</div>{/if}
                {#if loading}<div class="overlay"><div class="spinner blue"></div><small>Loading app…</small></div>{/if}
              {:else if preview.busy}
                <div class="overlay"><div class="spinner blue"></div><small>{preview.status.message ?? 'Starting…'}</small></div>
              {:else if preview.status.state === 'error'}
                <div class="overlay err"><i class="ti ti-alert-octagon"></i><small>{preview.status.message}</small>
                  <button class="btn" onclick={() => layout.showPanel('output')}>Show log</button>
                  <button class="btn primary" onclick={() => preview.start()}>Try again</button></div>
              {:else}
                <div class="overlay idle">
                  <div class="vi-mark">vi</div>
                  <small>{workspace.info ? 'The preview is stopped.' : 'Open a project to preview it.'}</small>
                  {#if workspace.info}<button class="btn primary" onclick={() => preview.start()}><i class="ti ti-player-play"></i>Start preview</button>{/if}
                </div>
              {/if}
            </div>
            {#if d.notch === 'island'}<div class="island" class:side={preview.rotated}></div>
            {:else if d.notch === 'notch'}<div class="notch" class:side={preview.rotated}></div>
            {:else if d.notch === 'camera'}<div class="camera" class:side={preview.rotated}></div>{/if}
            {#if !bare}<div class="home" class:light={consoleMode || tint?.bottomDark} style="width:{Math.min(140, sw * 0.36)}px"></div>{/if}
          </div>
        </div>
        {#if preview.errorCount}
          <button class="err-badge" onclick={goToError} title="The phone shows the last good build. Click to go to the first problem.">
            <i class="ti ti-alert-circle"></i>{preview.errorCount} error{preview.errorCount === 1 ? '' : 's'}
          </button>
        {/if}
      {/if}
    </div>
  </aside>
{/if}

<style>
  .device.bare { box-shadow: none !important; background: none !important; border: none !important; }
  .device.bare .btn-side { display: none; }
  .preview { flex-shrink: 0; border-left: 1px solid var(--line); position: relative; }
  .rail-panel { width: var(--rail-w); flex-shrink: 0; border-left: 1px solid var(--line); position: relative; }
  .rail-badge { margin-top: 4px; font-size: 10px; background: var(--red); color: #fff; border-radius: 8px; padding: 0 5px; font-family: var(--mono); }
  .dev { height: 22px; max-width: 120px; font-size: 11px; background: var(--bg-2); border: 1px solid var(--line-2); border-radius: 5px; color: var(--text-2); outline: none; }
  .panel-head { gap: 4px; }
  .stage {
    flex: 1; position: relative; overflow: hidden; min-height: 0;
    background: radial-gradient(ellipse 60% 50% at 50% 45%, var(--blue-glow-xs) 0%, transparent 70%), var(--bg-1);
  }
  .device {
    position: absolute; left: 50%; top: 50%; transform-origin: center;
    background: linear-gradient(145deg, #2a2a3e 0%, #12121c 40%, #07070c 100%);
    box-shadow: 0 0 0 1.5px #3a3a52, 0 0 0 3px #0a0a10, 0 30px 80px rgba(0,0,0,0.8), 0 0 60px rgba(0,212,255,0.06), inset 0 1px 1px rgba(255,255,255,0.15);
    transition: width .35s var(--ease-out-expo), height .35s var(--ease-out-expo), transform .25s var(--ease-out-expo);
  }
  .btn-side { position: absolute; width: 3px; border-radius: 2px; background: #22222f; left: -3px; }
  .btn-side.a { top: 16%; height: 5%; }
  .btn-side.b { top: 24%; height: 9%; }
  .btn-side.c { top: 24%; height: 12%; left: auto; right: -3px; }
  .landscape .btn-side { display: none; }
  .screen { position: absolute; overflow: hidden; background: #fff; isolation: isolate; }
  .statusbar { position: absolute; top: 0; left: 0; right: 0; display: flex; align-items: center; justify-content: space-between; padding: 0 30px 0 34px; color: #111; font-size: 15px; font-weight: 600; font-family: -apple-system, 'SF Pro Text', 'DM Sans', sans-serif; background: #fff; z-index: 2; }
  .tablet .statusbar { font-size: 12px; padding: 0 24px; }
  .statusbar .icons { display: flex; gap: 5px; font-size: 16px; }
  .statusbar { transition: background .2s, color .2s; }
  .statusbar.light { color: #fff; }
  .home.light { background: rgba(255,255,255,0.85); }
  .app { position: absolute; left: 0; right: 0; bottom: 0; background: #fff; }
  iframe { border: none; display: block; background: #fff; }
  /* Drawn (a hidden frame wouldn't animate or paint) but under the running app until it takes over. */
  iframe.next { position: absolute; top: 0; left: 0; z-index: -1; pointer-events: none; }
  .overlay { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 12px; padding: 30px; text-align: center; background: linear-gradient(180deg, #0b0b1e, #05050f); color: var(--text-2); font-size: 15px; }
  .overlay small { font-size: 14px; line-height: 1.5; }
  .overlay .spinner { width: 34px; height: 34px; }
  .overlay.err i { font-size: 40px; color: var(--red); }
  .overlay .btn { font-size: 14px; height: 34px; }
  .vi-mark { font-family: var(--mono); font-size: 64px; font-weight: 700; color: var(--bg-6); letter-spacing: .1em; }
  .island { position: absolute; top: 11px; left: 50%; transform: translateX(-50%); width: 120px; height: 34px; border-radius: 20px; background: #000; z-index: 5; }
  .notch { position: absolute; top: 0; left: 50%; transform: translateX(-50%); width: 150px; height: 28px; border-radius: 0 0 18px 18px; background: #000; z-index: 5; }
  .camera { position: absolute; top: 9px; left: 50%; transform: translateX(-50%); width: 10px; height: 10px; border-radius: 50%; background: #111; box-shadow: inset 0 0 2px #335; z-index: 5; }
  .island.side { top: 50%; left: 11px; transform: translateY(-50%); width: 34px; height: 120px; }
  .notch.side { top: 50%; left: 0; transform: translateY(-50%); width: 28px; height: 150px; border-radius: 0 18px 18px 0; }
  .camera.side { top: 50%; left: 9px; transform: translateY(-50%); }
  .home { position: absolute; bottom: 8px; left: 50%; transform: translateX(-50%); height: 5px; border-radius: 3px; background: rgba(0,0,0,0.75); z-index: 5; pointer-events: none; }
  .console { position: absolute; inset: 0; display: flex; flex-direction: column; background: #0d0d16; color: #e6e6f0; font-family: var(--mono); font-size: 13px; }
  .c-head { display: flex; align-items: center; gap: 8px; padding: 10px 12px; border-bottom: 1px solid #23233a; font-family: -apple-system, 'DM Sans', sans-serif; font-size: 13px; }
  .c-title { flex: 1; color: #b9b9cc; }
  .c-dot { width: 8px; height: 8px; border-radius: 50%; background: #666; }
  .c-dot.running { background: #f5c451; }
  .c-dot.done { background: #3ddc84; }
  .c-dot.error { background: #ff5c7d; }
  .c-btn { display: inline-flex; align-items: center; gap: 4px; height: 26px; padding: 0 10px; border-radius: 6px; border: 1px solid #33334d; background: #1a1a2a; color: #e6e6f0; font-size: 12px; }
  .c-btn:hover { border-color: #6c5ce7; }
  .c-lines { flex: 1; overflow: auto; padding: 10px 12px; }
  .c-line { white-space: pre-wrap; word-break: break-word; line-height: 1.5; }
  .c-line.warn { color: #f5c451; }
  .c-line.err { color: #ff7d95; }
  .c-line.dim { color: #77778c; font-style: italic; }
  .inspect-tag { position: absolute; left: 8px; bottom: 30px; z-index: 6; padding: 3px 8px; border-radius: 6px; background: rgba(108,92,231,.92); color: #fff; font-size: 12px; font-family: var(--mono); pointer-events: none; }
  .err-badge {
    position: absolute; top: 10px; left: 50%; transform: translateX(-50%); z-index: 10;
    display: flex; align-items: center; gap: 6px; height: 26px; padding: 0 12px; border-radius: var(--r-full);
    background: linear-gradient(150deg, #ff5c7d, var(--red)); color: #fff; border: none; font-size: 12px; font-weight: 600;
    box-shadow: 0 4px 16px var(--red-glow); animation: reveal-down .3s var(--ease-out-expo);
  }
</style>
