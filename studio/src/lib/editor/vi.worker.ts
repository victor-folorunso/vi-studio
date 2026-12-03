/// <reference lib="webworker" />
/**
 * Vi language worker: keeps one ViDocument per model version off the UI thread.
 *
 * Protocol (all messages are plain data):
 *   → { type: 'update', uri, version, text, fileName }   store the newest text (cheap; the document is built lazily)
 *   → { type: 'compile', uri, version }                    compile() + createDocument(); replies 'compiled'
 *   → { type: 'query', id, uri, version, method, args }    answer from the document of that version; replies 'result'
 *   → { type: 'cancel', id }                               drop a query that hasn't been answered yet
 *   → { type: 'close', uri }
 *   → { type: 'files', files, replace? }                  project .vi files (path → text) for imports
 *   → { type: 'assets', assets }                          files in assets/ (project-relative) for asset completions
 *   ← { type: 'ready' }
 *   ← { type: 'compiled', uri, version, cancelled?, result?, symbols? }
 *   ← { type: 'result', id, cancelled?, value? }
 *
 * Cancellation is by version: a compile or query for a version that is no longer the newest
 * one the worker has seen is answered with `cancelled: true`. Compiles are deferred one task
 * so a burst of updates only builds the last one.
 */
import { compile, service } from '@vi/compiler';
import { isLibraryFile } from './entry';

type ViDocument = ReturnType<typeof service.createDocument>;

interface Entry {
  version: number;
  text: string;
  fileName: string;
  doc: ViDocument | null;
}

const docs = new Map<string, Entry>();
/** The project's .vi files by project-relative path (open editors keep theirs current). */
const projectFiles = new Map<string, string>();
const PLAYGROUND = 'playground.vi';
/** Files in the project's assets folder (project-relative), for completing asset paths. */
let projectAssets: string[] = [];
const readFile = (p: string) => projectFiles.get(p) ?? projectFiles.get([...projectFiles.keys()].find((k) => k.toLowerCase() === p.toLowerCase()) ?? '') ?? null;

/** Another file changed: documents that may import it are rebuilt on next use. */
function invalidate(except?: string) {
  for (const [uri, e] of docs) if (uri !== except) e.doc = null;
}
const cancelled = new Set<number>();
const scope = self as unknown as DedicatedWorkerGlobalScope;

/** Service methods callable from the UI thread; all take the document first. */
const METHODS = new Set([
  'getCompletions',
  'getHover',
  'getSignatureHelp',
  'getDefinition',
  'getReferences',
  'getDocumentHighlights',
  'prepareRename',
  'getRenameEdits',
  'getDocumentSymbols',
  'getCodeActions',
  'getSemanticTokens',
  'getColors',
  'format',
  'getFoldingRanges',
]);

function docOf(e: Entry): ViDocument {
  if (!e.doc) {
    try {
      e.doc = service.createDocument(e.text, { fileName: e.fileName, files: readFile, listFiles: e.fileName === PLAYGROUND ? undefined : () => [...projectFiles.keys()], listAssets: () => projectAssets, library: isLibraryFile(e.fileName, (p) => readFile(p) !== null) });
    } catch {
      e.doc = { source: e.text, program: null, diagnostics: [], internal: null };
    }
  }
  return e.doc;
}

function runCompile(uri: string, version: number) {
  const e = docs.get(uri);
  if (!e || e.version !== version) {
    scope.postMessage({ type: 'compiled', uri, version, cancelled: true });
    return;
  }
  let result: ReturnType<typeof compile>;
  try {
    result = compile(e.text, { fileName: e.fileName, files: readFile, listFiles: e.fileName === PLAYGROUND ? undefined : () => [...projectFiles.keys()], autoMain: e.fileName === PLAYGROUND, library: isLibraryFile(e.fileName, (p) => readFile(p) !== null) });
  } catch (err) {
    const message = `Compiler crashed: ${err instanceof Error ? err.message : String(err)}`;
    result = { files: {}, ok: false, program: null, kind: null, imports: [], diagnostics: [{ message, severity: 'error', line: 1, col: 1, endLine: 1, endCol: 2, code: 'internal' }] };
  }
  let symbols: ReturnType<typeof service.getDocumentSymbols> = [];
  try {
    symbols = service.getDocumentSymbols(docOf(e));
  } catch {
    /* outline stays empty */
  }
  try {
    scope.postMessage({ type: 'compiled', uri, version, result, symbols });
  } catch {
    // Unclonable program (shouldn't happen: the AST is plain data). Send without it.
    scope.postMessage({ type: 'compiled', uri, version, result: { ...result, program: null }, symbols });
  }
}

scope.onmessage = (ev: MessageEvent) => {
  const m = ev.data;
  switch (m?.type) {
    case 'update': {
      const prev = docs.get(m.uri);
      if (prev && prev.version === m.version && prev.text === m.text) return;
      const fileName = m.fileName ?? 'main.vi';
      docs.set(m.uri, { version: m.version, text: m.text, fileName, doc: null });
      if (fileName !== PLAYGROUND && projectFiles.get(fileName) !== m.text) {
        projectFiles.set(fileName, m.text);
        invalidate(m.uri);
      }
      return;
    }
    case 'files': {
      if (m.replace) projectFiles.clear();
      for (const [p, text] of Object.entries(m.files as Record<string, string | null>)) {
        if (text === null) projectFiles.delete(p);
        else projectFiles.set(p, text);
      }
      invalidate();
      return;
    }
    case 'assets':
      projectAssets = Array.isArray(m.assets) ? m.assets : [];
      return;
    case 'compile':
      setTimeout(() => runCompile(m.uri, m.version), 0);
      return;
    case 'query': {
      if (cancelled.delete(m.id)) return scope.postMessage({ type: 'result', id: m.id, cancelled: true });
      const e = docs.get(m.uri);
      if (!e || e.version !== m.version || !METHODS.has(m.method)) return scope.postMessage({ type: 'result', id: m.id, cancelled: true });
      let value: unknown = null;
      try {
        const f = (service as unknown as Record<string, (...a: unknown[]) => unknown>)[m.method];
        value = f(docOf(e), ...(m.args ?? []));
      } catch {
        value = null;
      }
      scope.postMessage({ type: 'result', id: m.id, value });
      return;
    }
    case 'cancel':
      cancelled.add(m.id);
      if (cancelled.size > 500) cancelled.clear();
      return;
    case 'close':
      docs.delete(m.uri);
      return;
  }
};

scope.postMessage({ type: 'ready' });
