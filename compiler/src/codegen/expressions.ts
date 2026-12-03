/** Expression translation (Vi expression → one line of TypeScript). */
import type { CallExpr, DurationExpr, Expr, MemberExpr, MethodCallExpr, VarExpr } from '../ast';
import { BUILTINS, UNIT_SECONDS, VALUE_PROPS, type BuiltinEntry } from '../vocab';
import { resolveFn, type ContainerInfo } from './analysis';
import { report, type ExprCtx, type Gen } from './context';
import { genAction } from './statements';
import { COLORS, jsString, objKey, safeIdent, templateText } from './names';

/** Helper words read through vi.get (`items.count`, `name.upper`, `now().weekday`): an own field wins. */
const LIST_PROPS = new Set(['count', 'first', 'last', ...VALUE_PROPS.map((p) => p.name)]);
/** Built-ins compiled the plain way (`vi.<js>(…)`), by name. */
const PLAIN_BUILTINS = new Map<string, BuiltinEntry>(BUILTINS.filter((b) => b.js).map((b) => [b.name, b]));
/** Built-ins that give back their answer later (awaited like wait). */
export const ASYNC_BUILTINS: ReadonlySet<string> = new Set(['wait', ...BUILTINS.filter((b) => b.async).map((b) => b.name)]);
/** Methods on values compiled to `vi.call(value, 'name', …)`. */
const VALUE_METHODS = new Set(['join', 'starts_with', 'ends_with', 'split', 'replace', 'round', 'money', 'distance_to']);
const isDuration = (e: Expr): boolean => e.kind === 'duration' || (e.kind === 'unary' && e.operand.kind === 'duration');
/** Built-in screen-size words. */
const DEVICE_WORDS = new Set(['phone', 'tablet', 'desktop']);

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
const isEmptyLit = (e: Expr): boolean => e.kind === 'literal' && e.valueType === 'empty';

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
      if (e.valueType === 'empty') return atom('null', 'data');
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
      checkLanguages(g, e);
      return atom(objectCode(e.properties.map((p) => `${objKey(p.key)}: ${expr(g, p.value, c)}`)), 'data');
    case 'kvpair':
      return atom(objectCode([kvEntry(g, e.key, e.value, c)]), 'data');
    case 'binary': {
      if (e.op === 'in') {
        return { code: `vi.indexOf(${expr(g, e.right, c)}, ${expr(g, e.left, c)}) >= 0`, prec: P.REL, kind: 'other' };
      }
      // x == empty / x != empty: no value, "", [] and {} are all empty (0 and false are not)
      if ((e.op === '==' || e.op === '!=') && (isEmptyLit(e.left) || isEmptyLit(e.right))) {
        const other = isEmptyLit(e.left) ? e.right : e.left;
        const test = `vi.isEmpty(${expr(g, other, c)})`;
        return e.op === '==' ? atom(test) : { code: `!${test}`, prec: P.UNARY, kind: 'other' };
      }
      // a date and a time: now() + 3 days, deadline - 2 hours
      if ((e.op === '+' || e.op === '-') && (isDuration(e.left) || isDuration(e.right)) && !(isDuration(e.left) && isDuration(e.right))) {
        return atom(`vi.timeMath(${expr(g, e.left, c)}, ${jsString(e.op)}, ${expr(g, e.right, c)})`);
      }
      const [op, p] = BIN[e.op]!;
      const l = gen(g, e.left, c);
      const r = gen(g, e.right, c);
      // pages.page == home_page: a container is compared by its name
      if ((e.op === '==' || e.op === '!=') && (l.kind === 'ref' || r.kind === 'ref')) {
        const test = `vi.same(${l.code}, ${r.code})`;
        return e.op === '==' ? atom(test) : { code: `!${test}`, prec: P.UNARY, kind: 'other' };
      }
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
    case 'action':
      return { code: genAction(g, e.body, c), prec: P.ARROW, kind: 'other' };
    case 'duration':
      return genDuration(g, e, c);
  }
}

/** `{ english: "Hi", yoruba: "Bawo" }` with `config: languages:`: every language should be there. */
function checkLanguages(g: Gen, e: Extract<Expr, { kind: 'object' }>): void {
  const langs = g.languages;
  if (!langs || langs.length < 2 || e.properties.length === 0) return;
  const keys = e.properties.map((p) => p.key);
  if (!keys.every((k) => langs.includes(k))) return;
  const missing = langs.filter((l) => !keys.includes(l));
  if (missing.length > 0) {
    report(g, 'warning', 'codegen/missing-language', `This text has no ${missing.join(', ')} version; the first language (${langs[0]}) shows instead`, e.loc);
  }
}

