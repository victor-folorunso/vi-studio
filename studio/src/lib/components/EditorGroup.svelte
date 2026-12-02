<script lang="ts">
  /** One editor group: tab bar (preview/pinned, dirty dot, DnD, context menu), breadcrumbs, and the active tab's view. */
  import EditorPane from './EditorPane.svelte';
  import MarkdownView from './MarkdownView.svelte';
  import ImageViewer from './ImageViewer.svelte';
  import SettingsView from './SettingsView.svelte';
  import KeybindingsView from './KeybindingsView.svelte';
  import DiffView from './DiffView.svelte';
  import { editor, type Group, type Tab } from '$lib/stores/editor.svelte';
  import { workspace } from '$lib/stores/workspace.svelte';
  import { preview } from '$lib/stores/preview.svelte';
  import { contextMenu } from '$lib/stores/ui.svelte';
  import { layout } from '$lib/stores/layout.svelte';
  import { commands } from '$lib/commands.svelte';
  import { fileIcon } from '$lib/icons';
  import { documentSymbols, symbolIcon } from '$lib/editor/vi-language';
  import { clipboardWrite } from '$lib/tauri';
  import type { monaco } from '$lib/editor/monaco';

  let { group }: { group: Group } = $props();

  const active = $derived(group.tabs.find((t) => t.id === group.active) ?? null);
  const isActiveGroup = $derived(editor.activeGroup === group.id);
  const textPath = $derived(active && (active.kind === 'file' || active.kind === 'playground') ? active.path! : null);
  let dropIndex = $state<number | null>(null);

  /** Breadcrumbs: folders › file › symbols at the cursor. */
  const crumbs = $derived.by(() => {
    if (!active?.path) return { parts: [] as string[], syms: [] as monaco.languages.DocumentSymbol[] };
    const parts = active.path.split('/');
    const syms: monaco.languages.DocumentSymbol[] = [];
    if (textPath && isActiveGroup) {
      void editor.diagnostics[textPath];
      const m = editor.model(textPath);
      if (m) {
        const walk = (xs: monaco.languages.DocumentSymbol[]) => {
          for (const s of xs)
            if (s.range.startLineNumber <= editor.cursor.line && s.range.endLineNumber >= editor.cursor.line) {
              syms.push(s);
              walk(s.children ?? []);
              return;
            }
        };
        walk(documentSymbols(m));
      }
    }
    return { parts, syms };
  });

  function tabIcon(t: Tab) {
    if (t.kind === 'lesson') return { icon: 'ti-book', color: '#c084ff' };
    if (t.kind === 'settings') return { icon: 'ti-settings', color: '#7a90c8' };
    if (t.kind === 'keybindings') return { icon: 'ti-keyboard', color: '#7a90c8' };
    if (t.kind === 'markdown') return { icon: 'ti-eye', color: '#80eaff' };
    if (t.kind === 'playground') return { icon: 'ti-flask', color: '#00ff9d' };
    if (t.kind === 'diff') return { icon: 'ti-git-compare', color: '#ffb86b' };
    return fileIcon(t.title);
  }

  function tabMenu(e: MouseEvent, t: Tab) {
    const i = group.tabs.indexOf(t);
    contextMenu.show(e, [
      { label: 'Close', keybinding: 'Ctrl+W', run: () => editor.closeTab(group.id, t.id) },
      { label: 'Close Others', run: () => editor.closeMany(group.id, (x) => x.id !== t.id) },
      { label: 'Close to the Right', disabled: i === group.tabs.length - 1, run: () => editor.closeMany(group.id, (_x, j) => j > i) },
      { label: 'Close Saved', keybinding: 'Ctrl+K U', run: () => editor.closeMany(group.id, (x) => !x.path || !editor.dirty[x.path]) },
      { label: 'Close All', keybinding: 'Ctrl+K W', run: () => editor.closeMany(group.id, () => true) },
      { separator: true },
      { label: 'Copy Path', disabled: !t.path || t.kind === 'playground', run: () => t.path && workspace.copyPath(t.path) },
      { label: 'Copy Relative Path', disabled: !t.path || t.kind === 'playground', run: () => t.path && clipboardWrite(t.path) },
      { label: 'Reveal in File Explorer', disabled: !t.path || t.kind === 'playground', run: () => t.path && workspace.reveal(t.path) },
      { label: 'Reveal in Explorer View', disabled: !t.path || t.kind === 'playground', run: async () => { if (t.path) { await workspace.expandTo(t.path); workspace.select(t.path); layout.showView('explorer'); } } },
      { separator: true },
      { label: t.preview ? 'Keep Open' : 'Pinned', disabled: !t.preview, run: () => editor.pin(t) },
      { label: 'Split Right', keybinding: 'Ctrl+\\', run: () => { editor.activate(group.id, t.id); editor.split(); } },
      ...(t.path?.endsWith('.md') && t.kind === 'file' ? [{ label: 'Open Preview', keybinding: 'Ctrl+Shift+V', run: () => editor.openMarkdownPreview(t.path) }] : []),
    ]);
  }

  function dragStart(e: DragEvent, t: Tab) {
    e.dataTransfer?.setData('application/x-vi-tab', JSON.stringify({ group: group.id, tab: t.id }));
    if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move';
  }
  function dragOver(e: DragEvent, i: number) {
    if (!e.dataTransfer?.types.includes('application/x-vi-tab')) return;
    e.preventDefault();
    dropIndex = i;
  }
  function drop(e: DragEvent) {
    const raw = e.dataTransfer?.getData('application/x-vi-tab');
    const i = dropIndex ?? group.tabs.length;
    dropIndex = null;
    if (!raw) return;
    e.preventDefault();
    const { group: from, tab } = JSON.parse(raw);
    editor.moveTab(from, tab, group.id, i);
  }
