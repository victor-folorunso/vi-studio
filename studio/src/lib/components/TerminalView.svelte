<script lang="ts">
  /** One xterm.js instance bound to a backend PTY (ConPTY). */
  import { onMount } from 'svelte';
  import { Terminal } from '@xterm/xterm';
  import { FitAddon } from '@xterm/addon-fit';
  import { WebLinksAddon } from '@xterm/addon-web-links';
  import '@xterm/xterm/css/xterm.css';
  import { terminals } from '$lib/stores/terminal.svelte';
  import { settings } from '$lib/stores/settings.svelte';
  import { openExternal } from '$lib/tauri';

  let { key, visible }: { key: number; visible: boolean } = $props();
  let host: HTMLDivElement;
  let term: Terminal | undefined;
  let fit: FitAddon | undefined;

  /** App shortcuts that must reach Studio even when the terminal has focus. */
  const PASS = [/^Ctrl\+Shift\+[PFEMUT`]$/, /^Ctrl\+[PB`J,]$/, /^Ctrl\+K$/, /^F1$/, /^Ctrl\+Tab$/];

  onMount(() => {
    const css = getComputedStyle(document.documentElement);
    const v = (n: string) => css.getPropertyValue(n).trim() || undefined;
    term = new Terminal({
      fontFamily: "'DM Mono', 'Cascadia Mono', Consolas, monospace",
      fontSize: settings.get<number>('terminal.fontSize') ?? 13,
      cursorBlink: true,
      allowProposedApi: true,
      scrollback: 5000,
      theme: {
        background: v('--bg-1') ?? '#03030e',
        foreground: v('--text') ?? '#eef4ff',
        cursor: '#c084ff',
        cursorAccent: '#03030e',
        selectionBackground: '#7c3aed66',
        black: '#12122e', red: '#ff4d6d', green: '#00e68a', yellow: '#ffd84d', blue: '#3da9ff', magenta: '#c084ff', cyan: '#00d4ff', white: '#cfd8f0',
        brightBlack: '#3a4870', brightRed: '#ff7a93', brightGreen: '#5fffbe', brightYellow: '#ffe680', brightBlue: '#80c8ff', brightMagenta: '#d4aaff', brightCyan: '#80eaff', brightWhite: '#ffffff',
      },
    });
    fit = new FitAddon();
    term.loadAddon(fit);
    term.loadAddon(new WebLinksAddon((_e, uri) => openExternal(uri)));
    term.open(host);
    term.attachCustomKeyEventHandler((e) => {
      if (e.type !== 'keydown') return true;
      const mods = [e.ctrlKey ? 'Ctrl' : '', e.shiftKey ? 'Shift' : '', e.altKey ? 'Alt' : ''].filter(Boolean);
      const k = e.code === 'Backquote' ? '`' : e.key.length === 1 ? e.key.toUpperCase() : e.key;
      const combo = [...mods, k].join('+');
      // Ctrl+C with a selection = copy; Ctrl+V = paste (VS Code behaviour).
      if (combo === 'Ctrl+C' && term?.hasSelection()) {
        navigator.clipboard.writeText(term.getSelection()).catch(() => {});
        term.clearSelection();
        return false;
      }
      if (combo === 'Ctrl+V') {
        navigator.clipboard.readText().then((t) => t && terminals.write(key, t)).catch(() => {});
        e.preventDefault();
        return false;
      }
      return !PASS.some((re) => re.test(combo));
    });
    term.onData((d) => terminals.write(key, d));
    terminals.attach(key, { write: (d) => term?.write(d), clear: () => term?.clear() });
    const ro = new ResizeObserver(() => doFit());
    ro.observe(host);
    requestAnimationFrame(() => {
      doFit();
      if (term) terminals.spawn(key, term.cols, term.rows);
    });
    return () => {
      ro.disconnect();
      terminals.detach(key);
      term?.dispose();
    };
  });

  function doFit() {
    if (!term || !fit || !host.offsetWidth || !host.offsetHeight) return;
    try {
      fit.fit();
      terminals.resize(key, term.cols, term.rows);
    } catch {
      /* not visible */
    }
  }

  $effect(() => {
    if (visible) requestAnimationFrame(() => {
      doFit();
      term?.focus();
    });
  });
  $effect(() => {
    const fs = settings.get<number>('terminal.fontSize');
    if (term && fs) {
      term.options.fontSize = fs;
      doFit();
    }
  });
</script>

<div class="xterm-host" class:hidden={!visible} bind:this={host}></div>

<style>
  .xterm-host { position: absolute; inset: 4px 0 0 10px; }
  .hidden { visibility: hidden; pointer-events: none; }
  :global(.xterm .xterm-viewport) { background: transparent !important; }
</style>
