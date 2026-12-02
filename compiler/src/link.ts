/**
 * Multi-file projects: follow `import` lines and merge the imported files into one Program.
 *
 *   from lib\helpers.vi import *        everything in lib/helpers.vi
 *   from widgets.vi import card, badge  named items (each must exist there)
 *   import theme.vi                     everything in theme.vi
 *
 * Paths are relative to the project root; `\` and `/` both work and `.vi` may be left out.
 * An imported file brings all of its definitions (named items may use helpers next to them).
 * Its own imports are followed too; cycles and repeats are fine. Its `main` container or
 * function is just an ordinary definition: only the file being compiled picks the entry.
 * Every location from another file carries `file`, so diagnostics point at the right file.
 */
import type { ContainerDef, ImportDef, Loc, Program } from './ast';
import { ViError, type Diagnostic } from './diagnostics';
import { tokenize } from './lexer';
import { parse } from './parser';

/** Project files by path relative to the project root ('lib/helpers.vi'), or a reader. */
export type ProjectFiles = Record<string, string> | ((path: string) => string | null | undefined);

export interface LinkResult {
  program: Program;
  diagnostics: Diagnostic[];
  /** Imported files that were found and merged (project-relative). */
  files: string[];
  /**
   * Names merged in from other files that this file did not import (helpers next to a named
   * import). Codegen still needs them; editor features hide them and using one is an error.
   */
  hidden: Set<string>;
  /** Top-level name → the file that defines it (this file's own names map to it too). */
  owners: Map<string, string>;
}

/** Names a statement list binds locally (parameters, loop variables, assignments). */
function localNames(program: Program): Set<string> {
  const out = new Set<string>();
  const walk = (node: unknown): void => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) return node.forEach(walk);
    const o = node as Record<string, unknown>;
    if (o.kind === 'for' && typeof o.varName === 'string') out.add(o.varName);
    if (o.kind === 'assign' && (o.target as { kind?: string; name?: string })?.kind === 'var') out.add((o.target as { name: string }).name);
    if (Array.isArray(o.params) && o.params.every((p) => typeof p === 'string')) for (const p of o.params as string[]) out.add(p);
    for (const v of Object.values(o)) if (v && typeof v === 'object') walk(v);
  };
  walk(program.functions);
  walk(program.containers);
  return out;
}

/** Every bare-name use in a program: `name` → locations. */
function nameUses(program: Program): Map<string, Loc[]> {
  const out = new Map<string, Loc[]>();
  const seen = new Set<object>();
  const walk = (node: unknown): void => {
    if (!node || typeof node !== 'object' || seen.has(node)) return;
    seen.add(node);
    if (Array.isArray(node)) return node.forEach(walk);
    const o = node as Record<string, unknown>;
    if (o.kind === 'var' && typeof o.name === 'string' && o.loc) {
      const list = out.get(o.name) ?? [];
      list.push(o.loc as Loc);
      out.set(o.name, list);
    }
    for (const v of Object.values(o)) if (v && typeof v === 'object') walk(v);
  };
  walk(program.variables);
  walk(program.functions);
  walk(program.containers);
  walk(program.config);
  return out;
}

