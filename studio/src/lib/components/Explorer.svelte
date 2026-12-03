<script lang="ts">
  /** Explorer view: Open Editors, the folder tree (with header actions) and the Outline. */
  import FileTree from './FileTree.svelte';
  import Splitter from './Splitter.svelte';
  import { workspace } from '$lib/stores/workspace.svelte';
  import { editor } from '$lib/stores/editor.svelte';
  import { layout } from '$lib/stores/layout.svelte';
  import { commands } from '$lib/commands.svelte';
  import { fileIcon } from '$lib/icons';
  import { documentSymbols, symbolIcon } from '$lib/editor/vi-language';
  import type { monaco } from '$lib/editor/monaco';
  import { TEMPLATES } from '$lib/templates';
  import { isWeb } from '$lib/tauri';

  // Empty folder: "Create blank project" / start from a template.
  let showTemplates = $state(false);
  let initBusy = $state(false);
  async function initWith(id: string) {
    initBusy = true;
    await workspace.initProject(id);
    initBusy = false;
    showTemplates = false;
  }

  type Sym = monaco.languages.DocumentSymbol;

  const outline = $derived.by(() => {
    const p = editor.activePath;
    void editor.diagnostics[p ?? '']; // recompute after each compile
    const m = p ? editor.model(p) : null;
    return m ? documentSymbols(m) : [];
  });

  /** Innermost symbol containing the cursor (Outline follows the cursor). */
  const current = $derived.by(() => {
    let hit: Sym | null = null;
    const walk = (xs: Sym[]) => {
      for (const s of xs)
        if (s.range.startLineNumber <= editor.cursor.line && s.range.endLineNumber >= editor.cursor.line) {
          hit = s;
          walk(s.children ?? []);
        }
    };
    walk(outline);
    return hit as Sym | null;
  });

  const openTabs = $derived(editor.groups.flatMap((g) => g.tabs.map((t) => ({ g, t }))));
</script>

