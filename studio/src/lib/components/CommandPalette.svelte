<script lang="ts">
  /**
   * Quick Open (Ctrl+P) and Command Palette (Ctrl+Shift+P) in one box:
   *   (none) fuzzy files, recent first · '>' commands · ':' line · '@' symbol in the active file.
   * Fixed modes: recent folders/files, shell picker, language picker.
   */
  import { palette } from '$lib/stores/ui.svelte';
  import { commands } from '$lib/commands.svelte';
  import { workspace } from '$lib/stores/workspace.svelte';
  import { editor } from '$lib/stores/editor.svelte';
  import { settings } from '$lib/stores/settings.svelte';
  import { terminals } from '$lib/stores/terminal.svelte';
  import { layout } from '$lib/stores/layout.svelte';
  import { documentSymbols, symbolIcon } from '$lib/editor/vi-language';
  import { monaco } from '$lib/editor/monaco';
  import { fileIcon } from '$lib/icons';
  import { tick } from 'svelte';

  interface Item {
    label: string;
    detail?: string;
    icon?: string;
    color?: string;
    key?: string;
    hl?: number[];
    run: () => void;
  }

  let input: HTMLInputElement | undefined = $state();
  let listEl: HTMLDivElement | undefined = $state();
  let sel = $state(0);
  let files = $state<string[]>([]);
  const recentOpened: string[] = [];

  $effect(() => {
    if (palette.open) {
      sel = 0;
      workspace.allFiles().then((f) => (files = f));
      tick().then(() => {
        input?.focus();
        const q = palette.query;
        input?.setSelectionRange(q.length, q.length);
      });
    }
  });

  /** Subsequence fuzzy match → score (higher better) and matched indexes. */
  function fuzzy(q: string, s: string): { score: number; hl: number[] } | null {
    if (!q) return { score: 0, hl: [] };
    const ql = q.toLowerCase();
    const sl = s.toLowerCase();
    const hl: number[] = [];
    let score = 0;
    let j = 0;
    let prev = -2;
    for (let i = 0; i < sl.length && j < ql.length; i++) {
      if (sl[i] === ql[j]) {
        hl.push(i);
        score += prev === i - 1 ? 5 : 1;
        if (i === 0 || '/_-. '.includes(sl[i - 1])) score += 3;
        prev = i;
        j++;
      }
    }
    if (j < ql.length) return null;
    const base = sl.slice(sl.lastIndexOf('/') + 1);
    if (base.startsWith(ql)) score += 10;
    return { score: score - s.length * 0.01, hl };
  }

  const mode = $derived(palette.fixed ?? (palette.query.startsWith('>') ? 'commands' : palette.query.startsWith(':') ? 'line' : palette.query.startsWith('@') ? 'symbol' : 'files'));
  const q = $derived(palette.fixed ? palette.query : mode === 'files' ? palette.query : palette.query.slice(1).trim());

  const items = $derived.by((): Item[] => {
    if (mode === 'commands') {
      const list = commands.all.filter((c) => !c.hidden);
      const scored = list
        .map((c) => ({ c, m: fuzzy(q, `${c.category ? c.category + ': ' : ''}${c.title}`) }))
        .filter((x) => x.m)
        .sort((a, b) => {
          const ra = commands.recent.indexOf(a.c.id);
          const rb = commands.recent.indexOf(b.c.id);
          if (!q && (ra >= 0 || rb >= 0)) return (ra < 0 ? 99 : ra) - (rb < 0 ? 99 : rb);
          return b.m!.score - a.m!.score;
        });
      return scored.map(({ c, m }) => ({
        label: `${c.category ? c.category + ': ' : ''}${c.title}`,
        detail: commands.recent.includes(c.id) && !q ? 'recently used' : undefined,
        key: commands.keybindingOf(c.id),
        hl: m!.hl,
        run: () => commands.run(c.id),
      }));
    }
    if (mode === 'line') {
      const n = parseInt(q, 10);
      const p = editor.activePath;
      const total = p ? (editor.model(p)?.getLineCount() ?? 0) : 0;
      if (!p) return [{ label: 'Open a text editor first to go to a line.', run: () => {} }];
      return [{ label: isNaN(n) ? `Current line: ${editor.cursor.line}. Type a line number between 1 and ${total}.` : `Go to line ${Math.min(n, total)}`, run: () => !isNaN(n) && editor.reveal(p, Math.max(1, Math.min(n, total)), 1) }];
    }
    if (mode === 'symbol') {
      const p = editor.activePath;
      const m = p ? editor.model(p) : null;
      if (!p || !m) return [{ label: 'Open a .vi file to go to its symbols.', run: () => {} }];
      const flat: monaco.languages.DocumentSymbol[] = [];
      const walk = (xs: monaco.languages.DocumentSymbol[]) => xs.forEach((s) => { flat.push(s); walk(s.children ?? []); });
      walk(documentSymbols(m));
      return flat
        .map((s) => ({ s, m: fuzzy(q, s.name) }))
        .filter((x) => x.m)
        .sort((a, b) => (q ? b.m!.score - a.m!.score : a.s.range.startLineNumber - b.s.range.startLineNumber))
        .map(({ s, m: mm }) => ({ label: s.name, detail: `${s.detail} · line ${s.range.startLineNumber}`, icon: symbolIcon(s.kind), color: '#00d4ff', hl: mm!.hl, run: () => editor.reveal(p, s.selectionRange.startLineNumber, s.selectionRange.startColumn) }));
    }
    if (mode === 'recent') {
      const out: Item[] = workspace.recent.map((r) => ({ label: r.name, detail: r.path, icon: 'ti-folder', color: '#7a90c8', run: () => workspace.open(r.path) }));
      for (const f of workspace.recentFiles) out.push({ label: f.slice(f.replace(/\\/g, '/').lastIndexOf('/') + 1), detail: f, icon: 'ti-file', color: '#7a90c8', run: () => workspace.openExternalPath(f) });
      return out.filter((i) => !q || fuzzy(q, `${i.label} ${i.detail}`));
    }
    if (mode === 'shell') {
      return terminals.shells.map((s) => ({ label: s.label, detail: settings.get('terminal.shell') === s.id ? 'current default' : '', icon: 'ti-terminal-2', run: () => { settings.set('terminal.shell', s.id); terminals.create(s.id); layout.showPanel('terminal'); } }));
    }
    if (mode === 'language') {
      return monaco.languages.getLanguages().filter((l) => !q || fuzzy(q, l.id)).map((l) => ({ label: l.aliases?.[0] ?? l.id, detail: l.id, run: () => editor.setLanguage(l.id) }));
    }
    // files
    const [fq, lineStr] = q.split(':');
    const line = lineStr ? parseInt(lineStr, 10) : undefined;
    const ranked = files
      .map((f) => ({ f, m: fuzzy(fq, f) }))
      .filter((x) => x.m)
      .sort((a, b) => {
        const ra = recentOpened.indexOf(a.f);
        const rb = recentOpened.indexOf(b.f);
        if (!fq) return (ra < 0 ? 999 : ra) - (rb < 0 ? 999 : rb) || a.f.localeCompare(b.f);
        return b.m!.score - a.m!.score;
      })
      .slice(0, 200);
    const out: Item[] = ranked.map(({ f, m }) => {
      const ic = fileIcon(f.slice(f.lastIndexOf('/') + 1));
      const base = f.slice(f.lastIndexOf('/') + 1);
      const off = f.length - base.length;
      return {
        label: base,
        detail: f.includes('/') ? f.slice(0, f.lastIndexOf('/')) : '',
        icon: ic.icon,
        color: ic.color,
        hl: m!.hl.filter((i) => i >= off).map((i) => i - off),
        run: () => {
          recentOpened.unshift(f);
          editor.openFile(f, { pinned: true, line: line && !isNaN(line) ? line : undefined });
        },
      };
    });
    if (!workspace.info) out.unshift({ label: 'Open Folder…', icon: 'ti-folder-open', run: () => commands.run('file.openFolder') });
    return out;
  });

  $effect(() => {
    void items;
    sel = 0;
  });

  function key(e: KeyboardEvent) {
    e.stopPropagation();
    if (e.key === 'Escape') palette.close();
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      sel = (sel + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % Math.max(1, items.length);
      tick().then(() => listEl?.querySelector('.sel')?.scrollIntoView({ block: 'nearest' }));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const it = items[sel];
      palette.close();
      it?.run();
    }
  }

  function parts(label: string, hl: number[] = []) {
    return [...label].map((ch, i) => ({ ch, on: hl.includes(i) }));
  }

  const placeholder = $derived(
    { files: 'Search files by name (append :line to go to a line, > for commands, @ for symbols)', commands: 'Type a command', line: 'Go to line', symbol: 'Go to symbol', recent: 'Open recent folder or file', shell: 'Select the default terminal shell', language: 'Select language mode' }[mode],
  );
