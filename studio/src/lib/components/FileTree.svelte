<script lang="ts">
  /** Explorer tree (VS Code behaviour): lazy folders, keyboard, inline create/rename, multi-select, DnD, context menu, type-to-filter. */
  import { workspace, parentOf, joinPath, baseName } from '$lib/stores/workspace.svelte';
  import { editor } from '$lib/stores/editor.svelte';
  import { contextMenu, type MenuItem } from '$lib/stores/ui.svelte';
  import { layout } from '$lib/stores/layout.svelte';
  import { terminals } from '$lib/stores/terminal.svelte';
  import { commands } from '$lib/commands.svelte';
  import { fileIcon } from '$lib/icons';
  import type { DirEntry } from '$lib/tauri';
  import { tick } from 'svelte';

  interface Row {
    entry: DirEntry;
    depth: number;
  }

  let treeEl: HTMLDivElement | undefined = $state();
  let editInput: HTMLInputElement | undefined = $state();
  let dropTarget = $state<string | null>(null);
  let filterTimer: ReturnType<typeof setTimeout> | undefined;

  const rows = $derived.by(() => {
    const out: Row[] = [];
    const walk = (dir: string, depth: number) => {
      for (const e of workspace.dirs[dir] ?? []) {
        out.push({ entry: e, depth });
        if (e.is_dir && workspace.expanded[e.path]) walk(e.path, depth + 1);
      }
    };
    walk('', 0);
    return out;
  });
  const visible = $derived(rows.map((r) => r.entry.path));

  /** Problem counts per file and folder (folders aggregate their children). */
  const problems = $derived.by(() => {
    const m: Record<string, { e: number; w: number }> = {};
    for (const [path, diags] of Object.entries(editor.diagnostics)) {
      const e = diags.filter((d) => d.severity === 'error').length;
      const w = diags.filter((d) => d.severity === 'warning').length;
      if (!e && !w) continue;
      let p: string | null = path;
      while (p !== null) {
        m[p] = { e: (m[p]?.e ?? 0) + e, w: (m[p]?.w ?? 0) + w };
        p = p ? parentOf(p) : null;
        if (p === '') break;
      }
    }
    return m;
  });

  const dirtyDirs = $derived.by(() => {
    const s = new Set<string>();
    for (const [p, d] of Object.entries(editor.dirty)) if (d) {
      let q = parentOf(p);
      while (q) { s.add(q); q = parentOf(q); }
    }
    return s;
  });

  $effect(() => {
    if (workspace.edit) tick().then(() => {
      editInput?.focus();
      const v = workspace.edit?.value ?? '';
      const dot = v.lastIndexOf('.');
      editInput?.setSelectionRange(0, workspace.edit?.mode === 'rename' && dot > 0 ? dot : v.length);
    });
  });

  function click(e: MouseEvent, entry: DirEntry) {
    workspace.select(entry.path, e, visible);
    if (e.ctrlKey || e.shiftKey || e.metaKey) return;
    if (entry.is_dir) workspace.toggle(entry.path);
    else editor.openFile(entry.path, { pinned: false });
  }

  function dblclick(entry: DirEntry) {
    if (!entry.is_dir) editor.openFile(entry.path, { pinned: true });
  }

  function keydown(e: KeyboardEvent) {
    if (workspace.edit) return;
    const cur = workspace.focused;
    const i = cur ? visible.indexOf(cur) : -1;
    const entry = rows[i]?.entry;
    const go = (j: number) => {
      const p = visible[Math.max(0, Math.min(visible.length - 1, j))];
      if (p) {
        workspace.select(p, e.shiftKey ? { shiftKey: true } : undefined, visible);
        tick().then(() => treeEl?.querySelector(`[data-path="${CSS.escape(p)}"]`)?.scrollIntoView({ block: 'nearest' }));
      }
    };
    const k = e.key;
    let handled = true;
    if (k === 'ArrowDown') go(i + 1);
    else if (k === 'ArrowUp') go(i - 1);
    else if (k === 'Home') go(0);
    else if (k === 'End') go(visible.length - 1);
    else if (k === 'ArrowRight' && entry?.is_dir) {
      if (!workspace.expanded[entry.path]) workspace.toggle(entry.path, true);
      else go(i + 1);
    } else if (k === 'ArrowLeft' && entry) {
      if (entry.is_dir && workspace.expanded[entry.path]) workspace.toggle(entry.path, false);
      else if (parentOf(entry.path)) go(visible.indexOf(parentOf(entry.path)));
    } else if (k === 'Enter' && entry) {
      if (entry.is_dir) workspace.toggle(entry.path);
      else editor.openFile(entry.path, { pinned: true });
    } else if (k === ' ' && entry && !entry.is_dir) editor.openFile(entry.path, { pinned: false });
    else if (k === 'F2') workspace.startRename();
    else if (k === 'Delete') workspace.remove(workspace.selection, e.shiftKey);
    else if (e.ctrlKey && k.toLowerCase() === 'c') workspace.copy();
    else if (e.ctrlKey && k.toLowerCase() === 'x') workspace.cut();
    else if (e.ctrlKey && k.toLowerCase() === 'v') workspace.paste();
    else if (e.ctrlKey && k.toLowerCase() === 'a') workspace.selection = [...visible];
    else if (k === 'Escape') {
      if (workspace.filter) workspace.filter = '';
      else workspace.selection = [];
    } else if (k.length === 1 && !e.ctrlKey && !e.altKey && !e.metaKey && /\S/.test(k)) {
      // Type to filter: jump to the first match and highlight matches.
      workspace.filter += k.toLowerCase();
      clearTimeout(filterTimer);
      filterTimer = setTimeout(() => (workspace.filter = ''), 1500);
      const j = rows.findIndex((r) => r.entry.name.toLowerCase().includes(workspace.filter));
      if (j >= 0) go(j);
    } else handled = false;
    if (handled) {
      e.preventDefault();
      e.stopPropagation();
    }
  }

  function editKey(e: KeyboardEvent) {
    e.stopPropagation();
    if (e.key === 'Enter') {
      e.preventDefault();
      workspace.commitEdit();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      workspace.cancelEdit();
      treeEl?.focus();
    }
  }

  function menu(e: MouseEvent, entry: DirEntry | null) {
    if (entry && !workspace.selection.includes(entry.path)) workspace.select(entry.path);
    if (!entry) workspace.focused = null;
    const p = entry?.path ?? '';
    const dir = entry ? (entry.is_dir ? entry.path : parentOf(entry.path)) : '';
    const multi = workspace.selection.length > 1;
    const items: MenuItem[] = [
      { label: 'New File…', icon: 'ti-file-plus', run: () => workspace.startCreate(false, dir) },
      { label: 'New Folder…', icon: 'ti-folder-plus', run: () => workspace.startCreate(true, dir) },
      { separator: true },
      ...(entry && !entry.is_dir ? [{ label: 'Open to the Side', icon: 'ti-layout-columns', keybinding: 'Ctrl+Enter', run: () => editor.openToSide(p) } as MenuItem] : []),
      { label: 'Reveal in File Explorer', icon: 'ti-folder-search', keybinding: 'Shift+Alt+R', run: () => workspace.reveal(p) },
      { label: 'Open in Integrated Terminal', icon: 'ti-terminal-2', run: () => { terminals.create(undefined, dir); layout.showPanel('terminal'); } },
      { label: 'Find in Folder…', icon: 'ti-search', run: () => { searchFolder = dir; layout.showView('search'); window.dispatchEvent(new CustomEvent('vi-search-folder', { detail: dir })); } },
      { separator: true },
      { label: 'Cut', icon: 'ti-cut', keybinding: 'Ctrl+X', disabled: !entry, run: () => workspace.cut() },
      { label: 'Copy', icon: 'ti-copy', keybinding: 'Ctrl+C', disabled: !entry, run: () => workspace.copy() },
      { label: 'Paste', icon: 'ti-clipboard', keybinding: 'Ctrl+V', disabled: !workspace.clipboard, run: () => workspace.paste(dir) },
      { label: 'Duplicate', icon: 'ti-copy-plus', disabled: !entry || multi, run: () => workspace.duplicate(p) },
      { separator: true },
      { label: 'Copy Path', icon: 'ti-link', keybinding: 'Shift+Alt+C', run: () => workspace.copyPath(p) },
      { label: 'Copy Relative Path', icon: 'ti-link', run: () => workspace.copyPath(p, true) },
      { separator: true },
      { label: 'Rename…', icon: 'ti-pencil', keybinding: 'F2', disabled: !entry || multi, run: () => workspace.startRename(p) },
      { label: 'Delete', icon: 'ti-trash', keybinding: 'Delete', danger: true, disabled: !entry, run: () => workspace.remove(workspace.selection) },
      { label: 'Delete Permanently', icon: 'ti-trash-x', keybinding: 'Shift+Delete', danger: true, disabled: !entry, run: () => workspace.remove(workspace.selection, true) },
    ];
    contextMenu.show(e, items);
  }
  let searchFolder = '';

  // ── Drag and drop (internal move/copy) ──
  // Pointer-based, not HTML5 drag and drop: the desktop window takes HTML5 drags for files
  // dropped in from the OS, so those events never reach the page there. Ctrl copies; Esc cancels.
  let pressed: { entry: DirEntry; x: number; y: number } | null = null;
  let drag = $state<{ paths: string[]; x: number; y: number; copy: boolean } | null>(null);
  let suppressClick = false;
  let expandTimer: ReturnType<typeof setTimeout> | undefined;
  let expandFor: string | null = null;

  function pointerDown(e: PointerEvent, entry: DirEntry) {
    if (e.button !== 0 || workspace.edit) return;
    pressed = { entry, x: e.clientX, y: e.clientY };
  }
  /** Folder under the pointer ('' = project root), or null outside the tree. */
  function targetAt(x: number, y: number): string | null {
    const el = document.elementFromPoint(x, y);
    if (!el || !treeEl?.contains(el)) return null;
    const row = el.closest<HTMLElement>('[data-path]');
    if (!row) return '';
    const p = row.dataset.path ?? '';
    return workspace.isDir(p) ? p : parentOf(p);
  }
  function canDrop(paths: string[], dest: string, copy: boolean) {
    return paths.filter((p) => !(dest === p || dest.startsWith(p + '/')) && (copy || parentOf(p) !== dest));
  }
  function pointerMove(e: PointerEvent) {
    if (!pressed) return;
    if (!drag) {
      if (Math.hypot(e.clientX - pressed.x, e.clientY - pressed.y) < 5) return;
      if (!workspace.selection.includes(pressed.entry.path)) workspace.select(pressed.entry.path);
      drag = { paths: [...workspace.selection], x: e.clientX, y: e.clientY, copy: e.ctrlKey };
    }
    drag.x = e.clientX;
    drag.y = e.clientY;
    drag.copy = e.ctrlKey;
    const t = targetAt(e.clientX, e.clientY);
    dropTarget = t !== null && canDrop(drag.paths, t, drag.copy).length ? t : null;
    // hovering a closed folder opens it
    if (t && t !== expandFor) {
      clearTimeout(expandTimer);
      expandFor = t;
      expandTimer = setTimeout(() => { if (drag && workspace.isDir(t) && !workspace.expanded[t]) workspace.toggle(t); }, 700);
    }
    // scroll near the edges
    if (treeEl) {
      const r = treeEl.getBoundingClientRect();
      if (e.clientY < r.top + 24) treeEl.scrollTop -= 12;
      else if (e.clientY > r.bottom - 24) treeEl.scrollTop += 12;
    }
  }
  function endDrag(e: PointerEvent | null) {
    clearTimeout(expandTimer);
    expandFor = null;
    const d = drag;
    const dest = dropTarget;
    pressed = null;
    drag = null;
    dropTarget = null;
    if (!d || !e) return;
    suppressClick = true;
    setTimeout(() => (suppressClick = false), 0);
    if (dest === null) return;
    const paths = canDrop(d.paths, dest, e.ctrlKey);
    if (paths.length) workspace.transfer(paths, dest, e.ctrlKey);
  }
  const dragLabel = $derived(drag ? (drag.paths.length === 1 ? baseName(drag.paths[0]) : `${drag.paths.length} items`) : '');

  function highlight(name: string) {
    const f = workspace.filter;
    if (!f) return null;
    const i = name.toLowerCase().indexOf(f);
    return i < 0 ? null : [name.slice(0, i), name.slice(i, i + f.length), name.slice(i + f.length)];
  }
