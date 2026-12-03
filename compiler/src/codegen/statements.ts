/** Functions and statements. */
import type { Expr, ModifyContainerStmt, Stmt } from '../ast';
import { collectLocals, resolveFn, type FnInfo } from './analysis';
import { attrEntries } from './attrs';
import { anyType, fnCtx, report, Scope, type ExprCtx, type Gen } from './context';
import { MAX_LINE, Writer } from './emit';
import { expr, gen, lookupContainer, objectCode } from './expressions';
import { jsString, safeIdent } from './names';
import { eachStmt } from './walk';

/** Write `prefix{ a, b }suffix` on one line, or with one entry per line when too long. */
export function writeObject(w: Writer, prefix: string, entries: string[], suffix: string): void {
  const one = prefix + objectCode(entries) + suffix;
  if (entries.length === 0 || (w.pad.length + one.length <= MAX_LINE && !one.includes('\n'))) {
    w.line(one);
    return;
  }
  w.line(prefix + '{');
  w.indent(() => entries.forEach((e) => w.line(e + ',')));
  w.line('}' + suffix);
}

/**
 * Declare the locals of a function-like body in `scope`. Returns the names to declare
 * with `let` at their first top-level assignment; the rest are written by `writeHoisted`.
 */
export function declareLocals(g: Gen, scope: Scope, body: Stmt[]): { pending: Set<string>; hoisted: string[] } {
  const { locals, topLevel } = collectLocals(body, (n) => scope.lookup(n) !== null || g.a.vars.has(n));
  const hoisted: string[] = [];
  for (const n of locals) {
    const b = scope.declare(g, n, 'local');
    if (!topLevel.has(n)) hoisted.push(b.js);
  }
  return { pending: new Set(locals.filter((n) => topLevel.has(n))), hoisted };
}

export function writeHoisted(w: Writer, hoisted: string[]): void {
  if (hoisted.length > 0) w.line(`let ${hoisted.join(', ')};`);
}

/** A (possibly nested) Vi function → `function name(p: any) { … }`. */
export function writeFunction(g: Gen, w: Writer, fn: FnInfo, outer: Scope | null): void {
  const scope = new Scope(outer, fn);
  const params = fn.def.params.map((p) => `${scope.declare(g, p, 'param').js}${anyType(g)}`).join(', ');
  const { pending, hoisted } = declareLocals(g, scope, fn.def.body);
  const head = `${fn.isAsync ? 'async ' : ''}function ${fn.js}(${params}) {`;
  const body = new Writer(w.indentLevel + 1);
  writeHoisted(body, hoisted);
  writeStmts(g, body, fn.def.body, fnCtx(scope, fn.isAsync), pending, true);
  if (body.lines.length === 0) {
    w.line(head + '}');
    return;
  }
  w.line(head);
  w.raw(body.lines);
  w.line('}');
}

/**
 * An action (statements written as an event's value) -> `() => { … }`, `async` when it waits.
 * One short statement stays on one line.
 */
export function genAction(g: Gen, body: Stmt[], c: ExprCtx): string {
  const scope = new Scope(c.scope, c.scope?.fn ?? null);
  const { pending, hoisted } = declareLocals(g, scope, body);
  const w = new Writer(1);
  writeHoisted(w, hoisted);
  writeStmts(g, w, body, { ...c, scope, inAsync: true }, pending, true);
  const lines = w.lines;
  const isAsync = lines.some((l) => /\bawait\b/.test(l));
  const head = `${isAsync ? 'async ' : ''}() => {`;
  if (lines.length === 0) return '() => {}';
  if (lines.length === 1 && lines[0]!.length < 70) return `${head} ${lines[0]!.trim()} }`;
  // Lines are written one level in; the entry writer adds the outer indentation.
  return [head, ...lines, '}'].join('\n');
}

function assignsTo(body: Stmt[], name: string): boolean {
  let found = false;
  eachStmt(body, (s) => {
    if (s.kind === 'assign' && s.target.kind === 'var' && s.target.name === name) found = true;
  });
  return found;
}

/** Left-hand side of an assignment (plain JS access, no vi.get). */
function lvalue(g: Gen, e: Expr, c: ExprCtx): string {
  switch (e.kind) {
    case 'var': {
      const b = c.scope?.lookup(e.name);
      if (b) return b.js;
      if (g.a.vars.has(e.name)) return `S.${e.name}`;
      return safeIdent(e.name);
    }
    case 'member':
      return `${lvalue(g, e.object, c)}.${e.field}`;
    case 'index':
      return `${lvalue(g, e.object, c)}[${expr(g, e.index, c)}]`;
    default:
      return expr(g, e, c);
  }
}

export function writeStmts(g: Gen, w: Writer, stmts: Stmt[], c: ExprCtx, pending: Set<string>, top: boolean): void {
  for (const s of stmts) writeStmt(g, w, s, c, pending, top);
}

