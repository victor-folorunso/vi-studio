/**
 * Documents: one parsed snapshot per edit, with error-tolerant parsing.
 *
 * When the file doesn't parse, the broken logical line (and any block indented
 * under it) is blanked and the parse retried, a few times. Blanking keeps line
 * and column numbers, so the recovered Program's locations match the source.
 * `ViDocument.program` stays null in that case (as the contract says); the
 * services use the recovered program from the internal state.
 */
import type { Program } from '../ast';
import { generate } from '../codegen';
import { link, type ProjectFiles } from '../link';
import { ViError, type Diagnostic } from '../diagnostics';
import { tokenize } from '../lexer';
import { parse } from '../parser';
import type { ViDocument } from './index';
import { logicalEnd, scan, splitLines, type Scan } from './scan';
import { buildSymbols, type SymbolTable } from './symbols';

export interface DocState {
  lines: string[];
  scan: Scan;
  /** The real program, or the recovered one (never null). */
  program: Program;
  parsed: boolean;
  /** Lines blanked to recover (1-based). */
  blanked: Set<number>;
  eol: string;
  symbolsCache: SymbolTable | null;
  /** Definitions from the project's other files (null for a file on its own). */
  external: Program | null;
  /** Lines of the other files, for showing their source in hovers. */
  externalLines?: Map<string, string[]>;
  /** The options the document was built with (file name, project files). */
  opts?: DocumentOptions;
}

export interface DocumentOptions {
  /** This file's path relative to the project root. Default 'main.vi'. */
  fileName?: string;
  /** The project's other .vi files, so their names resolve here. */
  files?: ProjectFiles;
  /**
   * Every .vi file in the project (project-relative). When given, every file sees every
   * other file's names (no imports needed), and import paths complete from it.
   */
  listFiles?: () => string[];
  /** Every file in the project's assets folder (project-relative, like 'assets/cat.png'), for completing asset paths. */
  listAssets?: () => string[];
  /** A file that is not the one that runs: no "Nothing to run" error. */
  library?: boolean;
}

/** The project's other files' definitions (what link() added), with the text of their files. */
function linkExternal(program: Program, opts: DocumentOptions): { linked: Program; external: Program | null; lines: Map<string, string[]>; diagnostics: Diagnostic[] } {
  if (!opts.listFiles || !opts.files) return { linked: program, external: null, lines: new Map(), diagnostics: [] };
  const fileName = opts.fileName ?? 'main.vi';
  const r = link(program, fileName, opts.files, opts.listFiles?.());
  const own = new Set([...program.variables, ...program.functions, ...program.containers]);
  const shown = (x: { name: string }) => !own.has(x as never);
  const external: Program = {
    // another file's config: (its languages and products are names here too)
    imports: [], main: null, config: program.config ? null : r.program.config ?? null,
    variables: r.program.variables.filter(shown),
    functions: r.program.functions.filter(shown),
    containers: r.program.containers.filter(shown),
    // another file's themes: (only one file may have one)
    themes: program.themes ? null : r.program.themes ?? null,
    js: r.program.js ?? [],
  };
  const read = typeof opts.files === 'function' ? opts.files : (p: string) => (opts.files as Record<string, string>)[p];
  const lines = new Map<string, string[]>();
  for (const f of r.files) {
    const text = read(f);
    if (typeof text === 'string') lines.set(f, splitLines(text));
  }
  return { linked: r.program, external, lines, diagnostics: r.diagnostics.filter((x) => !x.file || x.file === fileName) };
}

const EMPTY: Program = { imports: [], variables: [], functions: [], containers: [], main: null, config: null };
const MAX_ATTEMPTS = 25;

function indentOf(s: string): number {
  let i = 0;
  while (i < s.length && (s[i] === ' ' || s[i] === '\t')) i++;
  return i;
}
function isBlank(s: string): boolean {
  return indentOf(s) === s.length;
}

