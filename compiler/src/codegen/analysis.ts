/**
 * Whole-program analysis done before any code is written:
 *  - function table (with nested functions) and async propagation (wait, transitively)
 *  - parameterised containers (functions containing attribute lines)
 *  - the container tree (global, nested blocks, inline children) and component names
 *  - config screen names
 */
import type { Attribute, ContainerDef, Expr, FunctionDef, Loc, Program, Stmt } from '../ast';
import { eachExpr, eachStmt, stmtExprs } from './walk';
import { desugarAttributes } from './desugar';
import { isReservedIdent, pascal, safeIdent } from './names';
import { BUILTINS } from '../vocab';

/** Built-ins that give back their answer later; a function calling one is async. */
const ASYNC_NAMES: ReadonlySet<string> = new Set(['wait', ...BUILTINS.filter((b) => b.async).map((b) => b.name)]);

export interface FnInfo {
  def: FunctionDef;
  /** JS name. */
  js: string;
  isAsync: boolean;
  /** Has attribute lines: rendered as a component instead of a function. */
  isComponent: boolean;
  parent: FnInfo | null;
  nested: Map<string, FnInfo>;
}

export interface ContainerInfo {
  name: string;
  /** Attribute lines, in source order (from the ContainerDef or the function's AttributeStmts). */
  attributes: Attribute[];
  def: ContainerDef | null;
  /** Set for parameterised containers. */
  fn: FnInfo | null;
  component: string;
  parent: ContainerInfo | null;
  /** Locally scoped containers: nested blocks and inline children. */
  locals: Map<string, ContainerInfo>;
  nameLoc: Loc;
  loc: Loc;
}

export interface Analysis {
  program: Program;
  vars: Set<string>;
  /** Top-level functions, including parameterised containers. */
  functions: Map<string, FnInfo>;
  /** Global containers and parameterised containers, by Vi name. */
  globals: Map<string, ContainerInfo>;
  /** Every container in emission order (each global followed by its nested ones). */
  ordered: ContainerInfo[];
  /** Nested container names → their infos (for "not visible here" messages). */
  nestedByName: Map<string, ContainerInfo[]>;
  screenNames: string[];
  /** Ref-producing code for a container (vi.ref('a').child('b')). */
  refCode(info: ContainerInfo): string;
}

/** Resolve a function name as seen from inside `from` (nested functions first). */
export function resolveFn(a: { functions: Map<string, FnInfo> }, from: FnInfo | null, name: string): FnInfo | null {
  for (let f = from; f; f = f.parent) {
    const hit = f.nested.get(name);
    if (hit) return hit;
  }
  return a.functions.get(name) ?? null;
}

function hasAttributeStmt(def: FunctionDef): boolean {
  return def.body.some((s) => s.kind === 'attribute');
}

function buildFn(def: FunctionDef, parent: FnInfo | null, all: FnInfo[]): FnInfo {
  const info: FnInfo = {
    def,
    js: safeIdent(def.name),
    isAsync: false,
    isComponent: parent === null && hasAttributeStmt(def),
    parent,
    nested: new Map(),
  };
  all.push(info);
  eachStmt(def.body, (s) => {
    if (s.kind === 'function_def') info.nested.set(s.fn.name, buildFn(s.fn, info, all));
  });
  return info;
}

/** Mark every function that calls wait directly or through other functions. */
function propagateAsync(a: { functions: Map<string, FnInfo>; program?: Program }, all: FnInfo[]): void {
  const jsAsync = new Set((a.program?.js ?? []).filter((x) => x.async).map((x) => x.name));
  const calls = new Map<FnInfo, FnInfo[]>();
  for (const f of all) {
    const callees: FnInfo[] = [];
    let direct = false;
    eachStmt(f.def.body, (s) => {
      for (const e of stmtExprs(s, true)) {
        eachExpr(e, (x) => {
          if (x.kind !== 'call' || x.callee.kind !== 'var') return;
          const target = resolveFn(a, f, x.callee.name);
          if (target) callees.push(target);
          else if (ASYNC_NAMES.has(x.callee.name) || jsAsync.has(x.callee.name)) direct = true;
        });
      }
    });
    calls.set(f, callees);
    // A component body cannot await, so components stay synchronous.
    f.isAsync = direct && !f.isComponent;
  }
  let changed = true;
  while (changed) {
    changed = false;
    for (const f of all) {
      if (f.isAsync || f.isComponent) continue;
      if (calls.get(f)!.some((c) => c.isAsync)) {
        f.isAsync = true;
        changed = true;
      }
    }
  }
}

/** Inline container definitions inside a `children` value (arrays and ternaries). */
export function inlineContainers(e: Expr | undefined): ContainerDef[] {
  const out: ContainerDef[] = [];
  const visit = (x: Expr) => {
    if (x.kind === 'inline_container') out.push(x.container);
    else if (x.kind === 'array') x.elements.forEach(visit);
    else if (x.kind === 'ternary') {
      visit(x.thenExpr);
      visit(x.elseExpr);
    }
  };
  if (e) visit(e);
  return out;
}

/** The last `children` attribute (later duplicates win). */
export function childrenAttr(attrs: Attribute[]): Attribute | undefined {
  for (let i = attrs.length - 1; i >= 0; i--) if (attrs[i]!.name === 'children') return attrs[i];
  return undefined;
}