/** Names of containers that are pages: children of a container with `arrange: pages`. */
function pageNames(g: Gen): Set<string> {
  if (g.pages) return g.pages;
  const out = new Set<string>();
  const hasPages = (v: Expr): boolean =>
    (v.kind === 'var' && v.name === 'pages') || (v.kind === 'array' && v.elements.some(hasPages));
  for (const info of g.a.ordered) {
    const arrange = info.attributes.find((x) => x.name === 'arrange');
    if (!arrange || !hasPages(arrange.value)) continue;
    const kids = info.attributes.find((x) => x.name === 'children')?.value;
    for (const el of kids?.kind === 'array' ? kids.elements : []) {
      if (el.kind === 'var') out.add(el.name);
      else if (el.kind === 'inline_container') out.add(el.container.name);
      else if (el.kind === 'call' && el.callee.kind === 'var') out.add(el.callee.name);
    }
  }
  g.pages = out;
  return out;
}

/** `3 minutes` → 180 (seconds); `delay minutes` → `S.delay * 60`. */
function genDuration(g: Gen, e: DurationExpr, c: ExprCtx): R {
  const per = UNIT_SECONDS[e.unit];
  if (per === undefined) {
    // months and years follow the calendar: only dates can add them (now() + 1 month)
    const months = e.unit === 'year' ? 12 : 1;
    const v = gen(g, e.value, c);
    return atom(`vi.months(${months === 1 ? v.code : `${wrap(v, P.MUL)} * 12`})`);
  }
  if (e.value.kind === 'literal' && e.value.valueType === 'number') {
    const n = Number(e.value.value) * per;
    return n < 0 ? { code: String(n), prec: P.UNARY, kind: 'data' } : atom(String(parseFloat(n.toFixed(10))), 'data');
  }
  const v = gen(g, e.value, c);
  return per === 1 ? v : { code: `${wrap(v, P.MUL)} * ${per}`, prec: P.MUL, kind: 'other' };
}

/**
 * A time where a plain number was written (`wait(3)`): every time needs a unit word.
 * Only number literals are flagged; a variable may already hold a time.
 */
export function needsUnit(g: Gen, e: Expr | undefined, where: string): void {
  if (!e) return;
  if (e.kind === 'ternary') {
    needsUnit(g, e.thenExpr, where);
    needsUnit(g, e.elseExpr, where);
    return;
  }
  if (e.kind === 'duration' && (e.unit === 'month' || e.unit === 'year')) {
    report(g, 'error', 'codegen/unsupported', `${e.unit}s follow the calendar, so they only work with dates (now() + 1 ${e.unit}); use days or weeks in ${where}`, e.loc);
    return;
  }
  const plain = (x: Expr): boolean =>
    (x.kind === 'literal' && x.valueType === 'number') ||
    (x.kind === 'unary' && x.op === '-' && plain(x.operand)) ||
    (x.kind === 'binary' && ['+', '-', '*', '/'].includes(x.op) && plain(x.left) && plain(x.right));
  if (plain(e)) {
    report(g, 'error', 'codegen/missing-unit', `Add a unit to the time in ${where}, e.g. 3 seconds`, e.loc);
  }
}

/**
 * A quoted file name ("logo.png") where an asset is expected: warn that files are written `@logo.png`.
 * Returns null when the value is not a string literal (or is a URL, which stays a string).
 */
