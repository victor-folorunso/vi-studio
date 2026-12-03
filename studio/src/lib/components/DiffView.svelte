<script lang="ts">
  import { editorFontSize } from '$lib/editor/fontSize';
  /** Read-only side-by-side diff for a Source Control change (HEAD / index / working copy). */
  import { onMount } from 'svelte';
  import { monaco, languageFor } from '$lib/editor/monaco';
  import { defineThemes } from '$lib/editor/vi-language';
  import { editor, type DiffSide, type DiffSpec } from '$lib/stores/editor.svelte';
  import { settings } from '$lib/stores/settings.svelte';
  import { git } from '$lib/stores/git.svelte';
  import { api } from '$lib/tauri';
  import { errMsg } from '$lib/stores/dialogs.svelte';

  let { spec }: { spec: DiffSpec } = $props();
  let host: HTMLDivElement;
  let de: monaco.editor.IStandaloneDiffEditor | undefined = $state();
  let left: monaco.editor.ITextModel | undefined;
  let right: monaco.editor.ITextModel | undefined;
  let problem = $state<string | null>(null);
  let inline = $state(false);

  const LABEL: Record<DiffSide, string> = { HEAD: 'Last commit', INDEX: 'Staged', FILE: 'Working copy', EMPTY: '(none)' };

  async function side(s: DiffSide, path: string): Promise<string> {
    if (s === 'EMPTY') return '';
    if (s === 'FILE') return api.fsRead(path);
    return api.gitShow(path, s);
  }

  async function load(sp: DiffSpec) {
    try {
      const [a, b] = await Promise.all([side(sp.left, sp.leftPath), side(sp.right, sp.path)]);
      problem = null;
      if (!left || !right || left.isDisposed()) return;
      if (left.getValue() !== a) left.setValue(a);
      if (right.getValue() !== b) right.setValue(b);
    } catch (e) {
      problem = errMsg(e);
    }
  }

  onMount(() => {
    defineThemes();
    const lang = languageFor(spec.path);
    left = monaco.editor.createModel('', lang);
    right = monaco.editor.createModel('', lang);
    de = monaco.editor.createDiffEditor(host, {
      readOnly: true,
      originalEditable: false,
      automaticLayout: true,
      renderSideBySide: true,
      useInlineViewWhenSpaceIsLimited: true,
      fontSize: editorFontSize(settings.get<number>('editor.fontSize')),
      fontFamily: settings.get<string>('editor.fontFamily'),
      minimap: { enabled: false },
      scrollBeyondLastLine: false,
      renderOverviewRuler: true,
      padding: { top: 8 },
      theme: settings.theme === 'light' ? 'vi-light' : 'vi-dark',
    });
    de.setModel({ original: left, modified: right });
    void load(spec);
    return () => {
      de?.dispose();
      left?.dispose();
      right?.dispose();
    };
  });

  // Reload when the spec changes (preview tab reused) or after every git refresh.
  $effect(() => {
    const sp = spec;
    void git.tick;
    if (de) void load(sp);
  });

  $effect(() => {
    const theme = settings.theme === 'light' ? 'vi-light' : 'vi-dark';
    const fontSize = editorFontSize(settings.get<number>('editor.fontSize'));
    if (!de) return;
    de.updateOptions({ fontSize, renderSideBySide: !inline });
    monaco.editor.setTheme(theme);
  });
</script>

<div class="diff">
  <div class="bar">
    <span class="side">{LABEL[spec.left]}{spec.leftPath !== spec.path ? ` · ${spec.leftPath}` : ''}</span>
    <i class="ti ti-arrow-right"></i>
    <span class="side">{LABEL[spec.right]}</span>
    {#if problem}<span class="problem"><i class="ti ti-alert-triangle"></i>{problem}</span>{/if}
    <span class="grow"></span>
    <button class="ib" title={inline ? 'Side by Side' : 'Inline'} aria-label="Toggle inline diff" onclick={() => (inline = !inline)}><i class="ti {inline ? 'ti-layout-columns' : 'ti-layout-rows'}"></i></button>
    {#if spec.right !== 'EMPTY'}
      <button class="ib" title="Open File" aria-label="Open file" onclick={() => editor.openFile(spec.path, { pinned: true })}><i class="ti ti-file-text"></i></button>
    {/if}
  </div>
  <div class="host" bind:this={host}></div>
</div>

<style>
  .diff { position: absolute; inset: 0; display: flex; flex-direction: column; }
  .bar { height: 26px; flex-shrink: 0; display: flex; align-items: center; gap: 6px; padding: 0 10px; font-size: 11.5px; color: var(--text-3); border-bottom: 1px solid var(--line); }
  .bar .side { color: var(--text-2); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .bar i { font-size: 12px; }
  .problem { display: inline-flex; align-items: center; gap: 4px; color: var(--yellow); }
  .grow { flex: 1; }
  .host { flex: 1; position: relative; min-height: 0; }
</style>
