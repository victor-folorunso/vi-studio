/**
 * Monaco, bundled locally (offline). We load the editor core with all its
 * contributions (find, folding, multi-cursor, quick access…) plus a few
 * Monarch-only languages; no TypeScript/JSON language workers are needed.
 */
import 'monaco-editor/esm/vs/editor/edcore.main.js';
import 'monaco-editor/esm/vs/basic-languages/markdown/markdown.contribution.js';
import 'monaco-editor/esm/vs/basic-languages/typescript/typescript.contribution.js';
import 'monaco-editor/esm/vs/basic-languages/javascript/javascript.contribution.js';
import 'monaco-editor/esm/vs/basic-languages/css/css.contribution.js';
import 'monaco-editor/esm/vs/basic-languages/html/html.contribution.js';
import * as monaco from 'monaco-editor/esm/vs/editor/editor.api';
import EditorWorker from 'monaco-editor/esm/vs/editor/editor.worker?worker';

(self as unknown as { MonacoEnvironment: monaco.Environment }).MonacoEnvironment = {
  getWorker: () => new EditorWorker(),
};

// When an editor is closed, Monaco cancels its pending delays (hover, suggestions) by rejecting
// their promises with a "Canceled" error that nothing waits for. It is expected and harmless, but
// the browser reports it as an uncaught error and buries real ones. Hide only that error.
if (typeof window !== 'undefined') {
  window.addEventListener('unhandledrejection', (e) => {
    const r = e.reason as { name?: unknown; message?: unknown } | null;
    if (r && r.name === 'Canceled' && r.message === 'Canceled') e.preventDefault();
  });
}

export { monaco };
export type Monaco = typeof monaco;

/** Monaco language id for a file path. */
export function languageFor(path: string): string {
  const ext = path.slice(path.lastIndexOf('.') + 1).toLowerCase();
  switch (ext) {
    case 'vi':
      return 'vi';
    case 'md':
      return 'markdown';
    case 'ts':
    case 'tsx':
      return 'typescript';
    case 'js':
    case 'jsx':
    case 'mjs':
    case 'json':
      return 'javascript';
    case 'css':
      return 'css';
    case 'html':
      return 'html';
    default:
      return 'plaintext';
  }
}
