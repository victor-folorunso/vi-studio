/**
 * The assistant: setup (hardware, runtime + model downloads), the local server, and the agent loop.
 *
 * Two separate histories:
 *   items  — what the person sees (never shrinks)
 *   ctx    — what the model sees (tool results shrink to stubs, old turns get compacted)
 */
import { api, configLoad, configSave, isTauri, listen } from '$lib/tauri';
import { MODELS, MIN_CTX, fitFor, gb, pickFiles, recommended, runtimeAsset, suggestedContext, type Hardware, type ModelTier } from '$lib/ai/catalog';
import { TOOLS, describeCall, runTool, type Proposal } from '$lib/ai/tools';
import { COMPACT_PROMPT, applyCompaction, msgTokens, repoMap, shrink, situation, systemPrompt, tokens, type ChatMsg, type ToolCall } from '$lib/ai/context';
import { errMsg } from './dialogs.svelte';
import { notify } from './ui.svelte';

export type ChatItem =
  | { kind: 'user'; text: string }
  | { kind: 'assistant'; text: string; thinking: string; streaming: boolean }
  | { kind: 'tool'; label: string; state: 'running' | 'done' | 'error'; detail: string }
  | { kind: 'proposal'; p: Proposal; state: 'pending' | 'applied' | 'rejected' }
  | { kind: 'note'; text: string };

interface DownloadProgress {
  id: string;
  done: number;
  total: number;
  state: 'running' | 'done' | 'error' | 'cancelled';
  error: string | null;
}

interface Resolved {
  repo: string;
  quant: string;
  parts: Array<{ path: string; size: number; url: string }>;
  size: number;
}

interface Prefs {
  model: string | null;
  ctx: number;
}

const MAX_STEPS = 16;
const ANSWER_TOKENS = 4096;

/** Local file name for a model part. */
const localName = (path: string) => path.split('/').pop()!;

class AiStore {
  hw = $state<Hardware | null>(null);
  runtime = $state<string | null>(null);
  models = $state<Array<{ file: string; size: number }>>([]);
  server = $state<{ port: number; key: string; model: string; ctx: number } | null>(null);
  resolved = $state<Record<string, Resolved | 'missing' | 'loading'>>({});
  downloads = $state<Record<string, DownloadProgress>>({});
  prefs = $state<Prefs>({ model: null, ctx: MIN_CTX });
  starting = $state(false);
  setupError = $state<string | null>(null);

  items = $state<ChatItem[]>([]);
  busy = $state(false);
  /** Model-side context fill, 0..1 (shown as a thin bar, nothing more). */
  fill = $state(0);
  draft = $state('');
  /** Code the person selected before pressing Ctrl+I. */
  selection = $state<{ path: string; from: number; to: number; text: string } | null>(null);
  /** Bumped to focus the chat input. */
  focusTick = $state(0);
  #ctx: ChatMsg[] = [];
  #abort: AbortController | null = null;
  #pending = new Map<Proposal, (ok: boolean) => void>();
  #loaded = false;

  async init() {
    if (this.#loaded || !isTauri) return;
    this.#loaded = true;
    try {
      const raw = await configLoad('assistant');
      if (raw) this.prefs = { ...this.prefs, ...(JSON.parse(raw) as Partial<Prefs>) };
    } catch {
      /* defaults */
    }
    await listen<DownloadProgress>('ai://download', (p) => {
      this.downloads[p.id] = p;
      if (p.state === 'done' || p.state === 'error') void this.#onDownloadEnd(p);
    });
    await this.refresh();
    try {
      this.hw = await api.aiHardware();
    } catch (e) {
      this.setupError = errMsg(e);
    }
  }

  #save() {
    void configSave('assistant', JSON.stringify(this.prefs)).catch(() => {});
  }

  async refresh() {
    try {
      const s = await api.aiStatus();
      this.runtime = s.runtime;
      this.models = s.models;
      this.server = s.server;
    } catch (e) {
      this.setupError = errMsg(e);
    }
  }

  get ready() {
    return !!this.server;
  }

  // ── Setup ─────────────────────────────────────────────────────────────────

  async resolve(m: ModelTier): Promise<Resolved | null> {
    const cur = this.resolved[m.id];
    if (cur && cur !== 'loading' && cur !== 'missing') return cur;
    this.resolved[m.id] = 'loading';
    for (const repo of m.repos) {
      try {
        const files = await api.aiHfFiles(repo);
        const pick = pickFiles(m, files);
        if (pick) {
          const r = { repo, ...pick };
          this.resolved[m.id] = r;
          return r;
        }
      } catch {
        /* next repo */
      }
    }
    this.resolved[m.id] = 'missing';
    return null;
  }

