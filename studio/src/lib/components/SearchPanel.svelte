<script lang="ts">
  /** Search across files (Ctrl+Shift+F): text or regex, case, whole word, include/exclude globs, replace with preview. */
  import { api, type SearchHit } from '$lib/tauri';
  import { workspace } from '$lib/stores/workspace.svelte';
  import { editor } from '$lib/stores/editor.svelte';
  import { notify } from '$lib/stores/ui.svelte';
  import { dialogs, errMsg } from '$lib/stores/dialogs.svelte';
  import { fileIcon } from '$lib/icons';
  import { onMount } from 'svelte';

  let query = $state('');
  let replace = $state('');
  let showReplace = $state(false);
  let caseSensitive = $state(false);
  let wholeWord = $state(false);
  let regex = $state(false);
  let include = $state('');
  let exclude = $state('');
  let showGlobs = $state(false);
  let hits = $state.raw<SearchHit[]>([]);
  let busy = $state(false);
  let error = $state<string | null>(null);
  let collapsed = $state<Record<string, boolean>>({});
  let timer: ReturnType<typeof setTimeout> | undefined;
  let input: HTMLInputElement | undefined = $state();

  onMount(() => {
    input?.focus();
    const sel = editor.activeEditor?.getModel()?.getValueInRange(editor.activeEditor.getSelection()!);
    if (sel && !sel.includes('\n')) query = sel;
    const onFolder = (e: Event) => {
      include = `${(e as CustomEvent<string>).detail}/**`;
      showGlobs = true;
    };
    window.addEventListener('vi-search-folder', onFolder);
    return () => window.removeEventListener('vi-search-folder', onFolder);
  });

  function globToRe(glob: string): RegExp | null {
    const parts = glob.split(',').map((g) => g.trim()).filter(Boolean);
    if (!parts.length) return null;
    const conv = (g: string) =>
      g.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*\*\/?/g, '\u0000').replace(/\*/g, '[^/]*').replace(/\?/g, '[^/]').replace(/\u0000/g, '.*');
    return new RegExp(`^(?:${parts.map((p) => (p.includes('/') ? conv(p) : `(?:.*/)?${conv(p)}(?:/.*)?`)).join('|')})$`, 'i');
  }

  function matcher(): RegExp {
    const src = regex ? query : query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(wholeWord ? `\\b(?:${src})\\b` : src, caseSensitive ? 'g' : 'gi');
  }

  async function run() {
    error = null;
    if (!query || !workspace.info) {
      hits = [];
      return;
    }
    busy = true;
    try {
      let out: SearchHit[];
      if (regex) {
        const re = matcher();
        out = [];
        for (const f of await workspace.allFiles()) {
          let text: string;
          try {
            const m = editor.model(f);
            text = m ? m.getValue() : await api.fsRead(f);
          } catch {
            continue;
          }
          text.split(/\r?\n/).forEach((line, i) => {
            for (const m of line.matchAll(re)) {
              if (!m[0]) break;
              out.push({ path: f, line: i + 1, col: (m.index ?? 0) + 1, len: m[0].length, text: line.slice(0, 400) });
            }
          });
          if (out.length > 2000) break;
        }
      } else out = await api.fsSearch(query, caseSensitive, wholeWord);
      const inc = globToRe(include);
      const exc = globToRe(exclude);
      hits = out.filter((h) => (!inc || inc.test(h.path)) && (!exc || !exc.test(h.path)));
    } catch (e) {
      error = errMsg(e);
      hits = [];
    } finally {
      busy = false;
    }
  }

  $effect(() => {
    void [query, caseSensitive, wholeWord, regex, include, exclude];
    clearTimeout(timer);
    timer = setTimeout(run, 250);
  });

  const grouped = $derived.by(() => {
    const m = new Map<string, SearchHit[]>();
    for (const h of hits) m.set(h.path, [...(m.get(h.path) ?? []), h]);
    return [...m];
  });

  function replacedPreview(h: SearchHit) {
    const before = h.text.slice(0, h.col - 1);
    const match = h.text.slice(h.col - 1, h.col - 1 + h.len);
    const after = h.text.slice(h.col - 1 + h.len);
    const start = Math.max(0, before.length - 30);
    return { before: (start ? '…' : '') + before.slice(start).trimStart(), match, after: after.slice(0, 120) };
  }

  async function replaceIn(path: string) {
    const re = matcher();
    const model = editor.model(path);
    if (model) {
      const text = model.getValue();
      const next = text.replace(re, replace);
      if (next !== text) model.pushEditOperations([], [{ range: model.getFullModelRange(), text: next }], () => null);
      await editor.save(path);
    } else {
      const text = await api.fsRead(path);
      await api.fsWrite(path, text.replace(re, replace));
    }
  }

  async function replaceAll() {
    const files = grouped.map(([p]) => p);
    if (!files.length) return;
    const ok = await dialogs.confirm({ title: 'Replace All', message: `Replace ${hits.length} occurrence(s) across ${files.length} file(s) with '${replace}'?`, okLabel: 'Replace' });
    if (!ok) return;
    try {
      for (const f of files) await replaceIn(f);
      notify.info(`Replaced ${hits.length} occurrence(s) in ${files.length} file(s).`);
    } catch (e) {
      notify.error(errMsg(e));
    }
    run();
  }
