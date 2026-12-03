/**
 * Multi-file projects: merge the project's files into one Program.
 *
 * Every name is visible in every file of the project: pass the list of project files (`all`) and
 * they are all merged, no import lines needed. A name may be defined in only one file. Without a
 * list, the file is compiled on its own. Import lines are only for code from the internet
 * (`from "https://…" import a`), which is not supported yet.
 * Every location from another file carries `file`, so diagnostics point at the right file.
 */
import type { ContainerDef, JsExport, Loc, Program } from './ast';
import type { Diagnostic } from './diagnostics';
import { tokenize } from './lexer';
import { parse } from './parser';

/** Project files by path relative to the project root ('src/helpers.vi'), or a reader. */
export type ProjectFiles = Record<string, string> | ((path: string) => string | null | undefined);

export interface LinkResult {
  program: Program;
  diagnostics: Diagnostic[];
  /** Other files that were merged (project-relative). */
  files: string[];
  /** Top-level name → the file that defines it (this file's own names map to it too). */
  owners: Map<string, string>;
  /** The project's .js / .ts / .tsx files (path → text), copied into the preview next to App.tsx. */
  js: Record<string, string>;
}

/** A .vi file that belongs to the project (not the playground, not inside .vi/, node_modules…). */
export function isProjectViFile(path: string): boolean {
  const p = norm(path).toLowerCase();
  if (!p.endsWith('.vi')) return false;
  if (p === 'playground.vi') return false;
  return !p.split('/').some((seg) => seg === '.vi' || seg === 'node_modules' || seg === '.git' || seg === '.expo');
}

/** A JavaScript / TypeScript file of the project (src/**), which joins it like a .vi file (piece 32). */
export function isProjectJsFile(path: string): boolean {
  const p = norm(path).toLowerCase();
  if (!/\.(js|jsx|ts|tsx)$/.test(p) || p.endsWith('.d.ts')) return false;
  const segs = p.split('/');
  if (segs[0] !== 'src') return false;
  return !segs.some((seg) => seg === '.vi' || seg === 'node_modules' || seg === '.git' || seg === '.expo');
}

/**
 * The exports of a .js / .ts / .tsx file, read from its text (no JavaScript is run):
 * `export function f`, `export async function f`, `export const f = (…) =>`, `export class C`,
 * `export { a, b as c }`. A function that returns JSX (in a .jsx / .tsx file) is a component; its
 * props are the names in `({ data, title })`.
 */
export function scanJsExports(source: string, file: string): JsExport[] {
  const out: JsExport[] = [];
  const jsx = /\.(jsx|tsx)$/i.test(file);
  const lineOf = (i: number) => source.slice(0, i).split('\n').length;
  const at = (i: number, name: string): Loc => {
    const line = lineOf(i);
    const col = i - source.lastIndexOf('\n', i - 1);
    return { line, col, endLine: line, endCol: col + name.length, file };
  };
  // the text of one export, up to the next top-level export
  const bodyFrom = (i: number) => {
    const next = source.indexOf('\nexport ', i + 1);
    return source.slice(i, next < 0 ? undefined : next);
  };
  const propsOf = (params: string): string[] => {
    const m = /^\s*\{([^}]*)\}/.exec(params);
    if (!m) return [];
    return m[1]!.split(',').map((x) => x.split(/[:=]/)[0]!.trim().replace(/^\.\.\./, '')).filter((x) => /^[A-Za-z_$][\w$]*$/.test(x));
  };
  const add = (name: string, i: number, kind: JsExport['kind'], isAsync: boolean, params = '') => {
    if (out.some((x) => x.name === name)) return;
    const body = bodyFrom(i);
    const component = kind === 'function' && jsx && /(return\s*\(?\s*<|=>\s*\(?\s*<)[A-Za-z>]/.test(body);
    out.push({ name, file, kind: component ? 'component' : kind, async: isAsync && !component, props: component ? propsOf(params) : [], loc: at(i, name) });
  };
  let m: RegExpExecArray | null;
  const fnRe = /^export\s+(default\s+)?(async\s+)?function\s*\*?\s*([A-Za-z_$][\w$]*)\s*(?:<[^>]*>)?\s*\(([^)]*)\)/gm;
  while ((m = fnRe.exec(source))) if (!m[1]) add(m[3]!, m.index, 'function', !!m[2], m[4]);
  const constRe = /^export\s+(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*(?::[^=]+)?=\s*(async\s+)?(\(([^)]*)\)\s*(?::[^=]+)?=>|[A-Za-z_$][\w$]*\s*=>|function\b)?/gm;
  while ((m = constRe.exec(source))) add(m[1]!, m.index, m[3] ? 'function' : 'value', !!m[2], m[4] ?? '');
  const classRe = /^export\s+class\s+([A-Za-z_$][\w$]*)/gm;
  while ((m = classRe.exec(source))) add(m[1]!, m.index, jsx ? 'component' : 'value', false);
  const listRe = /^export\s*\{([^}]*)\}/gm;
  while ((m = listRe.exec(source))) {
    for (const part of m[1]!.split(',')) {
      const name = part.split(/\s+as\s+/).pop()!.trim();
      if (/^[A-Za-z_$][\w$]*$/.test(name) && name !== 'default') add(name, m.index, 'function', false);
    }
  }
  return out;
}