  /** Local files of a model when fully downloaded. */
  installed(m: ModelTier): string | null {
    const r = this.resolved[m.id];
    if (r && typeof r === 'object') {
      const names = r.parts.map((p) => localName(p.path));
      return names.every((n) => this.models.some((x) => x.file === n)) ? names[0] : null;
    }
    // Not resolved yet: guess from the file names on disk.
    const hit = this.models.find((x) => x.file.toLowerCase().startsWith(m.label.toLowerCase().replace(/\s+/g, '-')) || x.file.toLowerCase().includes(m.id.replace(/^qwen/, 'qwen')));
    return hit?.file ?? null;
  }

  fit(m: ModelTier) {
    if (!this.hw) return null;
    const r = this.resolved[m.id];
    return fitFor(m, this.hw, r && typeof r === 'object' ? gb(r.size) : m.approxGb, this.prefs.ctx);
  }

  get suggestion() {
    return this.hw ? recommended(this.hw) : null;
  }

  async download(m: ModelTier) {
    this.setupError = null;
    const r = await this.resolve(m);
    if (!r) return void (this.setupError = `Couldn't find ${m.label} on Hugging Face right now. Check the internet connection and try again.`);
    if (this.hw && gb(r.size) > this.hw.free_disk_gb - 2) return void (this.setupError = `Not enough disk space: ${m.label} needs ${gb(r.size).toFixed(1)} GB.`);
    if (!this.runtime) await this.installRuntime();
    for (const p of r.parts) {
      const id = `model:${m.id}:${localName(p.path)}`;
      this.downloads[id] = { id, done: 0, total: p.size, state: 'running', error: null };
      await api.aiDownload(id, p.url, `models/${localName(p.path)}`, p.size);
    }
    this.prefs.model = m.id;
    if (this.hw) this.prefs.ctx = suggestedContext(m, this.hw, gb(r.size));
    this.#save();
  }

  progressOf(m: ModelTier): { done: number; total: number; state: string; error: string | null } | null {
    const ds = Object.values(this.downloads).filter((d) => d.id.startsWith(`model:${m.id}:`));
    if (!ds.length) return null;
    const err = ds.find((d) => d.state === 'error');
    const running = ds.some((d) => d.state === 'running');
    return { done: ds.reduce((s, d) => s + d.done, 0), total: ds.reduce((s, d) => s + d.total, 0), state: err ? 'error' : running ? 'running' : ds.every((d) => d.state === 'done') ? 'done' : 'cancelled', error: err?.error ?? null };
  }

  async cancel(m: ModelTier) {
    for (const d of Object.values(this.downloads)) if (d.id.startsWith(`model:${m.id}:`) && d.state === 'running') await api.aiCancel(d.id);
  }

  async installRuntime() {
    if (!this.hw) this.hw = await api.aiHardware();
    const rel = await api.aiRuntimeRelease();
    const pick = runtimeAsset(this.hw, rel.assets.map((a) => a.path));
    if (!pick) throw new Error('No llama.cpp build for this computer was found.');
    const asset = rel.assets.find((a) => a.path === pick.name)!;
    const id = `runtime:${rel.tag}:${pick.backend}:${asset.path}`;
    this.downloads[id] = { id, done: 0, total: asset.size, state: 'running', error: null };
    await api.aiDownload(id, asset.url, `bin/${asset.path}`, asset.size);
  }

  get runtimeProgress() {
    return Object.values(this.downloads).find((d) => d.id.startsWith('runtime:')) ?? null;
  }