export function quotedPath(g: Gen, e: Expr): string | null {
  if (e.kind !== 'literal' || e.valueType !== 'string') return null;
  const p = String(e.value);
  if (/^[a-z]+:/i.test(p)) return null;
  report(g, 'warning', 'codegen/quoted-path', `Asset files are written with @ and no quotes, e.g. @${p.replace(/^.*[\\/]/, '') || 'logo.png'}`, e.loc);
  return 'undefined';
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
  const jsx = g.js?.get(name);
  if (jsx && jsx.exp.kind !== 'component') return atom(`${jsx.mod}.${name}`, 'data');
  const info = lookupContainer(g, c.container, name);
  if (info) return containerRef(g, info, c);
  if (g.a.screenNames.includes(name)) return atom(`vi.screen(${jsString(name)})`);
  if (DEVICE_WORDS.has(name)) return atom(`vi.device(${jsString(name)})`);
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
    if (e.object.name === 'repeat_by' && (field === 'index' || field === 'x' || field === 'y')) {
      if (c.hasCtx) {
        c.ctxUsed.v = true;
        return atom(`ctx.${field}`);
      }
      report(g, 'warning', 'codegen/repeat-index', `'${field}' is only available inside a repeated container`, e.loc);
      return atom('0');
    }
    if (e.object.name === 'config' && !g.a.vars.has('config')) return atom(`CONFIG.${field}`, 'data');
  }
  const obj = gen(g, e.object, c);
  switch (obj.kind) {
    case 'ref': {
      if (field === 'children') return atom(`${obj.code}.children`, 'refs', { base: obj.code });
      const local = obj.info?.locals.get(field);
      if (local) return atom(`${obj.code}.child('${field}')`, 'ref', { info: local });
      return atom(`vi.get(${obj.code}, '${field}')`);
    }
    case 'refs':
      return atom(`vi.get(${obj.code}, '${field}')`);
    case 'data':
      // list helpers (items.count, .first, .last) work on lists and on text
      if (LIST_PROPS.has(field)) return atom(`vi.get(${obj.code}, '${field}')`);
      return atom(`${wrap(obj, P.ATOM)}.${field}`, 'data');
    default:
      return atom(`vi.get(${obj.code}, '${field}')`);
  }
}

/** Is this expression a call that returns a Promise (wait or an async function)? */
export function isAsyncCall(g: Gen, e: Expr, c: ExprCtx): boolean {
  if (e.kind !== 'call' || e.callee.kind !== 'var') return false;
  const name = e.callee.name;
  if (c.scope?.lookup(name)) return false;
  const fn = resolveFn(g.a, c.scope?.fn ?? null, name);
  if (fn) return fn.isAsync;
  const jsx = g.js?.get(name);
  if (jsx) return jsx.exp.async;
  return ASYNC_BUILTINS.has(name);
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
  const jsx = g.js?.get(name);
  if (jsx) {
    if (jsx.exp.kind === 'component') {
      report(g, 'error', 'codegen/container-call', `'${name}' is a component from ${jsx.exp.file}; use it in 'children', not as a function`, e.callee.loc);
      return atom('undefined');
    }
    if (c.dynamicRef) c.dynamicRef.v = true;
    const call = `${jsx.mod}.${name}(${e.args.map((x) => expr(g, x, c)).join(', ')})`;
    return jsx.exp.async && c.inAsync ? { code: `await ${call}`, prec: P.UNARY, kind: 'other' } : atom(call, 'data');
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
    case 'wait':
      needsUnit(g, a[0], 'wait()');
      return c.inAsync ? { code: `await vi.wait(${arg(0)})`, prec: P.UNARY, kind: 'other' } : atom(`vi.wait(${arg(0)})`);
    case 'random':
      return atom(`vi.random(${a.map((x) => expr(g, x, c)).join(', ')})`);
    case 'go_to': {
      // go_to(screen), go_to(screen, fade), go_to(details(task)) for a screen that takes values
      const t = a[0];
      const how = a[1] ? `, ${expr(g, a[1], { ...c, keywords: true })}` : '';
      // go_to(page): a page of an `arrange: pages` container switches only that area
      if (t?.kind === 'var' && !c.scope?.lookup(t.name) && pageNames(g).has(t.name)) {
        return atom(`vi.goToPage(${jsString(t.name)}${how})`);
      }
      if (t?.kind === 'call' && t.callee.kind === 'var') {
        const info = g.a.globals.get(t.callee.name);
        const params = info?.fn?.def.params ?? [];
        if (!info || !info.fn) {
          report(g, 'warning', 'codegen/unknown-screen', `go_to(): no screen named '${t.callee.name}' that takes values`, t.callee.loc);
          return atom(`vi.goTo(${jsString(t.callee.name)})`);
        }
        g.screenTargets.add(info.name);
        const props = params.map((p, i) => `${objKey(p)}: ${t.args[i] ? expr(g, t.args[i]!, c) : 'undefined'}`);
        return atom(`vi.goTo(${jsString(info.name)}${how || ", 'slide'"}, ${objectCode(props)})`);
      }
      const target = t?.kind === 'var' ? t.name : t?.kind === 'literal' && t.valueType === 'string' ? String(t.value) : null;
      if (target === null) return atom(`vi.goTo(${arg(0)}${how})`);
      if (g.a.globals.has(target) && !g.a.globals.get(target)!.fn) g.screenTargets.add(target);
      else report(g, 'warning', 'codegen/unknown-screen', `go_to(): no top-level container named '${target}'`, t!.loc);
      return atom(`vi.goTo(${jsString(target)}${how})`);
    }
    case 'play':
      // play(sound) or play(sound, loop)
      return atom(`vi.play(${a[0] ? arg(0) : ''}${a[1] ? `, ${expr(g, a[1], { ...c, keywords: true })}` : ''})`);
    case 'every':
      // every(seconds, action): the action is written like an event handler (step() or [a(), b()]).
      g.usesTimers = true;
      needsUnit(g, a[0], 'every()');
      return atom(`vi.every(${arg(0)}, ${a[1] ? genHandler(g, a[1], c) : 'undefined'})`);
    case 'stop': {
      // stop(timer), stop(box) (its audio / video), or stop(sounds): every sound.
      const t = a[0];
      if (t?.kind === 'var' && t.name === 'sounds' && !c.scope?.lookup('sounds') && !g.a.vars.has('sounds')
        && !lookupContainer(g, c.container, 'sounds')) return atom('vi.stopSounds()');
      return atom(`vi.stop(${arg(0)})`);
    }
    case 'pause':
      return atom(`vi.pause(${a[0] ? arg(0) : ''})`);
    case 'after':
      // after(time, action): once, later
      g.usesTimers = true;
      needsUnit(g, a[0], 'after()');
      return atom(`vi.after(${arg(0)}, ${a[1] ? genHandler(g, a[1], c) : 'undefined'})`);
    case 'reset': {
      const t = a[0];
      if (!t || t.kind !== 'var' || c.scope?.lookup(t.name) || !g.a.vars.has(t.name)) {
        report(g, 'error', 'codegen/reset-what', 'reset() takes the name of a top-level variable, e.g. reset(best_score)', t?.loc ?? e.loc);
        return atom('undefined');
      }
      g.usesReset = true;
      return atom(`vi.reset(S, ${jsString(t.name)})`);
    }
  }
  const b = PLAIN_BUILTINS.get(name);
  if (!b) return null;
  for (const i of b.times ?? []) needsUnit(g, a[i], `${name}()`);
  const ac: ExprCtx = b.words ? { ...c, keywords: true } : c;
  const call = `vi.${b.js}(${a.map((x) => expr(g, x, ac)).join(', ')})`;
  return b.async && c.inAsync ? { code: `await ${call}`, prec: P.UNARY, kind: 'other' } : atom(call);
}