</script>

<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<div class="group" class:focused={isActiveGroup && editor.groups.length > 1} role="group" onmousedown={() => (editor.activeGroup = group.id)}>
  <div class="tabs-row" ondragover={(e) => dragOver(e, group.tabs.length)} ondrop={drop} ondragleave={() => (dropIndex = null)} role="presentation">
    <div class="tabbar" role="tablist">
      {#each group.tabs as t, i (t.id)}
        {@const ic = tabIcon(t)}
        <div
          class="tab"
          class:active={group.active === t.id}
          class:preview-tab={t.preview}
          class:drop-before={dropIndex === i}
          role="tab"
          tabindex="0"
          aria-selected={group.active === t.id}
          title={t.path ?? t.title}
          draggable="true"
          onclick={() => editor.activate(group.id, t.id)}
          ondblclick={() => editor.pin(t)}
          onauxclick={(e) => e.button === 1 && editor.closeTab(group.id, t.id)}
          oncontextmenu={(e) => tabMenu(e, t)}
          ondragstart={(e) => dragStart(e, t)}
          ondragover={(e) => { e.stopPropagation(); dragOver(e, i); }}
          ondrop={(e) => { e.stopPropagation(); drop(e); }}
          onkeydown={(e) => e.key === 'Enter' && editor.activate(group.id, t.id)}
        >
          <i class="ti {ic.icon}" style="color:{ic.color};font-size:14px"></i>
          <span class="tlabel">{t.title}</span>
          {#if t.path && editor.dirty[t.path]}<span class="dirty"></span>{/if}
          <button class="tclose" aria-label="Close {t.title}" onclick={(e) => { e.stopPropagation(); editor.closeTab(group.id, t.id); }}><i class="ti ti-x"></i></button>
        </div>
      {/each}
    </div>
    <div class="gactions">
      {#if active?.kind === 'file' && active.path?.endsWith('.md')}
        <button class="ib" title="Open Preview to the Side (Ctrl+K V)" aria-label="Markdown preview" onclick={() => editor.openMarkdownPreview(active.path, true)}><i class="ti ti-eye"></i></button>
      {/if}
      <button class="ib" title="Split Editor Right (Ctrl+\)" aria-label="Split editor" onclick={() => { editor.activeGroup = group.id; editor.split(); }}><i class="ti ti-layout-columns"></i></button>
      {#if editor.groups.length > 1}
        <button class="ib" title="Close Group" aria-label="Close group" onclick={() => editor.closeMany(group.id, () => true)}><i class="ti ti-x"></i></button>
      {/if}
    </div>
  </div>

  {#if active?.path && (active.kind === 'file' || active.kind === 'image' || active.kind === 'binary')}
    <nav class="crumbs" aria-label="Breadcrumbs">
      {#each crumbs.parts as p, i (i)}
        {#if i > 0}<i class="ti ti-chevron-right sep"></i>{/if}
        <span class:file={i === crumbs.parts.length - 1}>{p}</span>
      {/each}
      {#each crumbs.syms as s (s.name + s.range.startLineNumber)}
        <i class="ti ti-chevron-right sep"></i>
        <button class="sym" onclick={() => textPath && editor.reveal(textPath, s.selectionRange.startLineNumber, s.selectionRange.startColumn, s.selectionRange.endColumn)}>
          <i class="ti {symbolIcon(s.kind)}"></i>{s.name}
        </button>
      {/each}
    </nav>
  {/if}

  {#if active?.kind === 'playground' && editor.playgroundNoMain}
    <div class="hint"><i class="ti ti-info-circle"></i>Nothing to run yet: add a container with children, a <code>main</code> container, or a <code>main name():</code> function.
      <button class="btn" onclick={() => editor.saveAs()}>Save As…</button></div>
  {:else if active?.kind === 'playground' && preview.consoleScript}
    <div class="hint ok"><i class="ti ti-terminal-2"></i>Playground: this snippet is a console program. Its output shows on the phone.
      <button class="btn" onclick={() => editor.saveAs()}>Save As…</button></div>
  {:else if active?.kind === 'playground'}
    <div class="hint ok"><i class="ti ti-flask"></i>Playground: {preview.running ? 'this snippet runs in the phone preview.' : 'start the preview (F5) to run it on the phone.'}
      <button class="btn" onclick={() => editor.saveAs()}>Save As…</button></div>
  {/if}

  <div class="content">
    {#if textPath}
      <EditorPane groupId={group.id} path={textPath} />
    {:else if active?.kind === 'lesson'}
      <MarkdownView lessonId={active.lessonId} />
    {:else if active?.kind === 'markdown'}
      <MarkdownView path={active.path} />
    {:else if active?.kind === 'image' && active.path}
      <ImageViewer path={active.path} />
    {:else if active?.kind === 'binary' && active.path}
      <div class="empty abs">
        <i class="ti ti-file-alert big"></i>
        <h3>The file is not displayed in the text editor</h3>
        <p>It is either binary or larger than 5 MB.</p>
        <button class="btn" onclick={() => active.path && editor.openExternal(active.path)}>Open Anyway</button>
      </div>
    {:else if active?.kind === 'settings'}
      <SettingsView />
    {:else if active?.kind === 'keybindings'}
      <KeybindingsView />
    {:else if active?.kind === 'diff' && active.diff}
      {#key active.id}<DiffView spec={active.diff} />{/key}
    {:else}
      <div class="empty abs watermark">
        <div class="logo">vi</div>
        <div class="shortcuts">
          <span>Show All Commands</span><kbd>Ctrl+Shift+P</kbd>
          <span>Go to File</span><kbd>Ctrl+P</kbd>
          <span>Find in Files</span><kbd>Ctrl+Shift+F</kbd>
          <span>Start Preview</span><kbd>F5</kbd>
          <span>Toggle Terminal</span><kbd>Ctrl+`</kbd>
          <span>Learn Vi</span><button class="link" onclick={() => commands.run('help.learn')}>Open lessons</button>
        </div>
      </div>
    {/if}
  </div>
</div>

<style>
  .group { flex: 1; min-width: 160px; display: flex; flex-direction: column; min-height: 0; background: var(--code-bg); position: relative; }
  .group.focused::after { content: ''; position: absolute; top: 0; left: 0; right: 0; height: 1px; background: var(--ai); pointer-events: none; }
  .tabs-row { height: 35px; flex-shrink: 0; display: flex; align-items: stretch; background: var(--bg-0); border-bottom: 1px solid var(--line-2); }
  .tabbar { padding-left: 4px; }
  .tab { cursor: pointer; }
  .tab.preview-tab .tlabel { font-style: italic; }
  .tab.drop-before { box-shadow: inset 2px 0 0 var(--ai-bright); }
  .gactions { display: flex; align-items: center; gap: 2px; padding: 0 6px; }
  .crumbs { height: 22px; flex-shrink: 0; display: flex; align-items: center; gap: 3px; padding: 0 12px; font-size: 11.5px; color: var(--text-3); overflow: hidden; white-space: nowrap; }
  .crumbs .sep { font-size: 10px; opacity: .6; }
  .crumbs .file { color: var(--text-2); }
  .crumbs .sym { display: inline-flex; align-items: center; gap: 3px; background: none; border: none; color: var(--text-2); font-size: 11.5px; padding: 0 2px; border-radius: 3px; }
  .crumbs .sym:hover { background: var(--bg-3); color: var(--text); }
  .crumbs .sym i { color: var(--blue-bright); font-size: 12px; }
  .hint { display: flex; align-items: center; gap: 8px; padding: 6px 12px; font-size: 12px; background: rgba(255,230,0,0.08); border-bottom: 1px solid rgba(255,230,0,0.18); color: #ffe9a3; }
  .hint.ok { background: rgba(0,255,157,0.06); border-bottom-color: rgba(0,255,157,0.15); color: #b8ffe0; }
  .hint .btn { margin-left: auto; height: 22px; font-size: 11px; }
  .content { flex: 1; position: relative; min-height: 0; }
  .abs { position: absolute; inset: 0; }
  .watermark { gap: 26px; }
  .logo { font-family: var(--mono); font-size: 88px; font-weight: 700; letter-spacing: .1em; color: var(--bg-5); text-shadow: 0 0 40px rgba(168,85,247,0.1); user-select: none; }
  .shortcuts { display: grid; grid-template-columns: auto auto; gap: 8px 18px; align-items: center; font-size: 12px; color: var(--text-3); }
  .shortcuts span { text-align: right; }
  .shortcuts kbd, .shortcuts .link { justify-self: start; }
  .link { background: none; border: none; color: var(--ai-bright); font-size: 12px; text-decoration: underline; padding: 0; }
</style>