</script>

{#if palette.open}
  <div class="catcher" role="presentation" onmousedown={() => palette.close()}></div>
  <div class="palette" role="dialog" aria-label="Command palette">
    <input bind:this={input} bind:value={palette.query} onkeydown={key} {placeholder} spellcheck="false" aria-label={placeholder} aria-controls="palette-list" />
    <div class="list" id="palette-list" role="listbox" bind:this={listEl}>
      {#each items as it, i (i)}
        <button class="it" class:sel={i === sel} role="option" aria-selected={i === sel} onmouseenter={() => (sel = i)} onclick={() => { palette.close(); it.run(); }}>
          {#if it.icon}<i class="ti {it.icon}" style="color:{it.color ?? 'var(--text-2)'}"></i>{/if}
          <span class="label">{#each parts(it.label, it.hl) as p, k (k)}{#if p.on}<b>{p.ch}</b>{:else}{p.ch}{/if}{/each}</span>
          {#if it.detail}<span class="detail">{it.detail}</span>{/if}
          {#if it.key}<kbd>{it.key}</kbd>{/if}
        </button>
      {:else}
        <div class="none">No matching results</div>
      {/each}
    </div>
  </div>
{/if}

<style>
  .catcher { position: fixed; inset: 0; z-index: 800; }
  .palette {
    position: fixed; top: 44px; left: 50%; transform: translateX(-50%); z-index: 810; width: min(640px, 92vw);
    background: var(--bg-2); border: 1px solid var(--line-2); border-radius: var(--r-lg); padding: 6px;
    box-shadow: 0 20px 60px rgba(0,0,0,0.75), 0 0 0 1px rgba(168,85,247,0.1); animation: reveal-down .15s var(--ease-out-expo);
  }
  input { width: 100%; height: 30px; border-radius: var(--r-md); border: 1px solid var(--ai-edge); background: var(--bg-0); color: var(--text); padding: 0 10px; font-size: 13px; outline: none; box-shadow: 0 0 0 2px var(--ai-glow-sm); }
  .list { max-height: 50vh; overflow: auto; margin-top: 6px; }
  .it { width: 100%; display: flex; align-items: center; gap: 8px; height: 26px; padding: 0 8px; border: none; border-radius: 5px; background: none; color: var(--text); font-size: 12.5px; text-align: left; }
  .it.sel { background: var(--ai-deep); }
  .it i { font-size: 15px; width: 16px; }
  .label { white-space: nowrap; }
  .label b { color: var(--ai-bright); font-weight: 600; }
  .it.sel .label b { color: #fff; }
  .detail { color: var(--text-3); font-size: 11.5px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; flex: 1; }
  kbd { margin-left: auto; }
  .none { padding: 10px; color: var(--text-3); font-size: 12px; }
</style>