export const isUrlImport = (source: string): boolean => /^["']?https?:\/\//i.test(source);

/** `\\lib\\x.vi`, `lib/x`, `"lib/x.vi"` → `lib/x.vi`. Null for URL imports. */
export function normalizeImportPath(source: string): string | null {
  let p = source.trim().replace(/^["']|["']$/g, '');
  if (isUrlImport(p)) return null;
  p = p.replace(/\\+/g, '/').replace(/\/+/g, '/').replace(/^\.?\//, '').replace(/^\/+/, '');
  const parts: string[] = [];
  for (const seg of p.split('/')) {
    if (seg === '' || seg === '.') continue;
    if (seg === '..') parts.pop();
    else parts.push(seg);
  }
  p = parts.join('/');
  if (!p) return null;
  if (!/\.vi$/i.test(p)) p += '.vi';
  return p;
}

/** Project-relative paths of the files a parsed program imports (URL imports left out). */
export function importPaths(program: Program): string[] {
  const out: string[] = [];
  for (const imp of program.imports) {
    const p = normalizeImportPath(imp.source);
    if (p && !out.includes(p)) out.push(p);
  }
  return out;
}

/**
 * Import paths found in source text without a full parse (a broken file still lists them).
 * Used by hosts to load the files a compile needs.
 */
export function scanImports(source: string): string[] {
  const out: string[] = [];
  const re = /^(?:from[ \t]+(.+?)[ \t]+import\b.*|import[ \t]+(.+?))[ \t]*(?:<#.*)?$/gm;
  for (let m = re.exec(source); m; m = re.exec(source)) {
    const p = normalizeImportPath((m[1] ?? m[2] ?? '').trim());
    if (p && !out.includes(p)) out.push(p);
  }
  return out;
}

/**
 * Files moved or were renamed: point import lines at the new paths. `moves` maps old → new
 * project-relative paths ('lib/a.vi' → 'ui/a.vi'). Each line keeps its own style (`\` or `/`,
 * with or without `.vi`, quoted or not). Returns null when nothing changed.
 */
export function rewriteImports(source: string, moves: Map<string, string>): string | null {
  const lower = new Map([...moves].map(([a, b]) => [a.toLowerCase(), b]));
  let changed = false;
  const out = source.replace(/^([ \t]*(?:from|import)[ \t]+)(\S+)(?=[ \t]|\r?$)/gm, (whole, head: string, raw: string) => {
    if (/^import$/i.test(raw)) return whole;
    const p = normalizeImportPath(raw);
    const to = p ? lower.get(p.toLowerCase()) : undefined;
    if (!to) return whole;
    const q = /^["']/.test(raw) ? raw[0] : '';
    const bare = raw.replace(/^["']|["']$/g, '');
    let next = /\.vi$/i.test(bare) ? to : to.replace(/\.vi$/i, '');
    if (bare.includes('\\') && !bare.includes('/')) next = next.replace(/\//g, '\\');
    changed = true;
    return head + q + next + q;
  });
  return changed ? out : null;
}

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
 * One `config:` from every file that has one. Usually the app's settings live in config.vi and
 * main.vi imports it. Imported configs fill in what the file being compiled leaves out; its own
 * values win (with a warning on each key set in both places). Two imported files with a config
 * is a mistake: warned, and the first one imported wins where they disagree.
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
 * Merge the files `program` imports (transitively). `fileName` is the program's own path
 * relative to the project root. Never throws: problems become diagnostics.
 */
export function link(program: Program, fileName: string, files: ProjectFiles): LinkResult {
  const read = reader(files);
  const entry = norm(fileName);
  const diagnostics: Diagnostic[] = [];
  const loaded = new Map<string, Program>(); // path → parsed, in load order
  const failed = new Set<string>();
  const owner = new Map<string, string>(); // top-level name → file that defines it
  for (const n of definedNames(program).keys()) owner.set(n, entry);

  const visit = (from: Program, fromFile: string) => {
    for (const imp of from.imports) {
      if (isUrlImport(imp.source)) {
        diagnostics.push(diag('warning', 'link/url-import', 'URL imports are not supported yet', imp.loc, fromFile));
        continue;
      }
      const path = normalizeImportPath(imp.source);
      if (!path) {
        diagnostics.push(diag('error', 'link/bad-import', `'${imp.source}' is not a file path`, imp.loc, fromFile));
        continue;
      }
      if (path.toLowerCase() === entry.toLowerCase()) {
        // A file importing itself is a mistake; another file importing this one back is a
        // harmless cycle (this file's names are already here).
        if (fromFile === entry) diagnostics.push(diag('warning', 'link/self-import', 'This file imports itself; that import is ignored', imp.loc, fromFile));
        continue;
      }
      let target = loaded.get(path);
      if (!target && !failed.has(path)) {
        const source = read(path);
        if (source === null) {
          failed.add(path);
          diagnostics.push(diag('error', 'link/missing-file', `Cannot find '${path}' in the project (paths start at the project folder)`, imp.loc, fromFile));
          continue;
        }
        try {
          target = parse(tokenize(source));
        } catch (e) {
          failed.add(path);
          if (e instanceof ViError) diagnostics.push(e.toDiagnostic(path));
          diagnostics.push(diag('error', 'link/broken-import', `'${path}' has errors, so it could not be imported`, imp.loc, fromFile));
          continue;
        }
        stampFile(target, path);
        loaded.set(path, target);
        checkClashes(target, path, imp, fromFile);
        visit(target, path);
      }
      if (target) checkItems(target, path, imp, fromFile);
    }
  };

  const checkClashes = (p: Program, path: string, imp: ImportDef, fromFile: string) => {
    for (const [name] of definedNames(p)) {
      const other = owner.get(name);
      if (other && other !== path) {
        diagnostics.push(diag('error', 'link/duplicate-name',
          `'${name}' is defined in both ${other} and ${path}; rename one of them`, imp.loc, fromFile));
      } else owner.set(name, path);
    }
  };

  const checkItems = (p: Program, path: string, imp: ImportDef, fromFile: string) => {
    if (!imp.items) return;
    const names = definedNames(p);
    for (const item of imp.items) {
      if (names.has(item) || owner.get(item)) {
        if (!names.has(item) && owner.get(item) !== path) {
          // defined somewhere else in the project, not in this file
          diagnostics.push(diag('error', 'link/missing-item', `'${item}' is not defined in ${path} (it is in ${owner.get(item)})`, imp.loc, fromFile));
        }
        continue;
      }
      diagnostics.push(diag('error', 'link/missing-item', `'${item}' is not defined in ${path}`, imp.loc, fromFile));
    }
  };

  visit(program, entry);

  // ── What this file can see: its own names, plus what its imports name (or everything for *). ──
  const visibleCache = new Map<string, Set<string>>();
  const visibleOf = (path: string, stack: Set<string>): Set<string> => {
    const hit = visibleCache.get(path);
    if (hit) return hit;
    const p = loaded.get(path);
    const out = new Set<string>(p ? definedNames(p).keys() : []);
    if (p && !stack.has(path)) {
      stack.add(path);
      for (const imp of p.imports) {
        const sub = normalizeImportPath(imp.source);
        if (!sub || !loaded.has(sub)) continue;
        for (const n of imp.items ?? visibleOf(sub, stack)) out.add(n);
      }
      stack.delete(path);
    }
    visibleCache.set(path, out);
    return out;
  };
  const visible = new Set<string>(definedNames(program).keys());
  for (const imp of program.imports) {
    const path = normalizeImportPath(imp.source);
    if (!path || !loaded.has(path)) continue;
    for (const n of imp.items ?? visibleOf(path, new Set([entry]))) visible.add(n);
  }
  const hidden = new Set<string>();
  for (const [name] of owner) if (!visible.has(name)) hidden.add(name);
  if (hidden.size) {
    const locals = localNames(program);
    for (const [name, locs] of nameUses(program)) {
      if (!hidden.has(name) || locals.has(name)) continue;
      const from = owner.get(name)!;
      for (const l of locs) {
        if (l.file) continue; // only this file's own code
        diagnostics.push(diag('error', 'link/not-imported',
          `'${name}' is in ${from} but this file does not import it (add it: from ${from} import ${name})`, l, entry));
      }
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
  return { program: merged, diagnostics, files: [...loaded.keys()], hidden, owners: owner };
}