<div class="explorer">
  <!-- Open Editors -->
  <section class="sec" class:open={layout.s.openEditorsOpen}>
    <div class="sec-head">
      <button class="sec-toggle" onclick={() => { layout.s.openEditorsOpen = !layout.s.openEditorsOpen; layout.save(); }} aria-expanded={layout.s.openEditorsOpen}>
        <i class="ti {layout.s.openEditorsOpen ? 'ti-chevron-down' : 'ti-chevron-right'}"></i>Open Editors
        {#if editor.anyDirty}<span class="badge">{Object.values(editor.dirty).filter(Boolean).length}</span>{/if}
      </button>
      <button class="ib" title="Save All (Ctrl+K S)" aria-label="Save all" onclick={() => commands.run('file.saveAll')}><i class="ti ti-device-floppy"></i></button>
      <button class="ib" title="Close All" aria-label="Close all editors" onclick={() => commands.run('file.closeAllEditors')}><i class="ti ti-x"></i></button>
    </div>
    {#if layout.s.openEditorsOpen}
      <div class="open-list" role="list">
        {#each openTabs as { g, t } (g.id + t.id)}
          {@const ic = fileIcon(t.title)}
          <div class="oe" class:active={editor.activeGroup === g.id && g.active === t.id} role="listitem">
            <button class="oe-main" onclick={() => editor.activate(g.id, t.id)}>
              <i class="ti {t.kind === 'lesson' ? 'ti-book' : t.kind === 'settings' ? 'ti-settings' : ic.icon}" style="color:{ic.color}"></i>
              <span class:italic={t.preview}>{t.title}</span>
              {#if editor.groups.length > 1}<span class="grp">{editor.groups.indexOf(g) + 1}</span>{/if}
            </button>
            {#if t.path && editor.dirty[t.path]}<span class="dot-dirty"></span>{/if}
            <button class="ib close" aria-label="Close {t.title}" onclick={() => editor.closeTab(g.id, t.id)}><i class="ti ti-x"></i></button>
          </div>
        {:else}
          <div class="none">No open editors</div>
        {/each}
      </div>
    {/if}
  </section>

  <!-- Folder -->
  <section class="sec grow">
    <div class="sec-head">
      <span class="sec-title" title={workspace.info?.path}>{workspace.info?.name ?? (isWeb ? 'No project' : 'No folder')}</span>
      {#if workspace.info}
        <button class="ib" title="New File… (Ctrl+N)" aria-label="New file" onclick={() => workspace.startCreate(false)}><i class="ti ti-file-plus"></i></button>
        <button class="ib" title="New Folder…" aria-label="New folder" onclick={() => workspace.startCreate(true)}><i class="ti ti-folder-plus"></i></button>
        {#if isWeb}
          <button class="ib" title="Upload Files… (images, sounds…)" aria-label="Upload files" onclick={() => workspace.uploadFiles()}><i class="ti ti-upload"></i></button>
          <button class="ib" title="Download Project (.zip)" aria-label="Download project" onclick={() => workspace.downloadProject()}><i class="ti ti-download"></i></button>
        {/if}
        <button class="ib" title="Refresh Explorer" aria-label="Refresh" onclick={() => workspace.refresh()}><i class="ti ti-refresh"></i></button>
        <button class="ib" title="Collapse Folders in Explorer" aria-label="Collapse all" onclick={() => workspace.collapseAll()}><i class="ti ti-fold"></i></button>
      {/if}
    </div>
    {#if workspace.info}
      {#if workspace.noViFiles}
        <!-- An empty (or non-Vi) folder: one click makes it a Vi project. -->
        <div class="empty-project">
          <i class="ti ti-sparkles big"></i>
          <b>No Vi app here yet</b>
          <p>Make this folder a Vi project: src/main.vi for your app, src/config.vi for its name and icon.</p>
          <button class="btn primary" disabled={initBusy} onclick={() => initWith('blank')}><i class="ti ti-file-plus"></i>Create blank project</button>
          <button class="link" aria-expanded={showTemplates} onclick={() => (showTemplates = !showTemplates)}>
            or start from a template…<i class="ti {showTemplates ? 'ti-chevron-up' : 'ti-chevron-down'}"></i>
          </button>
          {#if showTemplates}
            <div class="tpl-list">
              {#each TEMPLATES.filter((t) => t.id !== 'blank') as t (t.id)}
                <button class="tpl-item" disabled={initBusy} title={t.files} onclick={() => initWith(t.id)}>
                  <i class="ti {t.icon}"></i><span><b>{t.label}</b><small>{t.desc}</small></span>
                </button>
              {/each}
            </div>
          {/if}
        </div>
      {/if}
      <FileTree />
    {:else}
      <div class="no-folder">
        <p>{isWeb ? 'No project is open.' : 'You have not yet opened a folder.'}</p>
        <button class="btn primary" onclick={() => commands.run('file.openFolder')}><i class="ti {isWeb ? 'ti-file-zip' : 'ti-folder-open'}"></i>{isWeb ? 'Open Project File' : 'Open Folder'}</button>
        <button class="btn" onclick={() => commands.run('file.newProject')}><i class="ti ti-sparkles"></i>New Project</button>
      </div>
    {/if}
  </section>

  <!-- Outline -->
  {#if layout.s.outlineOpen}
    <Splitter dir="y" onDrag={(d) => (layout.s.outlineHeight = Math.max(60, Math.min(600, layout.s.outlineHeight - d)))} onEnd={() => layout.save()} />
  {/if}
  <section class="sec" style={layout.s.outlineOpen ? `height:${layout.s.outlineHeight}px` : ''}>
    <div class="sec-head">
      <button class="sec-toggle" onclick={() => { layout.s.outlineOpen = !layout.s.outlineOpen; layout.save(); }} aria-expanded={layout.s.outlineOpen}>
        <i class="ti {layout.s.outlineOpen ? 'ti-chevron-down' : 'ti-chevron-right'}"></i>Outline
      </button>
    </div>
    {#if layout.s.outlineOpen}
      <div class="outline" role="tree" aria-label="Outline">
        {#snippet sym(s: Sym, depth: number)}
          <button
            class="sym"
            class:cur={current === s}
            style="padding-left:{10 + depth * 12}px"
            role="treeitem"
            aria-selected={current === s}
            onclick={() => editor.activePath && editor.reveal(editor.activePath, s.selectionRange.startLineNumber, s.selectionRange.startColumn, s.selectionRange.endColumn)}
          >
            <i class="ti {symbolIcon(s.kind)}"></i><span>{s.name}</span><small>{s.detail}</small>
          </button>
          {#each s.children ?? [] as c (c.name + c.range.startLineNumber)}{@render sym(c, depth + 1)}{/each}
        {/snippet}
        {#each outline as s (s.name + s.range.startLineNumber)}{@render sym(s, 0)}{:else}
          <div class="none">{editor.activePath ? 'No symbols found in this document.' : 'Open a .vi file to see its outline.'}</div>
        {/each}
      </div>
    {/if}
  </section>
</div>

<style>
  .explorer { flex: 1; display: flex; flex-direction: column; min-height: 0; }
  .sec { display: flex; flex-direction: column; min-height: 0; flex-shrink: 0; }
  .sec.grow { flex: 1; }
  .sec-head { height: 24px; display: flex; align-items: center; gap: 2px; padding: 0 6px 0 4px; flex-shrink: 0; border-top: 1px solid var(--line); }
  .sec-head .ib { width: 20px; height: 20px; font-size: 13px; opacity: 0; }
  .sec:hover .sec-head .ib, .sec-head:focus-within .ib { opacity: 1; }
  .sec-toggle, .sec-title {
    flex: 1; display: flex; align-items: center; gap: 4px; background: none; border: none; text-align: left;
    font-size: 10.5px; font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase; color: var(--text-2);
    overflow: hidden; white-space: nowrap; text-overflow: ellipsis; padding-left: 4px;
  }
  .sec-toggle i { font-size: 12px; }
  .badge { margin-left: 6px; font-size: 9.5px; background: var(--ai-mid); color: #fff; border-radius: 8px; padding: 0 5px; }
  .open-list { max-height: 180px; overflow: auto; padding-bottom: 4px; }
  .oe { display: flex; align-items: center; height: 22px; padding-right: 6px; }
  .oe:hover { background: rgba(255,255,255,0.025); }
  .oe.active { background: rgba(124,58,237,0.14); }
  .oe-main { flex: 1; min-width: 0; display: flex; align-items: center; gap: 6px; padding-left: 22px; background: none; border: none; font-size: 12px; color: var(--text-2); text-align: left; height: 100%; }
  .oe-main span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .oe-main .italic { font-style: italic; }
  .grp { font-size: 9.5px; color: var(--text-3); font-family: var(--mono); }
  .oe .close { opacity: 0; width: 18px; height: 18px; }
  .oe:hover .close { opacity: 1; }
  .dot-dirty { width: 7px; height: 7px; border-radius: 50%; background: var(--ai-bright); margin-right: 4px; }
  .oe:hover .dot-dirty { display: none; }
  .none { padding: 6px 22px; font-size: 11.5px; color: var(--text-3); }
  .no-folder { padding: 14px; display: flex; flex-direction: column; gap: 8px; font-size: 12px; color: var(--text-2); }
  .no-folder .btn { justify-content: center; }
  .empty-project { margin: 8px 8px 6px; padding: 14px 10px; display: flex; flex-direction: column; align-items: center; gap: 8px; text-align: center; border: 1px dashed var(--line-2); border-radius: var(--r-md); background: rgba(124,58,237,0.05); }
  .empty-project .big { font-size: 22px; color: var(--ai-bright); }
  .empty-project b { font-size: 12.5px; color: var(--text); }
  .empty-project p { font-size: 11.5px; color: var(--text-2); line-height: 1.45; }
  /* The label may wrap in a narrow sidebar; the button grows with it instead of spilling over. */
  .empty-project .btn { width: 100%; justify-content: center; height: auto; min-height: 32px; padding-top: 6px; padding-bottom: 6px; white-space: normal; line-height: 1.25; text-align: center; }
  .empty-project .btn i { flex-shrink: 0; }
  .empty-project .link { background: none; border: none; font-size: 11.5px; color: var(--text-3); display: flex; align-items: center; justify-content: center; flex-wrap: wrap; gap: 4px; }
  .empty-project .link:hover { color: var(--text); }
  .tpl-list { width: 100%; display: flex; flex-direction: column; gap: 4px; }
  .tpl-item { display: flex; align-items: center; gap: 8px; width: 100%; padding: 6px 8px; text-align: left; border-radius: var(--r-sm, 6px); border: 1px solid var(--line-2); background: var(--bg-1); color: var(--text); }
  .tpl-item:hover { border-color: var(--ai-edge); }
  .tpl-item i { font-size: 16px; color: var(--text-2); }
  .tpl-item span { display: flex; flex-direction: column; min-width: 0; }
  .tpl-item b { font-size: 12px; font-weight: 600; }
  .tpl-item small { font-size: 10.5px; color: var(--text-3); }
  .outline { flex: 1; overflow: auto; padding-bottom: 6px; }
  .sym { width: 100%; height: 22px; display: flex; align-items: center; gap: 6px; background: none; border: none; font-size: 12px; color: var(--text-2); text-align: left; white-space: nowrap; }
  .sym:hover { background: rgba(255,255,255,0.025); color: var(--text); }
  .sym.cur { background: rgba(0,212,255,0.08); color: var(--text); }
  .sym i { color: var(--blue-bright); font-size: 14px; }
  .sym small { color: var(--text-3); font-size: 10.5px; overflow: hidden; text-overflow: ellipsis; }
</style>