</script>

<div class="search">
  <div class="inputs">
    <button class="ib" aria-label="Toggle replace" title="Toggle Replace" onclick={() => (showReplace = !showReplace)}><i class="ti {showReplace ? 'ti-chevron-down' : 'ti-chevron-right'}"></i></button>
    <div class="col">
      <div class="box">
        <input bind:this={input} bind:value={query} placeholder="Search" spellcheck="false" aria-label="Search" onkeydown={(e) => e.key === 'Enter' && run()} />
        <button class="opt" class:on={caseSensitive} title="Match Case" aria-label="Match case" onclick={() => (caseSensitive = !caseSensitive)}>Aa</button>
        <button class="opt" class:on={wholeWord} title="Match Whole Word" aria-label="Whole word" onclick={() => (wholeWord = !wholeWord)}><u>ab</u></button>
        <button class="opt" class:on={regex} title="Use Regular Expression" aria-label="Regex" onclick={() => (regex = !regex)}>.*</button>
      </div>
      {#if showReplace}
        <div class="box">
          <input bind:value={replace} placeholder="Replace" spellcheck="false" aria-label="Replace" />
          <button class="opt" title="Replace All" aria-label="Replace all" disabled={!hits.length} onclick={replaceAll}><i class="ti ti-replace"></i></button>
        </div>
      {/if}
    </div>
  </div>
  <button class="globs-toggle" onclick={() => (showGlobs = !showGlobs)}><i class="ti ti-dots"></i> files to include / exclude</button>
  {#if showGlobs}
    <div class="globs">
      <input class="field" bind:value={include} placeholder="files to include, e.g. screens/**, *.vi" spellcheck="false" />
      <input class="field" bind:value={exclude} placeholder="files to exclude" spellcheck="false" />
    </div>
  {/if}
  <div class="summary">
    {#if busy}<span class="spinner sm"></span>{/if}
    {#if error}<span class="err">{error}</span>
    {:else if query && !busy}{hits.length} result{hits.length === 1 ? '' : 's'} in {grouped.length} file{grouped.length === 1 ? '' : 's'}{/if}
    {#if grouped.length}<button class="ib" title="Collapse All" aria-label="Collapse all" onclick={() => (collapsed = Object.fromEntries(grouped.map(([p]) => [p, true])))}><i class="ti ti-fold"></i></button>{/if}
  </div>
  <div class="results" role="tree">
    {#if !workspace.info}<div class="none">Open a folder to search in it.</div>{/if}
    {#each grouped as [path, list] (path)}
      {@const ic = fileIcon(path.slice(path.lastIndexOf('/') + 1))}
      <div class="file" role="treeitem" aria-selected="false" aria-expanded={!collapsed[path]}>
        <button class="fhead" onclick={() => (collapsed[path] = !collapsed[path])}>
          <i class="ti {collapsed[path] ? 'ti-chevron-right' : 'ti-chevron-down'}"></i>
          <i class="ti {ic.icon}" style="color:{ic.color}"></i>
          <span class="fname">{path.slice(path.lastIndexOf('/') + 1)}</span>
          <span class="fdir">{path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : ''}</span>
          <span class="cnt">{list.length}</span>
        </button>
        {#if showReplace}<button class="ib rep" title="Replace in file" aria-label="Replace in file" onclick={async () => { await replaceIn(path); run(); }}><i class="ti ti-replace"></i></button>{/if}
      </div>
      {#if !collapsed[path]}
        {#each list as h (h.line + ':' + h.col)}
          {@const pv = replacedPreview(h)}
          <button class="hit" onclick={() => editor.reveal(h.path, h.line, h.col, h.col + h.len)} title="Line {h.line}">
            <span>{pv.before}</span><mark class:struck={showReplace && replace !== ''}>{pv.match}</mark>{#if showReplace && replace}<ins>{replace}</ins>{/if}<span>{pv.after}</span>
          </button>
        {/each}
      {/if}
    {/each}
  </div>
</div>

<style>
  .search { flex: 1; display: flex; flex-direction: column; min-height: 0; padding: 6px 8px 0 4px; gap: 6px; }
  .inputs { display: flex; gap: 2px; align-items: flex-start; }
  .inputs > .ib { margin-top: 3px; }
  .col { flex: 1; display: flex; flex-direction: column; gap: 4px; min-width: 0; }
  .box { display: flex; align-items: center; height: 26px; border-radius: 4px; background: var(--bg-0); border: 1px solid var(--line-2); padding-right: 2px; }
  .box:focus-within { border-color: var(--ai-edge); }
  .box input { flex: 1; min-width: 0; background: none; border: none; outline: none; color: var(--text); font-size: 12.5px; padding: 0 6px; }
  .opt { width: 22px; height: 20px; border-radius: 3px; border: 1px solid transparent; background: none; color: var(--text-3); font-size: 11px; font-family: var(--mono); display: flex; align-items: center; justify-content: center; }
  .opt:hover { color: var(--text); background: var(--bg-3); }
  .opt.on { color: var(--ai-bright); border-color: var(--ai-edge); background: var(--ai-glow-sm); }
  .globs-toggle { align-self: flex-end; background: none; border: none; font-size: 10.5px; color: var(--text-3); }
  .globs { display: flex; flex-direction: column; gap: 4px; padding-left: 24px; }
  .globs .field { height: 24px; font-size: 11.5px; }
  .summary { display: flex; align-items: center; gap: 6px; font-size: 11px; color: var(--text-3); padding-left: 24px; min-height: 18px; }
  .summary .ib { margin-left: auto; }
  .err { color: #ff8aa3; }
  .results { flex: 1; overflow: auto; padding-bottom: 20px; }
  .file { display: flex; align-items: center; }
  .fhead { flex: 1; min-width: 0; display: flex; align-items: center; gap: 5px; height: 22px; background: none; border: none; font-size: 12px; color: var(--text); text-align: left; }
  .fhead i { font-size: 13px; }
  .fname { white-space: nowrap; }
  .fdir { color: var(--text-3); font-size: 11px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; flex: 1; }
  .cnt { font-size: 10px; background: var(--bg-4); border-radius: 8px; padding: 0 6px; color: var(--text-2); }
  .hit { width: 100%; display: block; text-align: left; height: 22px; padding-left: 38px; background: none; border: none; font-size: 12px; color: var(--text-2); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; font-family: var(--mono); }
  .hit:hover { background: rgba(255,255,255,0.03); color: var(--text); }
  mark { background: rgba(255,230,0,0.28); color: var(--text); border-radius: 2px; }
  mark.struck { text-decoration: line-through; background: rgba(255,26,75,0.25); }
  ins { text-decoration: none; background: rgba(0,255,157,0.2); color: var(--text); border-radius: 2px; }
  .none { padding: 10px 24px; font-size: 12px; color: var(--text-3); }
</style>