export const isUrlImport = (source: string): boolean => /^["']?https?:\/\//i.test(source);

const norm = (p: string) => p.replace(/\\/g, '/').replace(/^\.?\//, '');

function reader(files: ProjectFiles): (path: string) => string | null {
  if (typeof files === 'function') return (p) => files(p) ?? null;
  const exact = new Map<string, string>();
  const lower = new Map<string, string>();
  for (const [k, v] of Object.entries(files)) {
    exact.set(norm(k), v);
    lower.set(norm(k).toLowerCase(), v);
  }
  return (p) => exact.get(p) ?? lower.get(p.toLowerCase()) ?? null;
}

/** Mark every location in an AST as coming from `file`. */
export function stampFile(node: unknown, file: string, seen = new Set<object>()): void {
  if (!node || typeof node !== 'object' || seen.has(node)) return;
  seen.add(node);
  if (Array.isArray(node)) {
    for (const x of node) stampFile(x, file, seen);
    return;
  }
  const o = node as Record<string, unknown>;
  if (typeof o.line === 'number' && typeof o.col === 'number' && typeof o.endLine === 'number') {
    (o as unknown as Loc).file = file;
  }
  for (const v of Object.values(o)) if (v && typeof v === 'object') stampFile(v, file, seen);
}

/**
 * Parsed other files, by path, reused while their text is unchanged (every keystroke compiles
 * the whole project). The programs are never changed after they are stamped.
 */
const parseCache = new Map<string, { source: string; program: Program | null }>();
const MAX_CACHED = 400;

function parseCached(path: string, source: string): Program | null {
  const hit = parseCache.get(path);
  if (hit && hit.source === source) return hit.program;
  let program: Program | null = null;
  try {
    program = parse(tokenize(source));
    stampFile(program, path);
  } catch {
    program = null;
  }
  if (parseCache.size >= MAX_CACHED) parseCache.delete(parseCache.keys().next().value!);
  parseCache.set(path, { source, program });
  return program;
}

function diag(severity: 'error' | 'warning', code: string, message: string, loc: Loc, file: string): Diagnostic {
  return { message, severity, line: loc.line, col: loc.col, endLine: loc.endLine, endCol: loc.endCol, file: loc.file ?? file, code };
}

/** Names a program defines at the top level. */
function definedNames(p: Program): Map<string, Loc> {
  const m = new Map<string, Loc>();
  for (const v of p.variables) m.set(v.name, v.nameLoc);
  for (const f of p.functions) m.set(f.name, f.nameLoc);
  for (const c of p.containers) m.set(c.name, c.nameLoc);
  return m;
}

/**
 * One `config:` from every file that has one. Usually the app's settings live in src/config.vi.
 * Other files' configs fill in what the file being compiled leaves out; its own values win (with a
 * warning on each key set in both places). Two other files with a config is a mistake: warned,
 * and the first one wins where they disagree.
 */
function mergeConfig(own: ContainerDef | null, imported: Array<{ path: string; cfg: ContainerDef }>, entry: string, diagnostics: Diagnostic[]): ContainerDef | null {
  if (imported.length === 0) return own;
  const first = imported[0]!;
  for (const other of imported.slice(1)) {
    diagnostics.push(diag('warning', 'link/config-twice',
      `${other.path} and ${first.path} both have a config: block; keep the app settings in one file (${first.path} wins where they differ)`,
      other.cfg.nameLoc, other.path));
  }
  // Fill `into` with what `from` has and `into` lacks (recursively for splash: / screens: blocks).
  const fill = (into: ContainerDef, from: ContainerDef, warnFrom: string | null): ContainerDef => {
    const names = new Set(into.attributes.map((a) => a.name));
    const attributes = [...into.attributes];
    for (const a of from.attributes) {
      if (!names.has(a.name)) attributes.push(a);
      else if (warnFrom) {
        const mine = into.attributes.find((x) => x.name === a.name)!;
        diagnostics.push(diag('warning', 'link/config-override',
          `'${a.name}' is also set in ${warnFrom}; the value here is used`, mine.nameLoc, entry));
      }
    }
    const children = into.children.map((c) => {
      const twin = from.children.find((x) => x.name === c.name);
      return twin ? fill(c, twin, warnFrom) : c;
    });
    for (const c of from.children) if (!into.children.some((x) => x.name === c.name)) children.push(c);
    return { ...into, attributes, children };
  };
  let base = first.cfg;
  for (const other of imported.slice(1)) base = fill(base, other.cfg, null);
  return own ? fill(own, base, first.path) : base;
}

/**
 * Merge the project's other files (`all`) into `program`. `fileName` is the program's own path
 * relative to the project root. Never throws: problems become diagnostics.
 */
export function link(program: Program, fileName: string, files: ProjectFiles, all?: string[]): LinkResult {
  const read = reader(files);
  const entry = norm(fileName);
  const diagnostics: Diagnostic[] = [];
  const loaded = new Map<string, Program>(); // path → parsed, in load order
  const owner = new Map<string, string>(); // top-level name → file that defines it
  for (const n of definedNames(program).keys()) owner.set(n, entry);

  for (const imp of program.imports) {
    if (isUrlImport(imp.source)) {
      diagnostics.push(diag('warning', 'link/url-import', 'Code from the internet is not supported yet', imp.loc, entry));
    } else {
      diagnostics.push(diag('error', 'link/local-import',
        'Your own files need no import: every file of the project sees every name. Remove this line.', imp.loc, entry));
    }
  }

  // Every other .vi file of the project is part of the program.
  const paths = [...new Set((all ?? []).map(norm))].filter((p) => isProjectViFile(p) && p.toLowerCase() !== entry.toLowerCase()).sort();
  for (const path of paths) {
    const source = read(path);
    if (source === null) continue;
    // A broken file reports its own errors when it is open; here its names are just missing.
    const target = parseCached(path, source);
    if (!target) continue;
    loaded.set(path, target);
    for (const [name, at] of definedNames(target)) {
      const other = owner.get(name);
      if (other && other !== path) {
        diagnostics.push(diag('error', 'link/duplicate-name', `'${name}' is also defined in ${other}; rename one of them`, at, path));
        if (other === entry) {
          const mine = definedNames(program).get(name);
          if (mine) diagnostics.push(diag('error', 'link/duplicate-name', `'${name}' is also defined in ${path}; rename one of them`, mine, entry));
        }
      } else owner.set(name, path);
    }
    // Only the entry file picks what runs: another file's `main` is an ordinary definition.
  }

  // The project's .js / .ts / .tsx files: their exports are seen everywhere, like Vi names.
  const js: JsExport[] = [];
  const jsFiles: Record<string, string> = {};
  const jsPaths = [...new Set((all ?? []).map(norm))].filter(isProjectJsFile).sort();
  for (const path of jsPaths) {
    const source = read(path);
    if (source === null) continue;
    jsFiles[path] = source;
    for (const x of scanJsExports(source, path)) {
      const other = owner.get(x.name);
      if (other && other !== path) {
        diagnostics.push(diag('error', 'link/duplicate-name', `'${x.name}' is also defined in ${other}; rename one of them`, x.loc, path));
        if (other === entry) {
          const mine = definedNames(program).get(x.name);
          if (mine) diagnostics.push(diag('error', 'link/duplicate-name', `'${x.name}' is also defined in ${path}; rename one of them`, mine, entry));
        }
        continue;
      }
      owner.set(x.name, path);
      js.push(x);
    }
  }

  const parts = [...loaded.values()];
  const merged: Program = {
    imports: program.imports,
    variables: [...parts.flatMap((p) => p.variables), ...program.variables],
    functions: [...parts.flatMap((p) => p.functions), ...program.functions],
    containers: [...parts.flatMap((p) => p.containers), ...program.containers],
    main: program.main,
    mainFunction: program.mainFunction ?? null,
    config: null,
  };
  const configs = [...loaded].filter(([, p]) => p.config).map(([path, p]) => ({ path, cfg: p.config! }));
  merged.config = mergeConfig(program.config, configs, entry, diagnostics);
  merged.themes = program.themes ?? parts.find((p) => p.themes)?.themes ?? null;
  merged.js = js;
  // A name defined twice inside the merge would break codegen: keep the first one.
  if (diagnostics.some((d) => d.code === 'link/duplicate-name')) {
    const keep = <T extends { name: string }>(xs: T[]) => {
      const seen = new Set<string>();
      return xs.filter((x) => (seen.has(x.name) ? false : (seen.add(x.name), true)));
    };
    merged.variables = keep(merged.variables);
    merged.functions = keep(merged.functions);
    merged.containers = keep(merged.containers);
  }
  return { program: merged, diagnostics, files: [...loaded.keys()], owners: owner, js: jsFiles };
}