function recover(lines: string[], scanned: Scan): { program: Program; blanked: Set<number> } {
  const work = lines.slice();
  const blanked = new Set<number>();
  const n = work.length;
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    let err: unknown;
    try {
      return { program: parse(tokenize(work.join('\n'))), blanked };
    } catch (e) {
      err = e;
    }
    if (!(err instanceof ViError)) break;
    let L = Math.min(Math.max(err.loc.line, 1), n);
    while (L > 1 && isBlank(work[L - 1])) L--;
    const start = scanned.info[L]?.logicalStart ?? L;
    let end = Math.max(L, logicalEnd(scanned, start));
    const ind = indentOf(lines[start - 1]);
    // everything indented under it (its block, if it was a header)
    let k = end + 1;
    while (k <= n && (isBlank(work[k - 1]) || indentOf(work[k - 1]) > ind)) k++;
    end = k - 1;
    let changed = false;
    for (let l = start; l <= end; l++) {
      if (work[l - 1] !== '') {
        work[l - 1] = '';
        changed = true;
      }
      blanked.add(l);
    }
    if (!changed) break;
    // A control block (if/else/for/while) needs a body: keep a harmless `0` statement there,
    // so the block (and its loop variable) survives.
    if (ind > 0) {
      for (let h = start - 1; h >= 1; h--) {
        const text = work[h - 1];
        if (isBlank(text)) continue;
        if (indentOf(text) < ind) {
          if (/^\s*(if|else|for|while)\b.*:\s*(<#.*)?$/.test(text)) work[start - 1] = ' '.repeat(ind) + '0';
          break;
        }
        if (indentOf(text) === ind) break;
      }
    }
  }
  return { program: EMPTY, blanked };
}

export function buildDocument(source: string, opts: DocumentOptions = {}): ViDocument {
  const lines = splitLines(source);
  const scanned = scan(source, lines);
  const eol = source.includes('\r\n') ? '\r\n' : '\n';
  let program: Program | null = null;
  let diagnostics: Diagnostic[] = [];
  let state: DocState;
  try {
    program = parse(tokenize(source));
  } catch (e) {
    diagnostics = [toDiagnostic(e)];
  }
  const fileName = opts.fileName ?? 'main.vi';
  if (program) {
    const ext = safeLink(program, opts);
    try {
      diagnostics = [...ext.diagnostics, ...generate(ext.linked, { library: opts.library }).diagnostics.filter((x) => !x.file || x.file === fileName)];
    } catch {
      diagnostics = [];
    }
    state = { lines, scan: scanned, program, parsed: true, blanked: new Set(), eol, symbolsCache: null, external: ext.external, externalLines: ext.lines, opts };
  } else {
    const r = recover(lines, scanned);
    const ext = safeLink(r.program, opts);
    state = { lines, scan: scanned, program: r.program, parsed: false, blanked: r.blanked, eol, symbolsCache: null, external: ext.external, externalLines: ext.lines, opts };
  }
  // Build the symbol table now, so every query stays fast (one build per edit).
  try {
    state.symbolsCache = buildSymbols(state.program, scanned, state.external);
  } catch {
    state.symbolsCache = null;
  }
  return { source, program, diagnostics, internal: state };
}

function safeLink(program: Program, opts: DocumentOptions): ReturnType<typeof linkExternal> {
  try {
    return linkExternal(program, opts);
  } catch {
    return { linked: program, external: null, lines: new Map(), diagnostics: [] };
  }
}

function toDiagnostic(e: unknown): Diagnostic {
  if (e instanceof ViError) return e.toDiagnostic();
  return {
    message: `Internal compiler error: ${e instanceof Error ? e.message : String(e)}`,
    severity: 'error',
    line: 1,
    col: 1,
    endLine: 1,
    endCol: 1,
    code: 'internal',
  };
}

/** The document's internal state (rebuilt if the document didn't come from createDocument). */
export function stateOf(doc: ViDocument): DocState {
  const s = doc.internal as DocState | undefined;
  if (s && typeof s === 'object' && 'scan' in s) return s;
  const fresh = buildDocument(doc.source ?? '').internal as DocState;
  try {
    (doc as { internal: unknown }).internal = fresh;
  } catch {
    /* frozen */
  }
  return fresh;
}

export function symbolsOf(doc: ViDocument): SymbolTable {
  const s = stateOf(doc);
  if (!s.symbolsCache) s.symbolsCache = buildSymbols(s.program, s.scan, s.external);
  return s.symbolsCache;
}