  async #onDownloadEnd(p: DownloadProgress) {
    if (p.state === 'error') {
      this.setupError = `Download stopped: ${p.error ?? 'unknown error'}. Press Download again to resume.`;
      return;
    }
    if (p.id.startsWith('runtime:')) {
      const [, tag, backend, ...rest] = p.id.split(':');
      try {
        this.runtime = await api.aiInstallRuntime(rest.join(':'), backend, tag);
      } catch (e) {
        this.setupError = errMsg(e);
      }
    }
    await this.refresh();
  }

  async remove(file: string) {
    try {
      await api.aiDeleteModel(file);
    } catch (e) {
      notify.error(errMsg(e));
    }
    await this.refresh();
  }

  /** Start the server with the chosen (or first downloaded) model. */
  async start(m?: ModelTier) {
    const model = m ?? MODELS.find((x) => x.id === this.prefs.model && this.installed(x)) ?? MODELS.find((x) => this.installed(x));
    const file = model && this.installed(model);
    if (!model || !file) return void (this.setupError = 'Download a model first.');
    if (!this.runtime) return void (this.setupError = 'The AI runtime is still downloading.');
    this.starting = true;
    this.setupError = null;
    try {
      const f = this.fit(model);
      this.server = await api.aiStart(file, Math.max(MIN_CTX, this.prefs.ctx), f?.gpuLayers ?? -1, f?.cpuMoe ?? false);
      this.prefs.model = model.id;
      this.#save();
    } catch (e) {
      this.setupError = errMsg(e);
    } finally {
      this.starting = false;
    }
  }

  async stopServer() {
    this.stop();
    await api.aiStop();
    this.server = null;
  }

  setContext(n: number) {
    this.prefs.ctx = Math.max(MIN_CTX, n);
    this.#save();
  }

  // ── Chat ──────────────────────────────────────────────────────────────────

  newChat() {
    this.stop();
    this.items = [];
    this.#ctx = [];
    this.fill = 0;
  }

  stop() {
    this.#abort?.abort();
    for (const [p, r] of this.#pending) {
      r(false);
      this.#pending.delete(p);
    }
  }

  answer(item: ChatItem, ok: boolean) {
    if (item.kind !== 'proposal') return;
    const p = [...this.#pending.keys()].find((x) => x === item.p || (x.path === item.p.path && x.after === item.p.after));
    if (!p) return;
    item.state = ok ? 'applied' : 'rejected';
    this.#pending.get(p)!(ok);
    this.#pending.delete(p);
  }

  #push<T extends ChatItem>(item: T): T {
    this.items.push(item);
    return this.items[this.items.length - 1] as T;
  }

  async #projectNotes(): Promise<string> {
    for (const f of ['VI.md', 'AGENTS.md']) {
      try {
        return await api.fsRead(f);
      } catch {
        /* none */
      }
    }
    return '';
  }

  /** One request to the local server. Streams into `into` when given. */
  async #complete(messages: ChatMsg[], opts: { tools: boolean; into?: Extract<ChatItem, { kind: 'assistant' }>; signal: AbortSignal; maxTokens?: number }) {
    const s = this.server!;
    const body = {
      model: 'local',
      messages: messages.map(({ stubbed: _s, ...m }) => m),
      tools: opts.tools ? TOOLS : undefined,
      stream: true,
      stream_options: { include_usage: true },
      max_tokens: opts.maxTokens ?? ANSWER_TOKENS,
      temperature: 0.6,
      top_p: 0.95,
      cache_prompt: true,
    };
    const res = await fetch(`http://127.0.0.1:${s.port}/v1/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${s.key}` },
      body: JSON.stringify(body),
      signal: opts.signal,
    });
    if (!res.ok || !res.body) throw new Error(`The model server answered ${res.status}: ${(await res.text().catch(() => '')).slice(0, 300)}`);
    const reader = res.body.getReader();
    const dec = new TextDecoder();
    let buf = '';
    let content = '';
    let promptTokens = 0;
    const calls: ToolCall[] = [];
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      let nl: number;
      while ((nl = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, nl).trim();
        buf = buf.slice(nl + 1);
        if (!line.startsWith('data:')) continue;
        const data = line.slice(5).trim();
        if (data === '[DONE]') continue;
        let j: { choices?: Array<{ delta?: { content?: string; reasoning_content?: string; tool_calls?: Array<{ index: number; id?: string; function?: { name?: string; arguments?: string } }> } }>; usage?: { prompt_tokens?: number } };
        try {
          j = JSON.parse(data);
        } catch {
          continue;
        }
        if (j.usage?.prompt_tokens) promptTokens = j.usage.prompt_tokens;
        const d = j.choices?.[0]?.delta;
        if (!d) continue;
        if (d.content) {
          content += d.content;
          if (opts.into) opts.into.text = stripThink(content);
        }
        if (d.reasoning_content && opts.into) opts.into.thinking += d.reasoning_content;
        for (const tc of d.tool_calls ?? []) {
          const c = (calls[tc.index] ??= { id: tc.id ?? `call_${tc.index}_${Date.now()}`, type: 'function', function: { name: '', arguments: '' } });
          if (tc.id) c.id = tc.id;
          if (tc.function?.name) c.function.name += tc.function.name;
          if (tc.function?.arguments) c.function.arguments += tc.function.arguments;
        }
      }
    }
    return { content: stripThink(content), calls: calls.filter(Boolean), promptTokens };
  }

  /** Squeeze the model context when it is getting full (the person never sees this). */
  async #fit(system: ChatMsg, signal: AbortSignal) {
    const budget = (this.server?.ctx ?? MIN_CTX) - ANSWER_TOKENS - 512;
    const fixed = msgTokens(system);
    const used = shrink(this.#ctx, budget - fixed) + fixed;
    this.fill = Math.min(1, used / budget);
    if (used < budget * 0.78 || this.#ctx.length < 4) return;
    try {
      const r = await this.#complete([system, ...this.#ctx, { role: 'user', content: COMPACT_PROMPT }], { tools: false, signal, maxTokens: 900 });
      if (r.content.trim()) this.#ctx = applyCompaction(this.#ctx, r.content);
    } catch {
      // Fallback: keep only the latest turn.
      this.#ctx = applyCompaction(this.#ctx, '(The earlier conversation was dropped to save room.)');
    }
    this.fill = Math.min(1, (this.#ctx.reduce((s, m) => s + msgTokens(m), 0) + fixed) / budget);
  }

  async send(text: string, selection: string | null = null) {
    text = text.trim();
    if (!text || this.busy) return;
    if (!this.server) await this.start();
    if (!this.server) return;
    this.busy = true;
    this.#push({ kind: 'user', text });
    const abort = (this.#abort = new AbortController());
    const budget = this.server.ctx;
    try {
      const notes = await this.#projectNotes();
      const map = repoMap(text, Math.round(Math.min(3000, budget * 0.08)));
      // The system message is identical on every call of a session → prompt cache hits.
      const system: ChatMsg = { role: 'system', content: systemPrompt(notes) };
      this.#ctx.push({ role: 'user', content: `${text}\n\n<context>\n${situation(selection)}\n\nProject files:\n${map}\n</context>` });
      for (let step = 0; step < MAX_STEPS; step++) {
        await this.#fit(system, abort.signal);
        const reply = this.#push<Extract<ChatItem, { kind: 'assistant' }>>({ kind: 'assistant', text: '', thinking: '', streaming: true });
        const r = await this.#complete([system, ...this.#ctx], { tools: true, into: reply, signal: abort.signal });
        reply.streaming = false;
        if (!reply.text.trim() && !reply.thinking.trim()) this.items.splice(this.items.indexOf(reply), 1);
        if (r.promptTokens) this.fill = Math.min(1, r.promptTokens / (budget - ANSWER_TOKENS));
        this.#ctx.push({ role: 'assistant', content: r.content, tool_calls: r.calls.length ? r.calls : undefined });
        if (!r.calls.length) break;
        for (const c of r.calls) {
          let args: Record<string, unknown> = {};
          let bad = false;
          try {
            args = c.function.arguments.trim() ? JSON.parse(c.function.arguments) : {};
          } catch {
            bad = true;
          }
          const chip = this.#push<Extract<ChatItem, { kind: 'tool' }>>({ kind: 'tool', label: describeCall(c.function.name, args), state: 'running', detail: '' });
          let result: string;
          if (bad) {
            result = 'The arguments were not valid JSON. Call the tool again with a JSON object.';
            chip.state = 'error';
          } else {
            try {
              result = await runTool(c.function.name, args, {
                approve: (p) =>
                  new Promise<boolean>((resolve) => {
                    this.#pending.set(p, resolve);
                    this.#push({ kind: 'proposal', p, state: 'pending' });
                  }),
              });
              chip.state = 'done';
            } catch (e) {
              result = `Error: ${errMsg(e)}`;
              chip.state = 'error';
            }
          }
          chip.detail = result.length > 600 ? result.slice(0, 600) + '…' : result;
          this.#ctx.push({ role: 'tool', tool_call_id: c.id, content: result });
          if (abort.signal.aborted) break;
        }
        if (step === MAX_STEPS - 1) this.#push({ kind: 'note', text: 'Stopped after many steps. Say "continue" to let it keep going.' });
      }
    } catch (e) {
      if (!abort.signal.aborted) {
        this.#push({ kind: 'note', text: `Something went wrong: ${errMsg(e)}` });
        if (/Failed to fetch|NetworkError|ECONNREFUSED/i.test(errMsg(e))) {
          await this.refresh();
          if (!this.server) this.#push({ kind: 'note', text: 'The model server stopped. Start it again from the assistant panel.' });
        }
      } else this.#push({ kind: 'note', text: 'Stopped.' });
    } finally {
      for (const it of this.items) if (it.kind === 'assistant') it.streaming = false;
      this.busy = false;
      this.#abort = null;
    }
  }

  /** Tokens the stable prefix takes (shown in setup so people see why 32k is the minimum). */
  get prefixTokens() {
    return tokens(systemPrompt(''));
  }
}

/** Some models put their reasoning inline in <think> tags. */
function stripThink(s: string): string {
  return s.replace(/<think>[\s\S]*?(<\/think>|$)/g, '').replace(/^\s+/, '');
}

export const ai = new AiStore();
