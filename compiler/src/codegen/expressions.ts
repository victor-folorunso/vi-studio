/** Expression translation (Vi expression → one line of TypeScript). */
import type { CallExpr, Expr, MemberExpr, MethodCallExpr, VarExpr } from '../ast';
import { resolveFn, type ContainerInfo } from './analysis';
import { report, type ExprCtx, type Gen } from './context';
import { COLORS, INSTANCE_RE, jsString, objKey, safeIdent, templateText } from './names';

/** Operator precedence of generated code (higher binds tighter). */
export const P = { ARROW: 1, OR: 4, AND: 5, EQ: 9, REL: 10, ADD: 12, MUL: 13, UNARY: 15, ATOM: 20 } as const;

/**
 * What the generated code is, as far as the generator knows:
 * ref = a container Ref, refs = Ref[] (`.children`), data = state data (plain JS access),
 * keyword = a bare word turned into a string, other = unknown (params, locals, call results).
 */
export type Kind = 'ref' | 'refs' | 'data' | 'keyword' | 'other';

export interface R {
  code: string;
  prec: number;
  kind: Kind;
  /** For refs to a known container: its info (to resolve `parent.child`). */
  info?: ContainerInfo | null;
  /** For kind 'refs': the Ref code before `.children`. */
  base?: string;
}

const atom = (code: string, kind: Kind = 'other', extra: Partial<R> = {}): R => ({ code, prec: P.ATOM, kind, ...extra });

export function wrap(r: R, min: number): string {
  return r.prec < min ? `(${r.code})` : r.code;
}

/** Generate an expression and return just its code. */
export function expr(g: Gen, e: Expr, c: ExprCtx): string {
  return gen(g, e, c).code;
}

const BIN: Record<string, [string, number]> = {
  '+': ['+', P.ADD], '-': ['-', P.ADD], '*': ['*', P.MUL], '/': ['/', P.MUL],
  '>': ['>', P.REL], '<': ['<', P.REL], '>=': ['>=', P.REL], '<=': ['<=', P.REL],
  '==': ['===', P.EQ], '!=': ['!==', P.EQ], and: ['&&', P.AND], or: ['||', P.OR],
};

export function gen(g: Gen, e: Expr, c: ExprCtx): R {
  switch (e.kind) {
    case 'literal':
      if (e.valueType === 'string') return atom(jsString(String(e.value)), 'data');
      if (e.valueType === 'number' && Number(e.value) < 0) return { code: String(e.value), prec: P.UNARY, kind: 'data' };
      return atom(String(e.value), 'data');
    case 'template': {
      let s = '`';
      for (const part of e.parts) {
        s += typeof part === 'string' ? templateText(part) : '${vi.str(' + expr(g, part, c) + ')}';
      }
      return atom(s + '`', 'data');
    }
    case 'path':
      return atom(`require(${jsString('./' + e.path.replace(/^[/\\]+/, ''))})`);
    case 'var':
      return resolveVar(g, e, c);
    case 'array':
      return genArray(g, e.elements, c);
    case 'object':
      return atom(objectCode(e.properties.map((p) => `${objKey(p.key)}: ${expr(g, p.value, c)}`)), 'data');
    case 'kvpair':
      return atom(objectCode([kvEntry(g, e.key, e.value, c)]), 'data');
    case 'binary': {
      if (e.op === 'in') {
        return { code: `vi.indexOf(${expr(g, e.right, c)}, ${expr(g, e.left, c)}) >= 0`, prec: P.REL, kind: 'other' };
      }
      const [op, p] = BIN[e.op]!;
      const l = gen(g, e.left, c);
      const r = gen(g, e.right, c);
      return { code: `${wrap(l, p)} ${op} ${wrap(r, p + 1)}`, prec: p, kind: 'other' };
    }
    case 'unary': {
      const o = gen(g, e.operand, c);
      const op = e.op === 'not' ? '!' : '-';
      let code = wrap(o, P.UNARY);
      if (op === '-' && code.startsWith('-')) code = `(${code})`;
      return { code: op + code, prec: P.UNARY, kind: 'other' };
    }
    case 'ternary': {
      const cond = gen(g, e.condition, c);
      const t = gen(g, e.thenExpr, c);
      const f = gen(g, e.elseExpr, c);
      return atom(`(${wrap(cond, P.OR)} ? ${wrap(t, P.OR)} : ${wrap(f, P.OR)})`);
    }
    case 'member':
      return genMember(g, e, c);
    case 'index': {
      const obj = gen(g, e.object, c);
      if (obj.kind === 'keyword' && e.object.kind === 'var' && COLORS.has(e.object.name) &&
        e.index.kind === 'literal' && e.index.valueType === 'number') {
        return atom(`vi.shade(${obj.code}, ${e.index.value})`);
      }
      const kind: Kind = obj.kind === 'data' ? 'data' : 'other';
      return atom(`${wrap(obj, P.ATOM)}[${expr(g, e.index, c)}]`, kind);
    }
    case 'call':
      return genCall(g, e, c);
    case 'method_call':
      return genMethod(g, e, c);
    case 'inline_container':
      report(g, 'warning', 'codegen/unsupported', `An inline container ('${e.container.name}') can only be used in 'children'`, e.loc);
      return atom('null');
  }
}