function writeStmt(g: Gen, w: Writer, s: Stmt, c: ExprCtx, pending: Set<string>, top: boolean): void {
  switch (s.kind) {
    case 'assign': {
      const value = expr(g, s.value, c);
      if (s.target.kind === 'var') {
        const name = s.target.name;
        if (top && pending.has(name)) {
          pending.delete(name);
          // `list = []` then `list.add(x)`: TypeScript can't tell what an empty list will hold
          const emptyList = s.value.kind === 'array' && s.value.elements.length === 0 && g.ts;
          w.line(`let ${c.scope!.lookup(name)!.js}${emptyList ? ': any[]' : ''} = ${value};`);
          return;
        }
      }
      if (s.target.kind === 'member') {
        const obj = gen(g, s.target.object, c);
        if (obj.kind === 'ref') {
          // container.attr = value is a modification
          w.line(`vi.modify(${obj.code}, { ${s.target.field}: ${value} });`);
          return;
        }
      }
      w.line(`${lvalue(g, s.target, c)} = ${value};`);
      return;
    }
    case 'expr': {
      const e = s.expr;
      if (e.kind === 'var' && !c.scope?.lookup(e.name)) {
        // A bare function name as a statement calls it.
        const fn = resolveFn(g.a, c.scope?.fn ?? null, e.name);
        if (fn && !fn.isComponent) {
          w.line(`${fn.isAsync && c.inAsync ? 'await ' : ''}${fn.js}();`);
          return;
        }
      }
      w.line(`${expr(g, e, c)};`);
      return;
    }
    case 'return':
      w.line(s.value ? `return ${expr(g, s.value, c)};` : 'return;');
      return;
    case 'if':
      writeIf(g, w, s, c, pending, '');
      return;
    case 'while':
      w.line(`while (${expr(g, s.condition, c)}) {`);
      w.indent(() => writeStmts(g, w, s.body, c, pending, false));
      w.line('}');
      return;
    case 'for': {
      const iter = expr(g, s.iterable, c);
      const scope = new Scope(c.scope, c.scope?.fn ?? null);
      const v = scope.declare(g, s.varName, 'for');
      const kw = assignsTo(s.body, s.varName) ? 'let' : 'const';
      w.line(`for (${kw} ${v.js} of ${iter}) {`);
      w.indent(() => writeStmts(g, w, s.body, { ...c, scope }, pending, false));
      w.line('}');
      return;
    }
    case 'modify_container':
      writeModify(g, w, s, c);
      return;
    case 'attribute':
      report(g, 'warning', 'codegen/misplaced-attribute',
        `Attribute line '${s.attribute.name}' is ignored here (only allowed at the top of a function body)`, s.loc);
      return;
    case 'function_def': {
      const fn = resolveFn(g.a, c.scope?.fn ?? null, s.fn.name);
      if (fn && fn.def === s.fn) writeFunction(g, w, fn, c.scope);
      return;
    }
  }
}

function writeIf(g: Gen, w: Writer, s: Extract<Stmt, { kind: 'if' }>, c: ExprCtx, pending: Set<string>, prefix: string): void {
  w.line(`${prefix}if (${expr(g, s.condition, c)}) {`);
  w.indent(() => writeStmts(g, w, s.thenBody, c, pending, false));
  const els = s.elseBody;
  if (els.length === 1 && els[0]!.kind === 'if') {
    writeIfContinuation(g, w, els[0]!, c, pending);
    return;
  }
  if (els.length > 0) {
    w.line('} else {');
    w.indent(() => writeStmts(g, w, els, c, pending, false));
  }
  w.line('}');
}

function writeIfContinuation(g: Gen, w: Writer, s: Extract<Stmt, { kind: 'if' }>, c: ExprCtx, pending: Set<string>): void {
  // `} else if (…) {` on one line
  const inner = new Writer(w.indentLevel);
  writeIf(g, inner, s, c, pending, '');
  const lines = inner.lines;
  lines[0] = w.pad + '} else ' + lines[0]!.trimStart();
  w.raw(lines);
}

/** The target of a modify block: a Ref expression or a container name string. */
function modifyTarget(g: Gen, s: ModifyContainerStmt, c: ExprCtx): string {
  const t = s.target;
  if (t.kind === 'var') {
    const b = c.scope?.lookup(t.name);
    if (b) return b.js;
    if (g.a.vars.has(t.name)) return `S.${t.name}`;
    const info = lookupContainer(g, c.container, t.name);
    if (info) {
      if (c.hasCtx && info === c.container) {
        c.ctxUsed.v = true;
        return 'ctx.self';
      }
      return info.parent ? g.a.refCode(info) : jsString(info.name);
    }
    report(g, 'warning', 'codegen/unknown-container', `Unknown container '${t.name}'`, t.loc);
    return jsString(t.name);
  }
  return expr(g, t, c);
}

function writeModify(g: Gen, w: Writer, s: ModifyContainerStmt, c: ExprCtx): void {
  const target = modifyTarget(g, s, c);
  const entries = attrEntries(g, s.attributes, c, { where: 'this block', inModify: true });
  writeObject(w, `vi.modify(${target}, `, entries, ');');
}
