/**
 * Type-check a generated App.tsx in memory against a stub of the runtime (runtime.d.ts.txt)
 * and a minimal React declaration, using the TypeScript compiler API.
 */
import ts from 'typescript';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { scanJsExports } from '../../src/link';

const here = dirname(fileURLToPath(import.meta.url));
const RUNTIME = readFileSync(join(here, 'runtime.d.ts.txt'), 'utf8');

const REACT = `
declare global {
  namespace JSX {
    interface Element { readonly __jsx: true }
    interface IntrinsicElements { [name: string]: any }
    interface ElementChildrenAttribute { children: {} }
    interface IntrinsicAttributes { key?: string | number }
  }
  function require(path: string): any;
}
export type ReactNode = string | number | boolean | null | undefined | JSX.Element | ReactNode[];
export type ComponentType<P = {}> = (props: P) => JSX.Element | null;
declare const React: {
  createElement(type: any, props: any, ...children: any[]): JSX.Element;
  Fragment: any;
};
export default React;
`;

const ROOT = '/app';
const virtual: Record<string, string> = {
  [`${ROOT}/vi/runtime.d.ts`]: RUNTIME,
  [`${ROOT}/node_modules/react/index.d.ts`]: REACT,
  [`${ROOT}/node_modules/react/package.json`]: '{"name":"react","version":"18.0.0","types":"index.d.ts"}',
};

const options: ts.CompilerOptions = {
  strict: true,
  noEmit: true,
  jsx: ts.JsxEmit.React,
  target: ts.ScriptTarget.ES2022,
  module: ts.ModuleKind.ESNext,
  moduleResolution: ts.ModuleResolutionKind.Bundler,
  esModuleInterop: true,
  lib: ['lib.es2022.d.ts'],
  types: [],
  skipLibCheck: true,
};

/**
 * Semantic + syntactic errors of the generated file, formatted as `line:col message`.
 * `jsFiles` are the project's .js / .ts / .tsx files (path → text): App.tsx imports them, and each is
 * stood in for by a declaration of its exports (their own code isn't checked here).
 */
export function typecheckApp(code: string, jsFiles: Record<string, string> = {}): string[] {
  const files: Record<string, string> = { ...virtual, [`${ROOT}/App.tsx`]: code };
  const known: Record<string, string> = {
    react: `${ROOT}/node_modules/react/index.d.ts`,
    './vi/runtime': `${ROOT}/vi/runtime.d.ts`,
  };
  for (const [path, text] of Object.entries(jsFiles)) {
    const mod = './' + path.replace(/\.(jsx?|tsx?)$/i, '');
    const dts = `${ROOT}/${mod.slice(2)}.d.ts`;
    files[dts] = scanJsExports(text, path).map((e) => `export declare const ${e.name}: any;`).join('\n') + '\nexport {};\n';
    known[mod] = dts;
  }
  const host = ts.createCompilerHost(options);
  const norm = (f: string) => f.replace(/\\/g, '/').replace(/^[A-Za-z]:/, '');
  const origGet = host.getSourceFile.bind(host);
  host.getSourceFile = (fileName, lang, onError, create) => {
    const text = files[norm(fileName)];
    if (text !== undefined) return ts.createSourceFile(fileName, text, lang, true);
    return origGet(fileName, lang, onError, create);
  };
  const origExists = host.fileExists.bind(host);
  host.fileExists = (f) => files[norm(f)] !== undefined || origExists(f);
  const origRead = host.readFile.bind(host);
  host.readFile = (f) => files[norm(f)] ?? origRead(f);
  host.getCurrentDirectory = () => ROOT;
  host.resolveModuleNames = (names) =>
    names.map((n) => (known[n] ? { resolvedFileName: known[n]!, extension: ts.Extension.Dts } : undefined));

  const program = ts.createProgram([`${ROOT}/App.tsx`], options, host);
  const diags = ts.getPreEmitDiagnostics(program);
  return diags.map((d) => {
    const msg = ts.flattenDiagnosticMessageText(d.messageText, '\n');
    if (!d.file || d.start === undefined) return msg;
    const { line, character } = d.file.getLineAndCharacterOfPosition(d.start);
    return `${norm(d.file.fileName)}:${line + 1}:${character + 1} ${msg}`;
  });
}

/** Syntax-only check: does it parse as TSX? */
export function syntaxErrors(code: string): string[] {
  const out = ts.transpileModule(code, {
    reportDiagnostics: true,
    fileName: 'App.tsx',
    compilerOptions: { jsx: ts.JsxEmit.React, target: ts.ScriptTarget.ES2022 },
  });
  return (out.diagnostics ?? []).map((d) => ts.flattenDiagnosticMessageText(d.messageText, '\n'));
}
