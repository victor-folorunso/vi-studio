<script lang="ts">
  /** Vi Studio workbench: title bar, sidebar, editor groups, phone preview, panel, status bar. */
  import { onMount } from 'svelte';
  import TitleBar from '$lib/components/TitleBar.svelte';
  import Sidebar from '$lib/components/Sidebar.svelte';
  import Splitter from '$lib/components/Splitter.svelte';
  import EditorArea from '$lib/components/EditorArea.svelte';
  import PhonePreview from '$lib/components/PhonePreview.svelte';
  import ConsolePanel from '$lib/components/ConsolePanel.svelte';
  import StatusBar from '$lib/components/StatusBar.svelte';
  import Overlays from '$lib/components/Overlays.svelte';
  import CommandPalette from '$lib/components/CommandPalette.svelte';
  import NewProjectDialog from '$lib/components/NewProjectDialog.svelte';
  import { registerAppCommands } from '$lib/appCommands';
  import { commands } from '$lib/commands.svelte';
  import { settings } from '$lib/stores/settings.svelte';
  import { session } from '$lib/stores/session.svelte';
  import { learn } from '$lib/stores/learn.svelte';
  import { preview } from '$lib/stores/preview.svelte';
  import { workspace } from '$lib/stores/workspace.svelte';
  import { terminals } from '$lib/stores/terminal.svelte';
  import { editor } from '$lib/stores/editor.svelte';
  import { layout } from '$lib/stores/layout.svelte';
  import { api, isTauri, listen, onCloseRequested, onFileDrop } from '$lib/tauri';
  import { log } from '$lib/stores/console.svelte';

  let ready = $state(false);
  let lastPointer = { x: 0, y: 0 };

  $effect(() => {
    document.documentElement.dataset.theme = settings.theme;
  });

  function focusedIn(sel: string) {
    const a = document.activeElement;
    return !!a && !!a.closest(sel);
  }

  function onKey(e: KeyboardEvent) {
    if (commands.handleKey(e, focusedIn('.monaco-editor'), focusedIn('.xterm'))) {
      e.preventDefault();
      e.stopPropagation();
    }
  }

  onMount(() => {
    const unsubs: (() => void)[] = [];
    registerAppCommands();
    window.addEventListener('keydown', onKey, true);
    const track = (e: DragEvent | PointerEvent) => (lastPointer = { x: e.clientX, y: e.clientY });
    window.addEventListener('dragover', track);
    window.addEventListener('pointermove', track);

    (async () => {
      await Promise.all([commands.loadOverrides(), settings.load()]).catch(() => {});
      await session.load().catch(() => {});
      ready = true;
      await Promise.all([learn.load(), preview.init(), workspace.init(), terminals.loadShells()].map((p) => p.catch((e) => log(`Startup: ${e}`, 'stderr'))));
      session.startHotExit();

      const startup = await api.startupPaths().catch(() => [] as string[]);
      if (startup.length) {
        for (const p of startup) await workspace.openExternalPath(p);
      } else if (session.data.lastFolder && isTauri) {
        await workspace.open(session.data.lastFolder);
      }

      unsubs.push(await listen<string[]>('app://open-paths', async (paths) => {
        for (const p of paths) await workspace.openExternalPath(p);
      }));
      unsubs.push(await onFileDrop((paths) => {
        const el = document.elementFromPoint(lastPointer.x, lastPointer.y);
        if (workspace.info && el?.closest('.tree')) workspace.importExternal(paths);
        else for (const p of paths) workspace.openExternalPath(p);
      }));
      unsubs.push(await onCloseRequested(async () => {
        if (!(await editor.confirmCloseAll())) return false;
        await session.save().catch(() => {});
        await session.clearBackup().catch(() => {});
        return true;
      }));
    })();

    const persist = () => session.save().catch(() => {});
    window.addEventListener('beforeunload', persist);

    return () => {
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('dragover', track);
      window.removeEventListener('pointermove', track);
      window.removeEventListener('beforeunload', persist);
      unsubs.forEach((u) => u());
    };
  });

  const panelVisible = $derived(!layout.s.consoleCollapsed);
  const maximized = $derived(panelVisible && layout.s.panelMaximized);
</script>

<div class="studio" class:ready>
  <TitleBar />
  <div class="studio-body">
    <Sidebar />
    {#if !layout.s.leftCollapsed}
      <Splitter dir="x" onDrag={(d) => layout.resizeLeft(d)} onEnd={() => layout.save()} onDblClick={() => layout.toggle('leftCollapsed')} />
    {/if}
    <div class="center">
      {#if !maximized}
        <div class="editors"><EditorArea /></div>
      {/if}
      {#if panelVisible}
        {#if !maximized}
          <Splitter dir="y" onDrag={(d) => layout.resizeConsole(d)} onEnd={() => layout.save()} onDblClick={() => layout.toggle('panelMaximized')} />
        {/if}
        <div class="panel-wrap" style={maximized ? 'flex:1' : `height:${layout.s.consoleHeight}px`}><ConsolePanel /></div>
      {/if}
    </div>
    {#if !layout.s.rightCollapsed}
      <Splitter dir="x" onDrag={(d) => layout.resizeRight(d)} onEnd={() => layout.save()} onDblClick={() => layout.toggle('rightCollapsed')} />
    {/if}
    <PhonePreview />
  </div>
  <StatusBar />
</div>

<Overlays />
<CommandPalette />
<NewProjectDialog />

<style>
  .studio { height: 100vh; display: flex; flex-direction: column; background: var(--bg-1); color: var(--text); overflow: hidden; opacity: 0; transition: opacity .2s; }
  .studio.ready { opacity: 1; }
  .studio-body { flex: 1; display: flex; min-height: 0; }
  .center { flex: 1; display: flex; flex-direction: column; min-width: 0; min-height: 0; }
  .editors { flex: 1; display: flex; min-height: 0; }
  .panel-wrap { display: flex; flex-shrink: 0; min-height: 0; }
  .panel-wrap > :global(*) { flex: 1; min-width: 0; }

  /* Light theme: re-point the core tokens (wibro is dark-only). */
  :global(html[data-theme='light']) {
    --bg-0: #f4f5fb; --bg-1: #fbfbfe; --bg-2: #f1f2f8; --bg-3: #e8e9f3; --bg-4: #dfe1ee; --bg-5: #d3d6e7; --bg-6: #c6cae0; --bg-7: #b6bbd6;
    --text: #12142a; --text-2: #4a5684; --text-3: #8890b4; --text-4: #c0c5dc;
    --line: rgba(10, 12, 40, 0.07); --line-2: rgba(10, 12, 40, 0.12);
    --code-bg: #ffffff;
  }
</style>