</script>

<svelte:window
  onpointermove={pointerMove}
  onpointerup={(e) => endDrag(e)}
  onkeydown={(e) => { if (drag && e.key === 'Escape') { e.preventDefault(); endDrag(null); } }}
  onblur={() => endDrag(null)}
/>

{#if drag}
  <div class="drag-ghost" style="left:{drag.x + 14}px;top:{drag.y + 10}px">
    <i class="ti {drag.copy ? 'ti-copy' : 'ti-arrow-move-right'}"></i>{dragLabel}{#if dropTarget !== null}<span class="to"> → {dropTarget || workspace.info?.name || 'project'}</span>{/if}
  </div>
{/if}

{#snippet editRow(depth: number, isDir: boolean)}
  <div class="row editing" style="padding-left:{8 + depth * 12}px">
    <i class="ti {isDir ? 'ti-folder' : 'ti-file'} ficon"></i>
    {#if workspace.edit}
      <input
        class="edit-input"
        class:invalid={workspace.edit.error}
        bind:this={editInput}
        bind:value={workspace.edit.value}
        oninput={() => workspace.edit && (workspace.edit.error = workspace.validate(workspace.edit.value))}
        onkeydown={editKey}
        onblur={() => (workspace.edit?.value.trim() && !workspace.edit.error ? workspace.commitEdit() : workspace.cancelEdit())}
        spellcheck="false"
        aria-label="Name"
      />
      {#if workspace.edit.error}<div class="edit-error">{workspace.edit.error}</div>{/if}
    {/if}
  </div>
{/snippet}

<div
  class="tree"
  class:drop-root={dropTarget === ''}
  role="tree"
  aria-label="Files"
  aria-multiselectable="true"
  tabindex="0"
  bind:this={treeEl}
  onkeydown={keydown}
  oncontextmenu={(e) => menu(e, null)}
>
  {#if workspace.edit?.mode === 'create' && workspace.edit.parent === ''}
    {@render editRow(0, workspace.edit.isDir)}
  {/if}
  {#each rows as { entry, depth } (entry.path)}
    {#if workspace.edit?.mode === 'rename' && workspace.edit.path === entry.path}
      {@render editRow(depth, entry.is_dir)}
    {:else}
      {@const ic = fileIcon(entry.name, entry.is_dir, workspace.expanded[entry.path])}
      {@const pr = problems[entry.path]}
      {@const hl = highlight(entry.name)}
      <div
        class="row"
        class:selected={workspace.selection.includes(entry.path)}
        class:focused={workspace.focused === entry.path}
        class:active={editor.activePath === entry.path}
        class:cut={workspace.clipboard?.cut && workspace.clipboard.paths.includes(entry.path)}
        class:drop={entry.is_dir && dropTarget === entry.path}
        class:err={pr?.e}
        class:warn={!pr?.e && pr?.w}
        style="padding-left:{8 + depth * 12}px"
        role="treeitem"
        aria-selected={workspace.selection.includes(entry.path)}
        aria-expanded={entry.is_dir ? !!workspace.expanded[entry.path] : undefined}
        aria-level={depth + 1}
        tabindex="-1"
        data-path={entry.path}
        onpointerdown={(e) => pointerDown(e, entry)}
        onclick={(e) => { if (!suppressClick) click(e, entry); }}
        ondblclick={() => dblclick(entry)}
        oncontextmenu={(e) => menu(e, entry)}
        onkeydown={() => {}}
      >
        {#each Array(depth) as _, g (g)}<span class="guide" style="left:{14 + g * 12}px"></span>{/each}
        <i class="ti {entry.is_dir ? (workspace.expanded[entry.path] ? 'ti-chevron-down' : 'ti-chevron-right') : ''} chev"></i>
        <i class="ti {ic.icon} ficon" style="color:{ic.color}"></i>
        <span class="name">{#if hl}{hl[0]}<mark>{hl[1]}</mark>{hl[2]}{:else}{entry.name}{/if}</span>
        {#if !entry.is_dir && editor.dirty[entry.path]}<span class="dirty" title="Unsaved changes"></span>{/if}
        {#if entry.is_dir && dirtyDirs.has(entry.path)}<span class="dirty small"></span>{/if}
        {#if pr}<span class="count">{pr.e || pr.w}</span>{/if}
      </div>
      {#if entry.is_dir && workspace.expanded[entry.path] && workspace.edit?.mode === 'create' && workspace.edit.parent === entry.path}
        {@render editRow(depth + 1, workspace.edit.isDir)}
      {/if}
    {/if}
  {/each}
  {#if workspace.dirs[''] && !workspace.dirs[''].length && !workspace.edit}
    <div class="empty-tree">This folder is empty. <button class="link" onclick={() => commands.run('file.newFile')}>Create a file</button></div>
  {/if}
</div>

<style>
  .tree { flex: 1; overflow: auto; padding: 2px 0 20px; outline: none; font-size: 12.5px; min-height: 60px; }
  .tree:focus-visible { box-shadow: inset 0 0 0 1px var(--ai-edge); }
  .tree.drop-root { background: rgba(168,85,247,0.06); }
  .drag-ghost {
    position: fixed; z-index: 1000; pointer-events: none; display: flex; align-items: center; gap: 6px;
    padding: 3px 9px; border-radius: 6px; font-size: 12px; white-space: nowrap;
    background: var(--bg-3); color: var(--text); border: 1px solid var(--ai-edge);
    box-shadow: 0 6px 18px rgba(0,0,0,0.35);
  }
  .drag-ghost .to { color: var(--text-3); }
  .row { position: relative; height: 22px; display: flex; align-items: center; gap: 4px; padding-right: 8px; color: var(--text-2); white-space: nowrap; user-select: none; }
  .row:hover { background: rgba(255,255,255,0.025); color: var(--text); }
  .row.active { color: var(--text); }
  .row.selected { background: rgba(124,58,237,0.18); color: var(--text); }
  .tree:focus .row.focused { box-shadow: inset 0 0 0 1px var(--ai-edge); }
  .row.cut { opacity: .5; }
  .row.drop { background: rgba(168,85,247,0.15); box-shadow: inset 0 0 0 1px var(--ai-edge); }
  .row.err .name { color: #ff7a93; }
  .row.warn .name { color: #ffe680; }
  .guide { position: absolute; top: 0; bottom: 0; width: 1px; background: var(--line); }
  .chev { width: 14px; font-size: 12px; color: var(--text-3); flex-shrink: 0; }
  .ficon { font-size: 15px; flex-shrink: 0; width: 16px; }
  .name { overflow: hidden; text-overflow: ellipsis; flex: 1; min-width: 0; }
  mark { background: rgba(255,230,0,0.25); color: var(--text); border-radius: 2px; }
  .dirty { width: 7px; height: 7px; border-radius: 50%; background: var(--ai-bright); flex-shrink: 0; }
  .dirty.small { width: 5px; height: 5px; opacity: .7; }
  .count { font-size: 10px; font-family: var(--mono); min-width: 16px; text-align: center; border-radius: 8px; padding: 0 4px; background: var(--bg-4); }
  .row.err .count { color: #ff7a93; }
  .row.warn .count { color: #ffe680; }
  .row.editing { height: auto; min-height: 24px; flex-wrap: wrap; padding-top: 1px; padding-bottom: 1px; }
  .edit-input { flex: 1; min-width: 0; height: 20px; background: var(--bg-0); border: 1px solid var(--ai); color: var(--text); font-size: 12.5px; padding: 0 4px; outline: none; border-radius: 2px; }
  .edit-input.invalid { border-color: var(--red); }
  .edit-error { width: 100%; margin-left: 20px; padding: 4px 6px; font-size: 11px; background: #3a0d18; border: 1px solid var(--red); color: #ffc2cf; border-radius: 3px; white-space: normal; }
  .empty-tree { padding: 14px; color: var(--text-3); font-size: 12px; }
  .link { background: none; border: none; color: var(--ai-bright); font-size: 12px; text-decoration: underline; }
</style>