function cmpLoc(x: Loc, y: Loc): number {
  return x.line - y.line || x.col - y.col;
}

export function analyze(program: Program): Analysis {
  const allFns: FnInfo[] = [];
  const functions = new Map<string, FnInfo>();
  for (const def of program.functions) functions.set(def.name, buildFn(def, null, allFns));
  propagateAsync({ functions, program }, allFns);

  const taken = new Set<string>();
  for (const f of functions.values()) if (!f.isComponent) taken.add(f.js);
  const allocate = (base: string, fallback: string | null): string => {
    let n = base;
    if ((taken.has(n) || isReservedIdent(n)) && fallback) n = fallback;
    n = safeIdent(n, taken);
    taken.add(n);
    return n;
  };

  const nestedByName = new Map<string, ContainerInfo[]>();
  const globals = new Map<string, ContainerInfo>();
  const tops: ContainerInfo[] = [];

  const stateNames = new Set([...program.variables.map((v) => v.name), ...program.functions.map((f) => f.name), ...program.containers.map((c) => c.name)]);
  const make = (
    name: string,
    attributes: Attribute[],
    def: ContainerDef | null,
    fn: FnInfo | null,
    parent: ContainerInfo | null,
    nameLoc: Loc,
    loc: Loc,
  ): ContainerInfo => ({
    name,
    attributes: desugarAttributes(attributes, (n) => stateNames.has(n) || (fn?.def.params.includes(n) ?? false)),
    def,
    fn,
    component: '',
    parent,
    locals: new Map(),
    nameLoc,
    loc,
  });

  // Locals are built after naming the globals so globals get the clean names.
  const fillLocals = (info: ContainerInfo) => {
    const defs = [...(info.def?.children ?? []), ...inlineContainers(childrenAttr(info.attributes)?.value)];
    defs.sort((x, y) => cmpLoc(x.nameLoc, y.nameLoc));
    for (const d of defs) {
      const child = make(d.name, d.attributes, d, null, info, d.nameLoc, d.loc);
      info.locals.set(d.name, child);
      const list = nestedByName.get(d.name) ?? [];
      list.push(child);
      nestedByName.set(d.name, list);
    }
  };

  for (const c of program.containers) tops.push(make(c.name, c.attributes, c, null, null, c.nameLoc, c.loc));
  for (const f of functions.values()) {
    if (!f.isComponent) continue;
    const attrs = f.def.body.flatMap((s) => (s.kind === 'attribute' ? [s.attribute] : []));
    tops.push(make(f.def.name, attrs, null, f, null, f.def.nameLoc, f.def.loc));
  }
  tops.sort((x, y) => cmpLoc(x.loc, y.loc));
  for (const t of tops) {
    t.component = allocate(pascal(t.name), null);
    if (!globals.has(t.name)) globals.set(t.name, t);
  }

  const ordered: ContainerInfo[] = [];
  const nameNested = (info: ContainerInfo) => {
    ordered.push(info);
    fillLocals(info);
    for (const child of info.locals.values()) {
      child.component = allocate(pascal(child.name), `${info.component}_${child.name}`);
      nameNested(child);
    }
  };
  for (const t of tops) nameNested(t);

  const screenNames: string[] = [];
  const screens = program.config?.children.find((c) => c.name === 'screens');
  if (screens) for (const at of screens.attributes) screenNames.push(at.name);
  const screensAttr = program.config?.attributes.find((at) => at.name === 'screens');
  if (screensAttr?.value.kind === 'array') {
    for (const el of screensAttr.value.elements) {
      if (el.kind === 'kvpair' && typeof el.key === 'string') screenNames.push(el.key);
    }
  }

  const refCode = (info: ContainerInfo): string =>
    info.parent ? `${refCode(info.parent)}.child('${info.name}')` : `vi.ref('${info.name}')`;

  return {
    program,
    vars: new Set(program.variables.map((v) => v.name)),
    functions,
    globals,
    ordered,
    nestedByName,
    screenNames,
    refCode,
  };
}

/**
 * Local variables of a function-like body: names assigned that are not params, not
 * state variables and not visible from an enclosing scope. `topLevel` is the set of
 * those whose FIRST assignment is a direct statement of the body (declared there with
 * `let`); the others are hoisted to the top of the function.
 */
export function collectLocals(
  body: Stmt[],
  isKnown: (name: string) => boolean,
): { locals: string[]; topLevel: Set<string> } {
  const locals: string[] = [];
  const topLevel = new Set<string>();
  const seen = new Set<string>();
  const forVars: string[] = [];
  const visit = (stmts: Stmt[], depth: number) => {
    for (const s of stmts) {
      if (s.kind === 'assign' && s.target.kind === 'var') {
        const n = s.target.name;
        if (!seen.has(n) && !forVars.includes(n) && !isKnown(n)) {
          seen.add(n);
          locals.push(n);
          if (depth === 0) topLevel.add(n);
        }
      }
      if (s.kind === 'for') {
        forVars.push(s.varName);
        visit(s.body, depth + 1);
        forVars.pop();
      } else if (s.kind === 'if') {
        visit(s.thenBody, depth + 1);
        visit(s.elseBody, depth + 1);
      } else if (s.kind === 'while') {
        visit(s.body, depth + 1);
      }
    }
  };
  visit(body, 0);
  return { locals, topLevel };
}