/**
 * A quoted asset path ("\\assets\\x.png") where a path is expected: warn and still `require` it.
 * Returns null when the value is not a string literal (or is a URL).
 */
export function quotedPath(g: Gen, e: Expr): string | null {
  if (e.kind !== 'literal' || e.valueType !== 'string') return null;
  const p = String(e.value).replace(/\\+/g, '/').replace(/^\/+/, '');
  if (/^[a-z]+:/i.test(p)) return null; // a URL stays a string
  report(g, 'warning', 'codegen/quoted-path',
    'Asset paths are written without quotes, e.g. \\assets\\logo.png', e.loc);
  return `require(${jsString('./' + p)})`;
}

export function objectCode(entries: string[]): string {
  return entries.length === 0 ? '{}' : `{ ${entries.join(', ')} }`;
}

function kvEntry(g: Gen, key: string | Expr, value: Expr, c: ExprCtx): string {
  if (typeof key === 'string') return `${objKey(key)}: ${expr(g, value, c)}`;
  return `[${expr(g, key, c)}${g.ts ? ' as any' : ''}]: ${expr(g, value, c)}`;
}

function genArray(g: Gen, elements: Expr[], c: ExprCtx): R {
  if (elements.length > 0 && elements.every((el) => el.kind === 'kvpair' && typeof el.key === 'string')) {
    // [font: bold, size: 16] → { font: 'bold', size: 16 }
    return atom(objectCode(elements.map((el) => (el.kind === 'kvpair' ? kvEntry(g, el.key, el.value, c) : ''))), 'data');
  }
  return atom(`[${elements.map((el) => expr(g, el, c)).join(', ')}]`, 'data');
}

/** The container a bare name refers to from the current container (locals first, then globals). */
export function lookupContainer(g: Gen, from: ContainerInfo | null, name: string): ContainerInfo | null {
  for (let k = from; k; k = k.parent) {
    const hit = k.locals.get(name);
    if (hit) return hit;
  }
  return g.a.globals.get(name) ?? null;
}

function containerRef(g: Gen, info: ContainerInfo, c: ExprCtx): R {
  if (c.hasCtx && c.container === info) {
    c.ctxUsed.v = true;
    return atom('ctx.self', 'ref', { info });
  }
  return atom(g.a.refCode(info), 'ref', { info });
}

function resolveVar(g: Gen, e: VarExpr, c: ExprCtx): R {
  const name = e.name;
  const keyword = atom(jsString(name), 'keyword');
  const b = c.scope?.lookup(name);
  if (b) return atom(b.js);
  if (g.a.vars.has(name)) {
    if (c.dynamicRef) c.dynamicRef.v = true;
    return atom(`S.${name}`, 'data');
  }
  if (c.keywords || c.constMode) return keyword;
  const fn = resolveFn(g.a, c.scope?.fn ?? null, name);
  if (fn && !fn.isComponent) return atom(fn.js);
  const info = lookupContainer(g, c.container, name);
  if (info) return containerRef(g, info, c);
  if (g.a.screenNames.includes(name)) return atom(`vi.screen(${jsString(name)})`);
  if (name === 'config') return atom('CONFIG', 'data');
  const hidden = g.a.nestedByName.get(name);
  if (hidden && hidden.length > 0) {
    const owner = hidden[0]!.parent!.name;
    report(g, 'warning', 'codegen/not-visible',
      `'${name}' is defined inside '${owner}' and is not visible here; use '${owner}.${name}'`, e.loc);
    return atom(g.a.refCode(hidden[0]!), 'ref', { info: hidden[0]! });
  }
  return keyword;
}

