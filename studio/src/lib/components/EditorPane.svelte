<script lang="ts">
  /** One Monaco editor per editor group; swaps models (one per file) and keeps view states. */
  import { onMount } from 'svelte';
  import { monaco } from '$lib/editor/monaco';
  import { defineThemes } from '$lib/editor/vi-language';
  import { editor, PLAYGROUND } from '$lib/stores/editor.svelte';
  import { settings } from '$lib/stores/settings.svelte';
  import { preview } from '$lib/stores/preview.svelte';
  import { containerAt, headerLine } from '$lib/editor/containers';
  import { acceptOnEnter, applyTabRule, askAcceptKeyOnce } from '$lib/editor/accept-keys';
  import { editorFontSize } from '$lib/editor/fontSize';
  import { isWeb } from '$lib/tauri';

  let { groupId, path }: { groupId: number; path: string } = $props();
  let host: HTMLDivElement;
  let ed: monaco.editor.IStandaloneCodeEditor | undefined = $state();
  let current: string | null = null;

  let themesDefined = false;
  let openerRegistered = false;

  function options(): monaco.editor.IEditorOptions & monaco.editor.IGlobalEditorOptions {
    return {
      fontSize: editorFontSize(settings.get<number>('editor.fontSize')),
      fontFamily: settings.get<string>('editor.fontFamily'),
      tabSize: settings.get<number>('editor.tabSize'),
      wordWrap: settings.get<'on' | 'off'>('editor.wordWrap'),
      minimap: { enabled: settings.get<boolean>('editor.minimap') },
      renderWhitespace: settings.get<'none' | 'selection' | 'boundary' | 'all'>('editor.renderWhitespace'),
      stickyScroll: { enabled: settings.get<boolean>('editor.stickyScroll') },
      bracketPairColorization: { enabled: settings.get<boolean>('editor.bracketPairColorization') },
      lineNumbers: settings.get<'on' | 'off' | 'relative'>('editor.lineNumbers'),
      columnSelection: !!settings.get<boolean>('editor.columnSelection'),
      // Suggestions: Enter, Tab or both accept (setting editor.acceptSuggestion; Tab is a keybinding rule).
      acceptSuggestionOnEnter: acceptOnEnter(),
      suggest: { showStatusBar: true, preview: false, selectionMode: 'always' }, // the top item is always highlighted, so the key always has something to accept
      theme: settings.theme === 'light' ? 'vi-light' : 'vi-dark',
    };
  }

  onMount(() => {
    if (!themesDefined) {
      defineThemes();
      themesDefined = true;
    }
    if (!openerRegistered) {
      openerRegistered = true;
      // Shift+Enter / Shift+Tab accepted the suggestion too ("alternative accept"): only Tab accepts.
      monaco.editor.addKeybindingRules([
        { keybinding: monaco.KeyMod.Shift | monaco.KeyCode.Enter, command: '-acceptAlternativeSelectedSuggestion' },
        { keybinding: monaco.KeyMod.Shift | monaco.KeyCode.Tab, command: '-acceptAlternativeSelectedSuggestion' },
      ]);
      // Go to definition / references into another file: open it in Studio.
      monaco.editor.registerEditorOpener({
        openCodeEditor(_src, resource, sel) {
          const p = resource.scheme === 'vi-playground' ? PLAYGROUND : decodeURI(resource.path.replace(/^\//, ''));
          const r = sel && 'startLineNumber' in sel ? sel : sel ? { startLineNumber: sel.lineNumber, startColumn: sel.column } : null;
          editor.reveal(p, r?.startLineNumber ?? 1, r?.startColumn ?? 1);
          return true;
        },
      });
    }
    ed = monaco.editor.create(host, {
      ...options(),
      automaticLayout: true,
      model: null,
      smoothScrolling: true,
      cursorBlinking: 'smooth',
      cursorSmoothCaretAnimation: 'on',
      padding: { top: 8 },
      guides: { bracketPairs: 'active', indentation: true },
      'semanticHighlighting.enabled': true,
      fixedOverflowWidgets: true,
      scrollBeyondLastLine: true,
      renderLineHighlight: 'all',
      quickSuggestions: { other: true, comments: false, strings: false },
      inlayHints: { enabled: 'off' },
      // On the web, Ctrl+wheel (and a trackpad pinch) zooms the page, as in any site.
      mouseWheelZoom: !isWeb,
      folding: true,
      showFoldingControls: 'mouseover',
      autoClosingBrackets: 'languageDefined',
      autoClosingQuotes: 'languageDefined',
      autoIndent: 'full',
      formatOnPaste: false,
      linkedEditing: false,
      'bracketPairColorization.enabled': true,
    } as monaco.editor.IStandaloneEditorConstructionOptions);
    editor.editors.set(groupId, ed);

    const d1 = ed.onDidChangeCursorSelection((e) => {
      if (editor.activeGroup !== groupId) return;
      const s = e.selection;
      const m = ed!.getModel();
      editor.cursor = {
        line: s.positionLineNumber,
        col: s.positionColumn,
        selected: m ? ed!.getSelections()!.reduce((n, x) => n + m.getValueLengthInRange(x), 0) : 0,
        selections: ed!.getSelections()?.length ?? 1,
      };
      if (m && m.getLanguageId() === 'vi') preview.highlight = containerAt(m, s.positionLineNumber, s.positionColumn);
    });
    // Hovering a container's name outlines it on the phone too (the cursor's container otherwise).
    const dHover = ed.onMouseMove((e) => {
      const m = ed!.getModel();
      const p = e.target.position;
      if (!m || !p || m.getLanguageId() !== 'vi') return;
      const w = m.getWordAtPosition(p);
      const name = w && headerLine(m, w.word) ? w.word : null;
      const pos = ed!.getPosition();
      preview.highlight = name ?? (pos ? containerAt(m, pos.lineNumber, pos.column) : null);
    });
    const dLeave = ed.onMouseLeave(() => {
      const m = ed!.getModel();
      const pos = ed!.getPosition();
      preview.highlight = m && pos && m.getLanguageId() === 'vi' ? containerAt(m, pos.lineNumber, pos.column) : null;
    });
    // The first suggestion list ever shown asks which key should accept suggestions.
    let dSuggest: monaco.IDisposable | undefined;
    try {
      const ctrl = ed.getContribution('editor.contrib.suggestController') as unknown as { widget?: { value?: { onDidShow?: (f: () => void) => monaco.IDisposable } } } | null;
      dSuggest = ctrl?.widget?.value?.onDidShow?.(() => askAcceptKeyOnce());
    } catch {
      /* the suggest widget's events are internal; without them Studio just doesn't ask */
    }
    const d2 = ed.onDidFocusEditorText(() => (editor.activeGroup = groupId));
    const d3 = ed.onDidBlurEditorText(() => {
      if (settings.get('files.autoSave') === 'onFocusChange' && current && current !== PLAYGROUND && editor.dirty[current]) editor.save(current);
    });
    return () => {
      dSuggest?.dispose();
      dHover.dispose();
      dLeave.dispose();
      d1.dispose();
      d2.dispose();
      d3.dispose();
      if (current) editor.viewStates.set(`${groupId}:${current}`, ed!.saveViewState());
      if (editor.editors.get(groupId) === ed) editor.editors.delete(groupId);
      ed?.setModel(null);
      ed?.dispose();
    };
  });

  // Switch models when the tab changes (keeps undo history: models aren't recreated).
  $effect(() => {
    const p = path;
    if (!ed) return;
    const model = editor.model(p);
    if (current === p && ed.getModel() === model) return;
    if (current) editor.viewStates.set(`${groupId}:${current}`, ed.saveViewState());
    ed.setModel(model);
    current = p;
    const vs = editor.viewStates.get(`${groupId}:${p}`) ?? editor.viewStates.get(p);
    if (vs) ed.restoreViewState(vs);
    if (editor.activeGroup === groupId) ed.focus();
  });

  // Live settings.
  $effect(() => {
    const o = options();
    if (!ed) return;
    ed.updateOptions(o);
    applyTabRule();
    monaco.editor.setTheme(o.theme!);
    editor.applyEditorSettings();
  });
</script>

<div class="monaco-host" bind:this={host}></div>

<style>
  .monaco-host { position: absolute; inset: 0; }
</style>
