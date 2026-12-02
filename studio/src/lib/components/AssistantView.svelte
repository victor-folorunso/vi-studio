<!--
  Assistant (side bar): set up a local model, then chat. Everything runs on this computer.
  Edits the assistant proposes show as diffs and only apply when you press Apply.
-->
<script lang="ts">
  import { onMount, tick } from 'svelte';
  import { ai, type ChatItem } from '$lib/stores/ai.svelte';
  import { MODELS, CONTEXT_CHOICES, MIN_CTX, bestGpu, fmtGb, gb, type ModelTier } from '$lib/ai/catalog';
  import { editor } from '$lib/stores/editor.svelte';
  import { isTauri } from '$lib/tauri';

  let showSetup = $state(false);
  let listEl = $state<HTMLDivElement | null>(null);
  let inputEl = $state<HTMLTextAreaElement | null>(null);
  let openTool = $state<number | null>(null);

  onMount(() => {
    void ai.init().then(() => {
      for (const m of MODELS) void ai.resolve(m);
    });
  });

  const setup = $derived(showSetup || !ai.ready);
  const anyModel = $derived(MODELS.some((m) => ai.installed(m)));

  // Follow the conversation as it streams.
  $effect(() => {
    void ai.items.length;
    const last = ai.items[ai.items.length - 1];
    void (last && last.kind === 'assistant' ? last.text.length + last.thinking.length : 0);
    void tick().then(() => listEl && (listEl.scrollTop = listEl.scrollHeight));
  });

  $effect(() => {
    void ai.focusTick;
    if (ai.focusTick) void tick().then(() => inputEl?.focus());
  });

  function send() {
    const sel = ai.selection;
    const text = ai.draft;
    ai.draft = '';
    ai.selection = null;
    void ai.send(text, sel ? `${sel.path} lines ${sel.from}–${sel.to}:\n${sel.text}` : null);
  }

  function onKey(e: KeyboardEvent) {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      send();
    } else if (e.key === 'Escape' && ai.busy) {
      e.preventDefault();
      ai.stop();
    }
  }

  // ── Safe mini markdown: everything is escaped first; only code, bold and line breaks come back. ──
  const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
  function md(s: string): string {
    const parts = s.split(/```(\w*)\n?([\s\S]*?)(?:```|$)/g);
    let out = '';
    for (let i = 0; i < parts.length; i += 3) {
      out += esc(parts[i])
        .replace(/`([^`\n]+)`/g, '<code>$1</code>')
        .replace(/\*\*([^*\n]+)\*\*/g, '<b>$1</b>')
        .replace(/^#{1,4} (.+)$/gm, '<b>$1</b>')
        .replace(/^[-*] /gm, '• ')
        .replace(/\n/g, '<br>');
      if (i + 2 < parts.length) out += `<pre class="code">${esc(parts[i + 2].replace(/\n$/, ''))}</pre>`;
    }
    return out;
  }

  /** Changed lines only (common start / end trimmed), capped. */
  function diff(before: string | null, after: string) {
    const a = before === null ? [] : before.split('\n');
    const b = after.split('\n');
    let s = 0;
    while (s < a.length && s < b.length && a[s] === b[s]) s++;
    let e = 0;
    while (e < a.length - s && e < b.length - s && a[a.length - 1 - e] === b[b.length - 1 - e]) e++;
    const rows: Array<{ k: ' ' | '-' | '+'; t: string; n: number }> = [];
    for (let i = Math.max(0, s - 2); i < s; i++) rows.push({ k: ' ', t: a[i], n: i + 1 });
    for (let i = s; i < a.length - e; i++) rows.push({ k: '-', t: a[i], n: i + 1 });
    for (let i = s; i < b.length - e; i++) rows.push({ k: '+', t: b[i], n: i + 1 });
    for (let i = b.length - e; i < Math.min(b.length, b.length - e + 2); i++) rows.push({ k: ' ', t: b[i], n: i + 1 });
    return { rows: rows.slice(0, 80), more: Math.max(0, rows.length - 80) };
  }

  function fitClass(level: string | undefined) {
    return level === 'great' ? 'good' : level === 'ok' ? 'ok' : level === 'slow' ? 'slow' : 'no';
  }
  const fitText: Record<string, string> = { great: 'Runs well here', ok: 'Runs here', slow: 'Slow here', no: "Won't fit" };

  function sizeOf(m: ModelTier) {
    const r = ai.resolved[m.id];
    return r && typeof r === 'object' ? fmtGb(gb(r.size)) : `~${fmtGb(m.approxGb)}`;
  }

  const hwLine = $derived.by(() => {
    const hw = ai.hw;
    if (!hw) return 'Checking this computer…';
    const g = bestGpu(hw);
    return [`${Math.round(hw.ram_gb)} GB RAM`, g ? `${g.name} (${fmtGb(g.vram_gb)})` : 'no graphics card found', `${fmtGb(hw.free_disk_gb)} free`].join(' · ');
  });

  const ctxLabel = (n: number) => `${Math.round(n / 1024)}k`;
  const isProposal = (it: ChatItem): it is Extract<ChatItem, { kind: 'proposal' }> => it.kind === 'proposal';
</script>

<div class="assistant">
  {#if !isTauri}
    <p class="empty">The assistant needs the Vi Studio desktop app.</p>
  {:else if setup}
    <div class="setup">
      <div class="intro">
        <i class="ti ti-sparkles"></i>
        <div>
          <b>A coding assistant that runs on your computer.</b>
          <p>Your code never leaves this PC. Pick a model to download (from Hugging Face); it knows Vi from the docs built into Studio.</p>
        </div>
      </div>
      <div class="hw" title={ai.hw ? `Models are stored in ${ai.hw.ai_dir}` : ''}><i class="ti ti-cpu"></i>{hwLine}</div>
      {#if ai.runtimeProgress && ai.runtimeProgress.state === 'running'}
        <div class="note">Getting the AI runtime (llama.cpp)… {fmtGb(gb(ai.runtimeProgress.done))} of {fmtGb(gb(ai.runtimeProgress.total))}</div>
      {/if}

      <div class="models">
        {#each MODELS as m (m.id)}
          {@const fit = ai.fit(m)}
          {@const prog = ai.progressOf(m)}
          {@const file = ai.installed(m)}
          {@const isRec = ai.suggestion?.id === m.id}
          <div class="model" class:rec={isRec} class:active={ai.server && file === ai.server.model}>
            <div class="row1">
              <span class="name">{m.label}</span>
              <span class="tier">{m.tier}</span>
              {#if isRec}<span class="star" title="Best fit for this computer"><i class="ti ti-star-filled"></i>For you</span>{/if}
              <span class="size">{sizeOf(m)}</span>
            </div>
            <p class="blurb">{m.blurb}</p>
            {#if fit}<div class="fit {fitClass(fit.level)}" title={fit.why}><i class="ti ti-circle-filled"></i>{fitText[fit.level]} — {fit.why}</div>{/if}
            {#if ai.resolved[m.id] === 'missing'}<div class="fit no">Not available on Hugging Face right now.</div>{/if}
            <div class="actions">
              {#if prog && prog.state === 'running'}
                <div class="bar"><div style="width:{prog.total ? (100 * prog.done) / prog.total : 0}%"></div></div>
                <span class="pct">{fmtGb(gb(prog.done))} / {fmtGb(gb(prog.total))}</span>
                <button class="btn" onclick={() => ai.cancel(m)}>Pause</button>
              {:else if file}
                {#if ai.server && ai.server.model === file}
                  <span class="on"><i class="ti ti-check"></i>Running</span>
                  <button class="btn" onclick={() => ai.stopServer()}>Stop</button>
                {:else}
                  <button class="btn primary" disabled={ai.starting} onclick={() => ai.start(m)}>{ai.starting ? 'Loading…' : 'Use'}</button>
                  <button class="ib" title="Delete the downloaded model" aria-label="Delete" onclick={() => ai.remove(file)}><i class="ti ti-trash"></i></button>
                {/if}
              {:else}
                <button class="btn" class:primary={isRec} disabled={fit?.level === 'no' || ai.resolved[m.id] === 'missing'} onclick={() => ai.download(m)}>
                  {prog && prog.done > 0 ? 'Resume download' : 'Download'}
                </button>
              {/if}
            </div>
          </div>
        {/each}
      </div>

      <label class="ctx" title="How much the assistant can keep in mind at once. More needs more memory. Below 32k, Vi's docs plus your code don't fit.">
        Memory (context)
        <select value={ai.prefs.ctx} onchange={(e) => ai.setContext(Number(e.currentTarget.value))}>
          {#each CONTEXT_CHOICES as c (c)}<option value={c}>{ctxLabel(c)} tokens{c === MIN_CTX ? ' (minimum)' : c === 65536 ? ' (recommended)' : ''}</option>{/each}
        </select>
      </label>
      {#if ai.setupError}<div class="err"><i class="ti ti-alert-circle"></i><span>{ai.setupError}</span></div>{/if}
      {#if ai.starting}<div class="note">Loading the model into memory. Big models take a minute.</div>{/if}
      {#if ai.ready}<button class="btn primary wide" onclick={() => (showSetup = false)}>Back to the chat</button>
      {:else if anyModel}<button class="btn primary wide" disabled={ai.starting} onclick={() => ai.start()}>Start the assistant</button>{/if}
    </div>
  {:else}
    <div class="bar-top">
      <span class="model-name" title="Running on this computer"><i class="ti ti-circle-filled live"></i>{ai.server?.model.replace(/\.gguf$/, '').replace(/-0000\d-of-\d+$/, '')}</span>
      <span class="fill" title="How full the assistant's memory is. It tidies itself up when needed."><span style="width:{Math.round(ai.fill * 100)}%"></span></span>
      <button class="ib" title="New chat" aria-label="New chat" onclick={() => ai.newChat()}><i class="ti ti-message-plus"></i></button>
      <button class="ib" title="Models and settings" aria-label="Models" onclick={() => (showSetup = true)}><i class="ti ti-adjustments"></i></button>
    </div>
    <div class="list" bind:this={listEl}>
      {#if !ai.items.length}
        <div class="hello">
          <i class="ti ti-sparkles"></i>
          <p>Ask about your app, or ask for a change.</p>
          {#each ['Why does my app show an error?', 'Add a settings screen with a dark mode switch', 'Explain what main.vi does'] as q (q)}
            <button class="sugg" onclick={() => ((ai.draft = q), inputEl?.focus())}>{q}</button>
          {/each}
          <small>Select code and press Ctrl+I to ask about it.</small>
        </div>
      {/if}
      {#each ai.items as it, i (i)}
        {#if it.kind === 'user'}
          <div class="msg user">{it.text}</div>
        {:else if it.kind === 'assistant'}
          <div class="msg bot">
            {#if it.thinking.trim()}
              <details class="think"><summary>{it.streaming && !it.text ? 'Thinking…' : 'Thought'}</summary><div>{it.thinking}</div></details>
            {/if}
            <!-- eslint-disable-next-line svelte/no-at-html-tags -->
            {#if it.text}<div class="md">{@html md(it.text)}</div>{:else if it.streaming && !it.thinking}<span class="dots">…</span>{/if}
          </div>
        {:else if it.kind === 'tool'}
          <button class="tool {it.state}" onclick={() => (openTool = openTool === i ? null : i)}>
            <i class="ti {it.state === 'running' ? 'ti-loader-2 spin' : it.state === 'error' ? 'ti-alert-triangle' : 'ti-check'}"></i>{it.label}
          </button>
          {#if openTool === i && it.detail}<pre class="tool-detail">{it.detail}</pre>{/if}
        {:else if isProposal(it)}
          {@const d = diff(it.p.before, it.p.after)}
          <div class="prop {it.state}">
            <div class="prop-head">
              <i class="ti {it.p.before === null ? 'ti-file-plus' : 'ti-file-diff'}"></i>
              <button class="link" onclick={() => editor.openFile(it.p.path, { pinned: true })} disabled={it.p.before === null && it.state !== 'applied'}>{it.p.path}</button>
              {#if it.state === 'applied'}<span class="tag ok">Applied</span>{:else if it.state === 'rejected'}<span class="tag">Rejected</span>{/if}
            </div>
            <pre class="diff">{#each d.rows as r, j (j)}<span class="dl {r.k === '+' ? 'add' : r.k === '-' ? 'del' : ''}">{r.k} {r.t}
</span>{/each}{#if d.more}<span class="dl">… {d.more} more lines</span>{/if}</pre>
            {#if it.state === 'pending'}
              <div class="prop-actions">
                <button class="btn primary" onclick={() => ai.answer(it, true)}><i class="ti ti-check"></i>Apply</button>
                <button class="btn" onclick={() => ai.answer(it, false)}>Reject</button>
              </div>
            {/if}
          </div>
        {:else}
          <div class="note">{it.text}</div>
        {/if}
      {/each}
    </div>
    <div class="composer">
      {#if ai.selection}
        <div class="sel"><i class="ti ti-code"></i>{ai.selection.path}:{ai.selection.from}–{ai.selection.to}<button class="ib" aria-label="Remove selection" onclick={() => (ai.selection = null)}><i class="ti ti-x"></i></button></div>
      {/if}
      <textarea bind:this={inputEl} bind:value={ai.draft} rows="3" placeholder="Ask or describe a change…  (Enter to send, Shift+Enter for a new line)" onkeydown={onKey}></textarea>
      <div class="send-row">
        {#if ai.busy}
          <button class="btn" onclick={() => ai.stop()}><i class="ti ti-player-stop"></i>Stop</button>
        {:else}
          <button class="btn primary" disabled={!ai.draft.trim()} onclick={send}><i class="ti ti-send"></i>Send</button>
        {/if}
      </div>
    </div>
  {/if}
</div>

<style>
  .assistant { display: flex; flex-direction: column; flex: 1; min-height: 0; font-size: 12.5px; color: var(--text-2); }
  .empty { padding: 16px; }
  .setup { overflow: auto; padding: 10px 12px 16px; display: flex; flex-direction: column; gap: 10px; }
  .intro { display: flex; gap: 10px; align-items: flex-start; }
  .intro > i { font-size: 22px; color: #8b6cff; }
  .intro p { margin: 4px 0 0; line-height: 1.45; }
  .intro b { color: var(--text-1, var(--text)); }
  .hw { display: flex; gap: 6px; align-items: center; font-size: 11.5px; opacity: 0.85; }
  .models { display: flex; flex-direction: column; gap: 8px; }
  .model { border: 1px solid var(--line-2); border-radius: 8px; padding: 8px 10px; background: var(--bg-1); }
  .model.rec { border-color: #8b6cff; }
  .model.active { box-shadow: inset 3px 0 0 #22c55e; }
  .row1 { display: flex; align-items: center; gap: 6px; }
  .name { font-weight: 600; color: var(--text-1, var(--text)); }
  .tier { font-size: 10.5px; padding: 0 5px; border-radius: 4px; background: var(--bg-2); }
  .star { font-size: 10.5px; color: #8b6cff; display: inline-flex; gap: 3px; align-items: center; }
  .size { margin-left: auto; font-family: var(--mono); font-size: 11px; }
  .blurb { margin: 4px 0; line-height: 1.4; }
  .fit { font-size: 11px; display: flex; gap: 5px; align-items: baseline; line-height: 1.35; }
  .fit i { font-size: 8px; }
  .fit.good i { color: #22c55e; } .fit.ok i { color: #84cc16; } .fit.slow i { color: #f59e0b; } .fit.no { opacity: 0.75; } .fit.no i { color: #ef4444; }
  .actions { display: flex; align-items: center; gap: 6px; margin-top: 6px; }
  .bar { flex: 1; height: 6px; border-radius: 3px; background: var(--bg-2); overflow: hidden; }
  .bar div { height: 100%; background: #8b6cff; transition: width 0.4s; }
  .pct { font-family: var(--mono); font-size: 10.5px; white-space: nowrap; }
  .on { color: #22c55e; display: inline-flex; gap: 4px; align-items: center; }
  .ctx { display: flex; flex-direction: column; gap: 4px; }
  .ctx select { height: 26px; background: var(--bg-2); border: 1px solid var(--line-2); border-radius: 5px; color: var(--text-2); }
  .err { display: flex; gap: 6px; color: #ef4444; white-space: pre-wrap; line-height: 1.4; }
  .note { font-size: 11.5px; opacity: 0.8; padding: 2px 0; }
  .wide { width: 100%; justify-content: center; }
  .bar-top { display: flex; align-items: center; gap: 6px; padding: 4px 8px; border-bottom: 1px solid var(--line); }
  .model-name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 11px; display: inline-flex; gap: 5px; align-items: center; }
  .live { font-size: 7px; color: #22c55e; }
  .fill { width: 40px; height: 4px; border-radius: 2px; background: var(--bg-2); overflow: hidden; }
  .fill span { display: block; height: 100%; background: var(--text-3, #888); }
  .list { flex: 1; overflow: auto; padding: 10px; display: flex; flex-direction: column; gap: 8px; min-height: 0; }
  .hello { display: flex; flex-direction: column; align-items: center; gap: 6px; text-align: center; padding: 20px 6px; }
  .hello > i { font-size: 26px; color: #8b6cff; }
  .hello small { opacity: 0.7; margin-top: 6px; }
  .sugg { border: 1px solid var(--line-2); background: var(--bg-1); color: inherit; border-radius: 14px; padding: 4px 10px; cursor: pointer; font-size: 11.5px; }
  .sugg:hover { background: var(--bg-2); }
  .msg { line-height: 1.5; word-wrap: break-word; }
  .msg.user { align-self: flex-end; max-width: 90%; background: rgba(139, 108, 255, 0.16); padding: 6px 10px; border-radius: 10px 10px 2px 10px; white-space: pre-wrap; color: var(--text-1, var(--text)); }
  .msg.bot { color: var(--text-1, var(--text)); }
  .md :global(code) { font-family: var(--mono); font-size: 11.5px; background: var(--bg-2); padding: 0 3px; border-radius: 3px; }
  .md :global(pre.code) { font-family: var(--mono); font-size: 11.5px; background: var(--bg-1); border: 1px solid var(--line); border-radius: 6px; padding: 6px 8px; overflow: auto; margin: 6px 0; white-space: pre; }
  .think { font-size: 11px; opacity: 0.75; margin-bottom: 4px; }
  .think div { white-space: pre-wrap; max-height: 160px; overflow: auto; padding: 4px 0 0 8px; border-left: 2px solid var(--line-2); }
  .dots { opacity: 0.6; }
  .tool { align-self: flex-start; display: inline-flex; gap: 5px; align-items: center; border: none; background: none; color: inherit; font-size: 11.5px; opacity: 0.8; cursor: pointer; padding: 0; text-align: left; }
  .tool.error { color: #f59e0b; }
  .tool-detail { font-family: var(--mono); font-size: 10.5px; max-height: 180px; overflow: auto; background: var(--bg-1); border: 1px solid var(--line); border-radius: 5px; padding: 6px; margin: 0; white-space: pre-wrap; }
  .spin { animation: spin 1s linear infinite; }
  @keyframes spin { to { transform: rotate(360deg); } }
  .prop { border: 1px solid var(--line-2); border-radius: 8px; overflow: hidden; }
  .prop.applied { border-color: rgba(34, 197, 94, 0.5); }
  .prop-head { display: flex; align-items: center; gap: 6px; padding: 5px 8px; background: var(--bg-1); }
  .link { border: none; background: none; color: inherit; font-family: var(--mono); font-size: 11.5px; cursor: pointer; padding: 0; text-decoration: underline; text-underline-offset: 2px; }
  .tag { margin-left: auto; font-size: 10.5px; opacity: 0.8; }
  .tag.ok { color: #22c55e; opacity: 1; }
  .diff { margin: 0; font-family: var(--mono); font-size: 11px; max-height: 260px; overflow: auto; padding: 4px 0; white-space: pre; }
  .dl { display: block; padding: 0 8px; }
  .dl.add { background: rgba(34, 197, 94, 0.14); }
  .dl.del { background: rgba(239, 68, 68, 0.14); }
  .prop-actions { display: flex; gap: 6px; padding: 6px 8px; border-top: 1px solid var(--line); }
  .composer { border-top: 1px solid var(--line); padding: 8px; display: flex; flex-direction: column; gap: 6px; }
  .sel { display: flex; align-items: center; gap: 5px; font-family: var(--mono); font-size: 11px; background: var(--bg-2); border-radius: 5px; padding: 2px 4px 2px 8px; }
  .sel .ib { margin-left: auto; }
  textarea { resize: vertical; min-height: 54px; max-height: 240px; background: var(--bg-1); border: 1px solid var(--line-2); border-radius: 6px; color: var(--text-1, var(--text)); padding: 6px 8px; font: inherit; outline: none; }
  textarea:focus { border-color: #8b6cff; }
  .send-row { display: flex; justify-content: flex-end; }
</style>