function genMethod(g: Gen, e: MethodCallExpr, c: ExprCtx): R {
  const args = e.args.map((a) => expr(g, a, c));
  switch (e.method) {
    case 'add':
    case 'remove':
      return atom(`vi.${e.method}(${expr(g, e.object, c)}, ${args.join(', ')})`);
    case 'index':
      return atom(`vi.indexOf(${expr(g, e.object, c)}, ${args.join(', ')})`);
    case 'has':
      return { code: `vi.indexOf(${expr(g, e.object, c)}, ${args.join(', ')}) >= 0`, prec: P.REL, kind: 'other' };
    case 'clear':
      return atom(`vi.clear(${expr(g, e.object, c)})`);
    case 'at': {
      // a repeated copy: cell.at(1, 1), task_row.at(4)
      const obj = gen(g, e.object, c);
      return atom(`${wrap(obj, P.ATOM)}.at(${args.join(', ')})`, 'ref');
    }
  }
  if (VALUE_METHODS.has(e.method)) {
    // price.round(2), name.split(","), here.distance_to(shop)
    return atom(`vi.call(${expr(g, e.object, c)}, ${jsString(e.method)}${args.map((x) => `, ${x}`).join('')})`);
  }
  report(g, 'warning', 'codegen/unknown-method', `Unknown method '${e.method}'`, e.loc);
  return atom(`${wrap(gen(g, e.object, c), P.ATOM)}.${e.method}(${args.join(', ')})`);
}

/**
 * An event handler value: `f()` → `() => f()`, `[f(), g()]` → `() => { f(); g(); }`
 * (async and awaited in order when one of them is async), a function name → `() => f()`.
 */
export function genHandler(g: Gen, value: Expr, c: ExprCtx): string {
  if (value.kind === 'action') return genAction(g, value.body, c);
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