function genMember(g: Gen, e: MemberExpr, c: ExprCtx): R {
  const field = e.field;
  if (e.object.kind === 'var' && !c.scope?.lookup(e.object.name)) {
    if (e.object.name === 'repeat_by' && field === 'index') {
      if (c.hasCtx) {
        c.ctxUsed.v = true;
        return atom('ctx.index');
      }
      report(g, 'warning', 'codegen/repeat-index', "'repeat_by.index' is only available inside a container", e.loc);
      return atom('0');
    }
    if (e.object.name === 'config' && !g.a.vars.has('config')) return atom(`CONFIG.${field}`, 'data');
  }
  const obj = gen(g, e.object, c);
  switch (obj.kind) {
    case 'ref': {
      if (INSTANCE_RE.test(field)) return atom(`${obj.code}.child('${field}')`, 'ref');
      if (field === 'children') return atom(`${obj.code}.children`, 'refs', { base: obj.code });
      const local = obj.info?.locals.get(field);
      if (local) return atom(`${obj.code}.child('${field}')`, 'ref', { info: local });
      return atom(`vi.get(${obj.code}, '${field}')`);
    }
    case 'refs':
      if (INSTANCE_RE.test(field)) return atom(`${obj.base}.child('${field}')`, 'ref');
      return atom(`vi.get(${obj.code}, '${field}')`);
    case 'data':
      return atom(`${wrap(obj, P.ATOM)}.${field}`, 'data');
    default:
      return atom(`vi.get(${obj.code}, '${field}')`);
  }
}

/** Is this expression a call that returns a Promise (wait_sec or an async function)? */
export function isAsyncCall(g: Gen, e: Expr, c: ExprCtx): boolean {
  if (e.kind !== 'call' || e.callee.kind !== 'var') return false;
  const name = e.callee.name;
  if (c.scope?.lookup(name)) return false;
  const fn = resolveFn(g.a, c.scope?.fn ?? null, name);
  if (fn) return fn.isAsync;
  return name === 'wait_sec';
}

function genCall(g: Gen, e: CallExpr, c: ExprCtx): R {
  const args = () => e.args.map((a) => expr(g, a, c)).join(', ');
  if (e.callee.kind !== 'var') return atom(`${wrap(gen(g, e.callee, c), P.ATOM)}(${args()})`);
  const name = e.callee.name;
  const b = c.scope?.lookup(name);
  if (b) return atom(`${b.js}(${args()})`);
  const fn = resolveFn(g.a, c.scope?.fn ?? null, name);
  if (fn) {
    if (fn.isComponent) {
      report(g, 'error', 'codegen/container-call',
        `'${name}' is a container (it has attribute lines); use it in 'children', not as a function`, e.callee.loc);
      return atom('undefined');
    }
    if (c.dynamicRef) c.dynamicRef.v = true;
    const call = `${fn.js}(${args()})`;
    return fn.isAsync && c.inAsync ? { code: `await ${call}`, prec: P.UNARY, kind: 'other' } : atom(call);
  }
  const builtin = genBuiltin(g, e, name, c);
  if (builtin) return builtin;
  report(g, 'error', 'codegen/unknown-function', `Unknown function '${name}'`, e.callee.loc);
  return atom(`${safeIdent(name)}(${args()})`);
}

