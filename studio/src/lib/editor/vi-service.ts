/**
 * UI-thread client for the Vi language worker (vi.worker.ts).
 *
 * - `compile(model, fileName)`: sends the model's current text and resolves with the compile result
 *   for exactly that version, or `null` when a newer version superseded it.
 * - `query(model, method, args, token)`: asks the worker's document for the model's current version.
 *   Any pending text for the model is flushed first (the worker handles messages in order), so answers
 *   always match what is on screen. Resolves `{ ok: false, reason: 'cancelled' }` when the version moved
 *   on or Monaco cancelled the request, and `'unavailable'` when there is no worker (callers then use
 *   the synchronous service on the UI thread).
 */
import type { monaco } from './monaco';
import type { compile, service } from '@vi/compiler';
import ViWorker from './vi.worker?worker';

type Svc = typeof service;
export type ServiceMethod =
  | 'getCompletions'
  | 'getHover'
  | 'getSignatureHelp'
  | 'getDefinition'
  | 'getReferences'
  | 'getDocumentHighlights'
  | 'prepareRename'
  | 'getRenameEdits'
  | 'getDocumentSymbols'
  | 'getCodeActions'
  | 'getSemanticTokens'
  | 'getColors'
  | 'format'
  | 'getFoldingRanges';
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type ServiceArgs<M extends ServiceMethod> = Svc[M] extends (doc: any, ...a: infer A) => any ? A : never;
export type ServiceResult<M extends ServiceMethod> = ReturnType<Svc[M]>;
export type QueryOutcome<T> = { ok: true; value: T } | { ok: false; reason: 'cancelled' | 'unavailable' };
export type CompileResult = ReturnType<typeof compile>;
export type WorkerSymbols = ReturnType<Svc['getDocumentSymbols']>;
export interface CompileOutcome {
  result: CompileResult;
  symbols: WorkerSymbols;
  version: number;
}

interface PendingQuery {
  uri: string;
  version: number;
  resolve: (o: QueryOutcome<unknown>) => void;
}
interface PendingCompile {
  version: number;
  resolve: (o: CompileOutcome | null) => void;
}

const QUERY_TIMEOUT_MS = 3000;

class ViServiceClient {
  #worker: Worker | null = null;
  #ready = false;
  #failed = false;
  #nextId = 1;
  /** Version last sent to the worker per model URI. */
  #sent = new Map<string, number>();
  #queries = new Map<number, PendingQuery>();
  #compiles = new Map<string, PendingCompile[]>();

  constructor() {
    if (typeof window === 'undefined' || typeof Worker === 'undefined') {
      this.#failed = true;
      return;
    }
    try {
      const w = new ViWorker();
      w.onmessage = (e) => this.#onMessage(e.data);
      w.onerror = (e) => {
        console.warn('[vi worker] failed; using the UI-thread service', e.message);
        this.#fail();
      };
      this.#worker = w;
    } catch (e) {
      console.warn('[vi worker] could not start; using the UI-thread service', e);
      this.#failed = true;
    }
  }

  /** True once the worker answered its first message. */
  get ready() {
    return this.#ready && !this.#failed;
  }
  /** False when the worker can't be used at all (then don't wait for it). */
  get available() {
    return !this.#failed && !!this.#worker;
  }

  #fail() {
    this.#failed = true;
    this.#ready = false;
    try {
      this.#worker?.terminate();
    } catch {
      /* ignore */
    }
    this.#worker = null;
    for (const q of this.#queries.values()) q.resolve({ ok: false, reason: 'unavailable' });
    this.#queries.clear();
    for (const list of this.#compiles.values()) for (const c of list) c.resolve(null);
    this.#compiles.clear();
  }

  #onMessage(m: { type: string; [k: string]: unknown }) {
    if (m.type === 'ready') {
      this.#ready = true;
      return;
    }
    if (m.type === 'result') {
      const q = this.#queries.get(m.id as number);
      if (!q) return;
      this.#queries.delete(m.id as number);
      q.resolve(m.cancelled ? { ok: false, reason: 'cancelled' } : { ok: true, value: m.value });
      return;
    }
    if (m.type === 'compiled') {
      const uri = m.uri as string;
      const version = m.version as number;
      const list = this.#compiles.get(uri) ?? [];
      const keep: PendingCompile[] = [];
      for (const c of list) {
        if (c.version === version) c.resolve(m.cancelled ? null : { result: m.result as CompileResult, symbols: (m.symbols as WorkerSymbols) ?? [], version });
        else if (c.version < version) c.resolve(null);
        else keep.push(c);
      }
      if (keep.length) this.#compiles.set(uri, keep);
      else this.#compiles.delete(uri);
    }
  }

