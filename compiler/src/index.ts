/**
 * Public API of the Vi compiler.
 *
 *   const result = compile(source);
 *   result.files['App.tsx']   // generated React Native (Expo) code
 *   result.diagnostics        // errors and warnings, with source ranges
 *
 * compile() never throws. It is called on every keystroke in Vi Studio, so it
 * must stay fast and side-effect free.
 */
import { tokenize } from './lexer';
import { parse } from './parser';
import { generate } from './codegen';
import { link, type ProjectFiles } from './link';
import { ViError, type Diagnostic } from './diagnostics';
import type { Program } from './ast';

export type { Diagnostic, Severity } from './diagnostics';
export { ViError } from './diagnostics';
export type * from './ast';
export type { Token, TokenType } from './token';
export { VI_KEYWORDS } from './token';
export { tokenize } from './lexer';
export { parse } from './parser';
export { link, isProjectViFile, isProjectJsFile, scanJsExports, type ProjectFiles, type LinkResult } from './link';
export { pickEntry, type Entry, type GenerateOptions } from './codegen';
/** Editor intelligence (completions, hover, rename, …). See docs/ARCHITECTURE.md §5. */
export * as service from './service';

export interface CompileOptions {
  /** The file's path relative to the project root. Shown in diagnostics. Default 'main.vi'. */
  fileName?: string;
  /**
   * The other .vi files of the project (path relative to the project root → source), or a
   * reader. Used with `listFiles`.
   */
  files?: ProjectFiles;
  /**
   * Every file of the project (paths relative to the project root). When given, all the
   * project's .vi files are merged and every name is visible everywhere (no imports needed).
   */
  listFiles?: () => string[];
  /** Snippets: run the top-level container (or function) even without `main`. */
  autoMain?: boolean;
  /**
   * The file is one of the project's other files, not its entry: no "Nothing to run"
   * error when it has no `main` (it still gets every other check).
   */
  library?: boolean;
}

export interface CompileResult {
  /**
   * Generated files, keyed by path relative to the Expo project root,
   * e.g. 'App.tsx'. Empty when there is an error. The runtime library
   * (vi/runtime) is NOT included: the host copies it in once.
   */
  files: Record<string, string>;
  diagnostics: Diagnostic[];
  /** The parsed program, when parsing succeeded (used for editor features). */
  program: Program | null;
  /** True when there are no error-severity diagnostics. */
  ok: boolean;
  /** 'app' (a screen), 'console' (a main function only) or null when nothing can run. */
  kind: 'app' | 'console' | null;
  /** Other project files that were merged in (project-relative paths). */
  imports: string[];
}

export function compile(source: string, options: CompileOptions = {}): CompileResult {
  const file = options.fileName ?? 'main.vi';
  let program: Program | null = null;
  try {
    const tokens = tokenize(source);
    program = parse(tokens);
    const linked = link(program, file, options.files ?? {}, options.listFiles?.());
    const { files, diagnostics, entry } = generate(linked.program, { autoMain: options.autoMain, library: options.library });
    const withFile = [...linked.diagnostics, ...diagnostics].map((d) => ({ ...d, file: d.file ?? file }));
    const ok = !withFile.some((d) => d.severity === 'error');
    const kind = entry.container ? 'app' : entry.fn ? 'console' : null;
    // the project's JavaScript files sit next to App.tsx in the preview (App.tsx imports them)
    if (kind === 'app') Object.assign(files, linked.js);
    return { files: ok && kind ? files : {}, diagnostics: withFile, program, ok, kind, imports: linked.files };
  } catch (e) {
    const diagnostic: Diagnostic =
      e instanceof ViError
        ? e.toDiagnostic(file)
        : {
            message: `Internal compiler error: ${e instanceof Error ? e.message : String(e)}`,
            severity: 'error',
            line: 1,
            col: 1,
            endLine: 1,
            endCol: 1,
            file,
            code: 'internal',
          };
    return { files: {}, diagnostics: [diagnostic], program, ok: false, kind: null, imports: [] };
  }
}
/** Built-in words (colours, attributes, built-ins…) with docs. Single source of truth. */
export * as vocab from './vocab';