function genBuiltin(g: Gen, e: CallExpr, name: string, c: ExprCtx): R | null {
  const a = e.args;
  const arg = (i: number) => (a[i] ? expr(g, a[i]!, c) : 'undefined');
  switch (name) {
    case 'length':
      return atom(`vi.length(${arg(0)})`);
    case 'print':
      return atom(`vi.print(${a.map((x) => expr(g, x, c)).join(', ')})`);
    case 'range':
      return atom(`vi.range(${arg(0)}, ${arg(1)})`);
    case 'rgb':
      return atom(`vi.rgb(${a.slice(0, 4).map((x) => expr(g, x, c)).join(', ')})`);
    case 'visit':
      return atom(`vi.visit(${arg(0)})`);
    case 'go_back':
      return atom('vi.goBack()');
    case 'wait_sec':
      return c.inAsync ? { code: `await vi.wait(${arg(0)})`, prec: P.UNARY, kind: 'other' } : atom(`vi.wait(${arg(0)})`);
    case 'random': {
      // random(number in range(a, b)), random(range(a, b)) or random(a, b)
      let inner: Expr | undefined = a[0];
      if (a.length === 1 && inner?.kind === 'binary' && inner.op === 'in') inner = inner.right;
      if (a.length === 1 && inner?.kind === 'call' && inner.callee.kind === 'var' && inner.callee.name === 'range') {
        return atom(`vi.random(${inner.args.map((x) => expr(g, x, c)).join(', ')})`);
      }
      return atom(`vi.random(${a.map((x) => expr(g, x, c)).join(', ')})`);
    }
    case 'go_to': {
      const t = a[0];
      const target = t?.kind === 'var' ? t.name : t?.kind === 'literal' && t.valueType === 'string' ? String(t.value) : null;
      if (target === null) return atom(`vi.goTo(${arg(0)})`);
      if (g.a.globals.has(target) && !g.a.globals.get(target)!.fn) g.screenTargets.add(target);
      else report(g, 'warning', 'codegen/unknown-screen', `go_to(): no top-level container named '${target}'`, t!.loc);
      return atom(`vi.goTo(${jsString(target)})`);
    }
    case 'play':
      // The runtime warns that media playback is not supported yet.
      return atom(`vi.play(${arg(0)})`);
    case 'every':
      // every(seconds, action): the action is written like an event handler (step() or [a(), b()]).
      g.usesTimers = true;
      return atom(`vi.every(${arg(0)}, ${a[1] ? genHandler(g, a[1], c) : 'undefined'})`);
    case 'stop':
      return atom(`vi.stop(${arg(0)})`);
  }
  return null;
}

function genMethod(g: Gen, e: MethodCallExpr, c: ExprCtx): R {
  const args = e.args.map((a) => expr(g, a, c));
  switch (e.method) {
    case 'add':
    case 'remove':
      return atom(`vi.${e.method}(${expr(g, e.object, c)}, ${args.join(', ')})`);
    case 'index':
      return atom(`vi.indexOf(${expr(g, e.object, c)}, ${args.join(', ')})`);
    case 'id': {
      const id = e.args[0];
      const code = id?.kind === 'var' ? jsString(id.name) : (args[0] ?? "''");
      return atom(`vi.byId(${code})`, 'ref');
    }
  }
  report(g, 'warning', 'codegen/unknown-method', `Unknown method '${e.method}'`, e.loc);
  return atom(`${wrap(gen(g, e.object, c), P.ATOM)}.${e.method}(${args.join(', ')})`);
}

/**
 * An event handler value: `f()` → `() => f()`, `[f(), g()]` → `() => { f(); g(); }`
 * (async and awaited in order when one of them is async), a function name → `() => f()`.
 */
export function genHandler(g: Gen, value: Expr, c: ExprCtx): string {
  const sync: ExprCtx = { ...c, inAsync: false };
  if (value.kind === 'array') {
    const isAsync = value.elements.some((el) => isAsyncCall(g, el, c));
    const inner: ExprCtx = { ...c, inAsync: isAsync };
    const body = value.elements.map((el) => `${expr(g, el, inner)};`).join(' ');
    if (body === '') return '() => {}';
    return `${isAsync ? 'async ' : ''}() => { ${body} }`;
  }
  if (value.kind === 'var' && !c.scope?.lookup(value.name)) {
    const fn = resolveFn(g.a, c.scope?.fn ?? null, value.name);
    if (fn && !fn.isComponent) return `() => ${fn.js}()`;
    if (value.name === 'go_back') return '() => vi.goBack()';
  }
  const r = gen(g, value, sync);
  return `() => ${r.code.startsWith('{') ? `(${r.code})` : r.code}`;
}