  /** Send the model's text for its current version, if the worker doesn't have it yet. */
  #sync(model: monaco.editor.ITextModel, fileName?: string) {
    const uri = model.uri.toString();
    const version = model.getVersionId();
    if (this.#sent.get(uri) === version) return { uri, version };
    this.#sent.set(uri, version);
    // Project-relative path (imports resolve against it); vi-project:/lib/x.vi → lib/x.vi
    const name = fileName ?? decodeURIComponent(model.uri.path.replace(/^\/+/, ''));
    this.#worker!.postMessage({ type: 'update', uri, version, text: model.getValue(), fileName: name || 'main.vi' });
    // Older pending queries for this model can't be answered any more.
    for (const [id, q] of this.#queries)
      if (q.uri === uri && q.version !== version) {
        this.#queries.delete(id);
        this.#worker!.postMessage({ type: 'cancel', id });
        q.resolve({ ok: false, reason: 'cancelled' });
      }
    return { uri, version };
  }

  compile(model: monaco.editor.ITextModel, fileName: string): Promise<CompileOutcome | null> {
    if (!this.available) return Promise.resolve(null);
    const { uri, version } = this.#sync(model, fileName);
    return new Promise((resolve) => {
      const list = this.#compiles.get(uri) ?? [];
      // Only the newest compile matters: older waiters resolve null.
      for (const c of list) if (c.version < version) c.resolve(null);
      this.#compiles.set(uri, [...list.filter((c) => c.version >= version), { version, resolve }]);
      this.#worker!.postMessage({ type: 'compile', uri, version });
    });
  }

  query<M extends ServiceMethod>(
    model: monaco.editor.ITextModel,
    method: M,
    args: ServiceArgs<M>,
    token?: monaco.CancellationToken,
  ): Promise<QueryOutcome<ServiceResult<M>>> {
    if (!this.ready || model.isDisposed()) return Promise.resolve({ ok: false, reason: 'unavailable' });
    const { uri, version } = this.#sync(model);
    const id = this.#nextId++;
    return new Promise((resolve) => {
      const done = (o: QueryOutcome<unknown>) => {
        clearTimeout(timer);
        sub?.dispose();
        resolve(o as QueryOutcome<ServiceResult<M>>);
      };
      const cancel = () => {
        if (!this.#queries.delete(id)) return;
        this.#worker?.postMessage({ type: 'cancel', id });
        done({ ok: false, reason: 'cancelled' });
      };
      const timer = setTimeout(cancel, QUERY_TIMEOUT_MS);
      const sub = token?.onCancellationRequested(cancel);
      this.#queries.set(id, { uri, version, resolve: done });
      this.#worker!.postMessage({ type: 'query', id, uri, version, method, args });
    });
  }

  /** The project's .vi files for imports (path → text; null removes). Kept on this side too for the UI-thread fallback. */
  readonly files = new Map<string, string>();
  setFiles(files: Record<string, string | null>, replace = false) {
    if (replace) this.files.clear();
    for (const [p, t] of Object.entries(files)) {
      if (t === null) this.files.delete(p);
      else this.files.set(p, t);
    }
    this.#worker?.postMessage({ type: 'files', files, replace });
  }

  /** The files in the project's assets folder, for completing asset paths. */
  setAssets(assets: string[]) {
    this.#worker?.postMessage({ type: 'assets', assets });
  }

  close(uri: string) {
    this.#sent.delete(uri);
    this.#worker?.postMessage({ type: 'close', uri });
  }
}

export const viService = new ViServiceClient();
