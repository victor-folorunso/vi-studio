/**
 * Symbol table: every declaration (containers, functions, variables, params,
 * locals, for-loop variables, container bindings, config screens) and every
 * occurrence of a name in the program, resolved with the codegen's scope rules
 * (local → param → state variable → function → container → screen → config).
 *
 * Built once per document (lazily) from the parsed (or recovered) Program.
 */
import type { Attribute, ContainerDef, Expr, FunctionDef, Loc, MemberExpr, Program, Stmt } from '../ast';
import { childrenAttr, collectLocals, inlineContainers } from '../codegen/analysis';
import { KEYWORD_ATTRS } from '../codegen/names';
import { eachStmt, varNames } from '../codegen/walk';
import { ATTRIBUTE_NAMES, BUILTINS, COLOR_NAMES, DIRECTIONS, FONTS, ICONS, SHAPES, SPECIAL_VALUES } from '../vocab';
import { type Scan, tokenFrom } from './scan';
import { cmpPos, loc } from './util';

export type SymKind =
  | 'container'
  | 'function'
  | 'parameterised_container'
  | 'variable'
  | 'parameter'
  | 'local'
  | 'config'
  | 'screen';

export interface Scope {
  parent: Scope | null;
  names: Map<string, Sym>;
  /** Function (or parameterised container) this scope belongs to. */
  fn: Sym | null;
  /** Container whose attributes are evaluated here. */
  container: Sym | null;
  loc: Loc;
}

export interface WCtx {
  scope: Scope | null;
  container: Sym | null;
  fn: Sym | null;
  /** Bare words are keyword values (type: button). */
  keywords?: boolean;
  /** Variable / config initialisers. */
  constMode?: boolean;
  /** The attribute whose value is being walked. */
  attr?: string;
}

export interface Sym {
  id: number;
  name: string;
  kind: SymKind;
  /** Name range. */
  decl: Loc;
  /** Whole definition. */
  full: Loc;
  /** Variables / locals / bindings: the first assigned value, and where it's evaluated. */
  value?: Expr;
  valueCtx?: WCtx;
  /** For-loop variable: the iterable. */
  iterable?: Expr;
  /** Containers (and parameterised containers): attribute lines. */
  attributes?: Attribute[];
  def?: ContainerDef;
  /** Local child containers. */
  locals?: Map<string, Sym>;
  /** Enclosing container (nested containers) or function (nested functions, params, locals). */
  parent?: Sym | null;
  fnDef?: FunctionDef;
  params?: Sym[];
  /** Nested functions. */
  nested?: Map<string, Sym>;
  /** Own scope (functions, containers). */
  scope?: Scope;
  /** Container-local binding (`item: …`). */
  isBinding?: boolean;
  isForVar?: boolean;
  isMain?: boolean;
  /** A colour named in `themes:` (one per name, whichever theme comes first). */
  isThemeColour?: boolean;
  /** A theme, a language or a product: a name `use_theme()`, `use_language()`, `buy()` take. */
  wordOf?: 'theme' | 'language' | 'product';
  /** Comment directly above the definition. */
  doc?: string;
  /** Defined in another file of the project (imported); its locations are in that file. */
  file?: string;
}

export type OccRole =
  | 'symbol'
  | 'attribute'
  | 'configKey'
  | 'splashKey'
  | 'value'
  | 'builtin'
  | 'method'
  | 'children'
  | 'repeat'
  | 'property'
  | 'unknown';

export interface Occ {
  loc: Loc;
  name: string;
  role: OccRole;
  sym?: Sym;
  decl?: boolean;
  write?: boolean;
  /** attribute / instance / children: the container it belongs to (null when unknown). */
  owner?: Sym | null;
  /** value: the attribute this value belongs to. */
  attr?: string;
  /** value: `blue[600]` shade. */
  shade?: number;
  /** Used as a call (`f(…)`). */
  call?: boolean;
}

export interface CallSite {
  args: Expr[];
  ctx: WCtx;
}

export interface SymbolTable {
  program: Program;
  syms: Sym[];
  vars: Map<string, Sym>;
  /** Top-level functions, including parameterised containers. */
  functions: Map<string, Sym>;
  /** Global containers and parameterised containers. */
  containers: Map<string, Sym>;
  nestedByName: Map<string, Sym[]>;
  screens: Map<string, Sym>;
  config: Sym | null;
  occs: Occ[];
  byLine: Map<number, Occ[]>;
  refs: Map<Sym, Occ[]>;
  /** Header line → scope (functions, containers, for loops). */
  scopeByLine: Map<number, Scope>;
  /** Header line → container / function symbol. */
  defByLine: Map<number, Sym>;
  callSites: Map<Sym, CallSite[]>;
  global: Scope;
}

/** `index`, `x` and `y` inside a container that has `repeat:` (the copy's number, column and row). */
export function repeatWord(name: string, c: { container?: Sym | null }): boolean {
  if (name !== 'index' && name !== 'x' && name !== 'y') return false;
  // this container repeats, or one it is written inside does
  for (let k = c.container ?? null; k; k = k.parent ?? null) if (k.attributes?.some((a) => a.name === 'repeat')) return true;
  return false;
}

const VALUE_WORDS: ReadonlySet<string> = new Set([
  ...COLOR_NAMES,
  ...SPECIAL_VALUES.map((v) => v.name),
  ...SHAPES.map((v) => v.name),
  ...FONTS.map((v) => v.name),
  ...DIRECTIONS.map((v) => v.name),
  ...ICONS,
  ...ICONS.map((i) => `${i}_filled`),
  // go_to(x, fade), shake(screen), config text_size: follow_phone
  'fade', 'slide', 'none', 'screen', 'follow_phone',
]);
export const BUILTIN_NAMES: ReadonlySet<string> = new Set(BUILTINS.map((b) => b.name));

export function lookupScope(s: Scope | null, name: string): Sym | null {
  for (let k = s; k; k = k.parent) {
    const hit = k.names.get(name);
    if (hit) return hit;
  }
  return null;
}

function hasAttributeStmt(def: FunctionDef): boolean {
  return def.body.some((s) => s.kind === 'attribute');
}

/** Comment text on the line(s) directly above `line`, if any. */
function docAbove(scanned: Scan, line: number): string | undefined {
  const above = line - 1;
  const inf = scanned.info[above];
  if (!inf || !inf.blank) return undefined;
  // the comment token that ends on that line
  for (let k = Math.max(0, inf.firstTok - 1); k < inf.endTok && k < scanned.tokens.length; k++) {
    const t = scanned.tokens[k];
    if (t.type === 'comment' && t.endLine === above) {
      const text = t.text.replace(/^<#/, '').replace(/#>$/, '');
      const lines = text.split('\n').map((l) => l.trim());
      const out = lines.join('\n').trim();
      return out || undefined;
    }
  }
  return undefined;
}

/**
 * `external`: definitions merged in from imported files (locations carry `file`). They
 * resolve names and feed completions and hover, but have no occurrences in this file.
 */
export function buildSymbols(program: Program, scanned: Scan, external: Program | null = null): SymbolTable {
  let nextId = 1;
  const syms: Sym[] = [];
  const occs: Occ[] = [];
  const vars = new Map<string, Sym>();
  const functions = new Map<string, Sym>();
  const containers = new Map<string, Sym>();
  const nestedByName = new Map<string, Sym[]>();
  const screens = new Map<string, Sym>();
  const scopeByLine = new Map<number, Scope>();
  const defByLine = new Map<number, Sym>();
  const callSites = new Map<Sym, CallSite[]>();
  const whole = loc(1, 1, scanned.lines.length + 1, 1);
  const global: Scope = { parent: null, names: new Map(), fn: null, container: null, loc: whole };

  const mk = (name: string, kind: SymKind, decl: Loc, full: Loc, extra: Partial<Sym> = {}): Sym => {
    const s: Sym = { id: nextId++, name, kind, decl, full, ...extra };
    syms.push(s);
    return s;
  };
  const occ = (o: Occ): void => {
    occs.push(o);
  };

  // ── Declarations ─────────────────────────────────────

  for (const v of program.variables) {
    const s = mk(v.name, 'variable', v.nameLoc, v.loc, { value: v.value, valueCtx: { scope: null, container: null, fn: null, constMode: true } });
    s.doc = docAbove(scanned, v.nameLoc.line);
    if (!vars.has(v.name)) vars.set(v.name, s);
  }

  // Theme colours (`themes:` → `light:` → `page: white`): names used like any colour. A name is one
  // symbol, declared in the first theme that has it; its doc lists the themes.
  const themeColours = (t: ContainerDef | null | undefined, make: (name: string, decl: Loc, full: Loc) => Sym): void => {
    if (!t) return;
    const seen = new Map<string, string[]>();
    for (const theme of t.children) {
      for (const a of theme.attributes) {
        const list = seen.get(a.name);
        if (list) { list.push(theme.name); continue; }
        seen.set(a.name, [theme.name]);
        if (vars.has(a.name)) continue;
        vars.set(a.name, make(a.name, a.nameLoc, a.loc));
      }
    }
    for (const [name, themes] of seen) {
      const s = vars.get(name);
      if (s && s.isThemeColour) s.doc = `A theme colour, set in ${themes.join(', ')}. \`use_theme(name)\` switches between them.`;
    }
  };
  themeColours(program.themes, (name, decl, full) => mk(name, 'variable', decl, full, { isThemeColour: true }));

  const buildFn = (def: FunctionDef, parent: Sym | null): Sym => {
    const isComp = parent === null && hasAttributeStmt(def);
    const s = mk(def.name, isComp ? 'parameterised_container' : 'function', def.nameLoc, def.loc, {
      fnDef: def,
      parent,
      nested: new Map(),
      params: [],
    });
    s.doc = docAbove(scanned, def.nameLoc.line);
    defByLine.set(def.nameLoc.line, s);
    if (isComp) {
      s.attributes = def.body.flatMap((st) => (st.kind === 'attribute' ? [st.attribute] : []));
      s.locals = new Map();
    }
    eachStmt(def.body, (st) => {
      if (st.kind === 'function_def') s.nested!.set(st.fn.name, buildFn(st.fn, s));
    });
    return s;
  };
  for (const def of program.functions) {
    const s = buildFn(def, null);
    if (!functions.has(def.name)) functions.set(def.name, s);
  }

  const buildContainer = (def: ContainerDef, parent: Sym | null): Sym => {
    const s = mk(def.name, 'container', def.nameLoc, def.loc, { def, attributes: def.attributes, parent, locals: new Map() });
    s.doc = docAbove(scanned, def.nameLoc.line);
    if (!defByLine.has(def.nameLoc.line) || parent) defByLine.set(def.nameLoc.line, s);
    fillLocals(s);
    return s;
  };
  const fillLocals = (s: Sym): void => {
    const defs = [...(s.def?.children ?? []), ...inlineContainers(childrenAttr(s.attributes ?? [])?.value)];
    defs.sort((x, y) => cmpPos(x.nameLoc.line, x.nameLoc.col, y.nameLoc.line, y.nameLoc.col));
    for (const d of defs) {
      const child = buildContainer(d, s);
      if (!s.locals!.has(d.name)) s.locals!.set(d.name, child);
      const list = nestedByName.get(d.name) ?? [];
      list.push(child);
      nestedByName.set(d.name, list);
    }
  };
  for (const c of program.containers) {
    const s = buildContainer(c, null);
    if (program.main === c.name) s.isMain = true;
    if (!containers.has(c.name)) containers.set(c.name, s);
  }
  for (const f of functions.values()) {
    if (f.kind !== 'parameterised_container') continue;
    fillLocals(f);
    if (!containers.has(f.name)) containers.set(f.name, f);
  }

  // ── Imported definitions ──────────────────────────────
  if (external) {
    const ext = (name: string, kind: SymKind, decl: Loc, full: Loc, extra: Partial<Sym> = {}): Sym =>
      ({ id: nextId++, name, kind, decl, full, file: decl.file, ...extra });
    for (const v of external.variables) {
      if (!vars.has(v.name)) vars.set(v.name, ext(v.name, 'variable', v.nameLoc, v.loc, { value: v.value, valueCtx: { scope: null, container: null, fn: null, constMode: true } }));
    }
    for (const f of external.functions) {
      if (functions.has(f.name)) continue;
      const isComp = hasAttributeStmt(f);
      const s = ext(f.name, isComp ? 'parameterised_container' : 'function', f.nameLoc, f.loc, { fnDef: f, parent: null, nested: new Map() });
      s.params = f.params.map((p) => ext(p, 'parameter', f.nameLoc, f.nameLoc, { parent: s }));
      if (isComp) {
        s.attributes = f.body.flatMap((st) => (st.kind === 'attribute' ? [st.attribute] : []));
        s.locals = new Map();
        if (!containers.has(f.name)) containers.set(f.name, s);
      }
      functions.set(f.name, s);
    }
    for (const c of external.containers) {
      if (containers.has(c.name)) continue;
      const s = ext(c.name, 'container', c.nameLoc, c.loc, { def: c, attributes: c.attributes, parent: null, locals: new Map() });
      for (const child of c.children) {
        s.locals!.set(child.name, ext(child.name, 'container', child.nameLoc, child.loc, { def: child, attributes: child.attributes, parent: s, locals: new Map() }));
      }
      containers.set(c.name, s);
    }
  }

  if (external) themeColours(external.themes, (name, decl, full) => ({ id: nextId++, name, kind: 'variable', decl, full, file: decl.file, isThemeColour: true }));

  let config: Sym | null = null;
  if (program.config) {
    config = mk('config', 'config', program.config.nameLoc, program.config.loc, { def: program.config, attributes: program.config.attributes });
    const sc = program.config.children.find((c) => c.name === 'screens');
    if (sc) for (const a of sc.attributes) if (!screens.has(a.name)) screens.set(a.name, mk(a.name, 'screen', a.nameLoc, a.loc, { value: a.value }));
    const sa = program.config.attributes.find((a) => a.name === 'screens');
    if (sa?.value.kind === 'array') {
      for (const el of sa.value.elements) {
        if (el.kind === 'kvpair' && typeof el.key === 'string' && !screens.has(el.key)) {
          const kl = loc(el.loc.line, el.loc.col, el.loc.line, el.loc.col + el.key.length);
          screens.set(el.key, mk(el.key, 'screen', kl, el.loc, { value: el.value }));
        }
      }
    }
  }

  // Theme, language and product names (`use_theme(dark)`, `use_language(yoruba)`, `buy(pro)`),
  // from this file or another one.
  /** The project's JavaScript exports (`src/js/*.tsx`), used like Vi names. */
  const jsNames = new Set([...(program.js ?? []), ...(external?.js ?? [])].map((x) => x.name));
  const words = new Map<string, Sym>();
  const word = (name: string, wordOf: 'theme' | 'language' | 'product', decl: Loc, full: Loc, file: boolean): void => {
    if (words.has(name)) return;
    const s: Sym = file
      ? { id: nextId++, name, kind: 'variable', decl, full, file: decl.file, wordOf }
      : mk(name, 'variable', decl, full, { wordOf });
    words.set(name, s);
  };
  for (const [themes, file] of [[program.themes, false], [external?.themes, true]] as const) {
    for (const th of themes?.children ?? []) word(th.name, 'theme', th.nameLoc, th.loc, file);
  }
  for (const [cfg, file] of [[program.config, false], [external?.config, true]] as const) {
    for (const a of cfg?.attributes ?? []) {
      const kind = a.name === 'languages' ? 'language' : a.name === 'products' ? 'product' : null;
      if (!kind) continue;
      const items = a.value.kind === 'array' ? a.value.elements : [a.value];
      for (const el of items) if (el.kind === 'var') word(el.name, kind, el.loc, el.loc, file);
    }
  }

  // ── Resolution ───────────────────────────────────────

  const resolveFn = (from: Sym | null, name: string): Sym | null => {
    for (let f = from; f; f = f.parent ?? null) {
      const hit = f.nested?.get(name);
      if (hit) return hit;
    }
    return functions.get(name) ?? null;
  };
  const lookupContainer = (from: Sym | null, name: string): Sym | null => {
    for (let k = from; k; k = k.parent ?? null) {
      const hit = k.locals?.get(name);
      if (hit) return hit;
    }
    return containers.get(name) ?? null;
  };
  const resolveVar = (name: string, c: WCtx): Sym | null => {
    const b = lookupScope(c.scope, name);
    if (b) return b;
    const v = vars.get(name);
    if (v) return v;
    if (c.keywords || c.constMode) return null;
    const fn = resolveFn(c.fn, name);
    if (fn && fn.kind === 'function') return fn;
    const info = lookupContainer(c.container, name);
    if (info) return info;
    const sc = screens.get(name);
    if (sc) return sc;
    if (name === 'config' && config) return config;
    const hidden = nestedByName.get(name);
    if (hidden && hidden.length > 0) return hidden[0];
    return null;
  };

  const newScope = (parent: Scope | null, fn: Sym | null, container: Sym | null, l: Loc, line: number): Scope => {
    const s: Scope = { parent, names: new Map(), fn, container, loc: l };
    if (!scopeByLine.has(line)) scopeByLine.set(line, s);
    return s;
  };

  // ── Occurrence helpers ───────────────────────────────

  const symOcc = (l: Loc, name: string, sym: Sym, extra: Partial<Occ> = {}): void => occ({ loc: l, name, role: 'symbol', sym, ...extra });
  const nameLocAt = (line: number, col: number, name: string): Loc => loc(line, col, line, col + name.length);

  const varOcc = (e: Extract<Expr, { kind: 'var' }>, c: WCtx): Sym | null => {
    const sym = resolveVar(e.name, c);
    if (sym) {
      symOcc(e.loc, e.name, sym);
      return sym;
    }
    const w = words.get(e.name);
    if (w && !c.keywords) symOcc(e.loc, e.name, w);
    else if (c.keywords || VALUE_WORDS.has(e.name)) occ({ loc: e.loc, name: e.name, role: 'value', attr: c.attr });
    else if (repeatWord(e.name, c)) occ({ loc: e.loc, name: e.name, role: 'repeat' });
    else occ({ loc: e.loc, name: e.name, role: 'unknown', attr: c.attr });
    return null;
  };

  /** Walks an expression; returns the container it evaluates to, if known. */
  const expr = (e: Expr, c: WCtx): Sym | null => {
    switch (e.kind) {
      case 'literal':
      case 'path':
        return null;
      case 'template':
        for (const p of e.parts) if (typeof p !== 'string') expr(p, c);
        return null;
      case 'var': {
        const s = varOcc(e, c);
        return s && (s.kind === 'container' || s.kind === 'parameterised_container') ? s : null;
      }
      case 'array':
        for (const el of e.elements) {
          if (el.kind === 'inline_container') walkInline(el.container, c);
          else expr(el, c);
        }
        return null;
      case 'object':
        for (const p of e.properties) {
          occ({ loc: nameLocAt(p.loc.line, p.loc.col, p.key), name: p.key, role: 'property' });
          expr(p.value, c);
        }
        return null;
      case 'kvpair': {
        if (typeof e.key === 'string') {
          const kl = nameLocAt(e.loc.line, e.loc.col, e.key);
          occ({ loc: kl, name: e.key, role: 'property' });
          expr(e.value, c);
        } else {
          expr(e.key, c);
          expr(e.value, c);
        }
        return null;
      }
      case 'binary':
        expr(e.left, c);
        expr(e.right, c);
        return null;
      case 'unary':
        expr(e.operand, c);
        return null;
      case 'ternary':
        expr(e.condition, c);
        expr(e.thenExpr, c);
        expr(e.elseExpr, c);
        return null;
      case 'duration':
        expr(e.value, c);
        return null;
      case 'member':
        return member(e, c);
      case 'index': {
        if (e.object.kind === 'var' && COLOR_NAMES.includes(e.object.name) && !resolveVar(e.object.name, c)) {
          const shade = e.index.kind === 'literal' && typeof e.index.value === 'number' ? e.index.value : undefined;
          occ({ loc: e.object.loc, name: e.object.name, role: 'value', attr: c.attr, shade });
          expr(e.index, { ...c, keywords: false });
          return null;
        }
        expr(e.object, c);
        expr(e.index, { ...c, keywords: false });
        return null;
      }
      case 'call': {
        if (e.callee.kind === 'var') {
          const name = e.callee.name;
          const b = lookupScope(c.scope, name);
          const fn = b ? null : resolveFn(c.fn, name);
          if (b) symOcc(e.callee.loc, name, b, { call: true });
          else if (fn) {
            symOcc(e.callee.loc, name, fn, { call: true });
            pushCall(fn, e.args, c);
          } else if (BUILTIN_NAMES.has(name) || jsNames.has(name)) occ({ loc: e.callee.loc, name, role: 'builtin', call: true });
          else occ({ loc: e.callee.loc, name, role: 'unknown', call: true });
        } else expr(e.callee, c);
        const ac = { ...c, keywords: false };
        for (const a of e.args) expr(a, ac);
        return null;
      }
      case 'method_call': {
        const target = expr(e.object, c);
        const i = tokenFrom(scanned, e.object.loc.endLine, e.object.loc.endCol);
        const dot = i >= 0 ? scanned.tokens[i] : null;
        const mt = dot && dot.text === '.' ? scanned.tokens[i + 1] : null;
        if (mt && mt.text === e.method) occ({ loc: loc(mt.line, mt.col, mt.endLine, mt.endCol), name: e.method, role: 'method', owner: target });
        for (const a of e.args) expr(a, { ...c, keywords: false });
        // `cell.at(1, 1)` is one copy of the container
        return e.method === 'at' ? target : null;
      }
      case 'inline_container':
        walkInline(e.container, c);
        return null;
      case 'action':
        stmts(e.body, { ...c, keywords: false }, new Set());
        return null;
    }
  };

  const pushCall = (fn: Sym, args: Expr[], c: WCtx): void => {
    const list = callSites.get(fn) ?? [];
    list.push({ args, ctx: c });
    callSites.set(fn, list);
  };

  const member = (e: MemberExpr, c: WCtx): Sym | null => {
    const fl = loc(e.loc.endLine, e.loc.endCol - e.field.length, e.loc.endLine, e.loc.endCol);
    const o = e.object;
    if (o.kind === 'var' && !lookupScope(c.scope, o.name)) {
      if (o.name === 'config' && !vars.has('config')) {
        if (config) symOcc(o.loc, 'config', config);
        else occ({ loc: o.loc, name: 'config', role: 'value' });
        occ({ loc: fl, name: e.field, role: 'configKey' });
        return null;
      }
    }
    const target = expr(o, { ...c, keywords: false });
    if (target) {
      if (e.field === 'children') {
        occ({ loc: fl, name: e.field, role: 'children', owner: target });
        return target;
      }
      const local = target.locals?.get(e.field);
      if (local) {
        symOcc(fl, e.field, local);
        return local;
      }
      occ({ loc: fl, name: e.field, role: 'attribute', owner: target });
      return null;
    }
    if (ATTRIBUTE_NAMES.has(e.field) && !objectHasKey(o, e.field, c)) occ({ loc: fl, name: e.field, role: 'attribute', owner: null });
    else occ({ loc: fl, name: e.field, role: 'property' });
    return null;
  };

  /** Does the (data) object expression have this key? (so `task.text` is a property, not an attribute). */
  const objectHasKey = (o: Expr, key: string, c: WCtx): boolean => {
    if (o.kind !== 'var') return false;
    const s = resolveVar(o.name, c);
    if (!s || !s.value) return false;
    const keys = new Set<string>();
    const collect = (x: Expr): void => {
      if (x.kind === 'object') x.properties.forEach((p) => keys.add(p.key));
      else if (x.kind === 'array') x.elements.forEach(collect);
    };
    collect(s.value);
    return keys.has(key);
  };

  const walkInline = (def: ContainerDef, c: WCtx): void => {
    const s = lookupContainer(c.container, def.name);
    if (s && s.def === def) walkContainer(s, c.scope);
    else symOcc(def.nameLoc, def.name, s ?? mk(def.name, 'container', def.nameLoc, def.loc), { decl: true });
  };

  // ── Containers ───────────────────────────────────────

  const findBindings = (attrs: Attribute[], extra: Stmt[]): Set<string> => {
    const used = new Set<string>();
    for (const a of attrs) varNames(a.value, used);
    eachStmt(extra, (st) => {
      for (const e of stmtExprList(st)) varNames(e, used);
    });
    const out = new Set<string>();
    for (const a of attrs) {
      if ((!ATTRIBUTE_NAMES.has(a.name) && !a.name.startsWith('on_') && used.has(a.name))) out.add(a.name);
    }
    return out;
  };

  const declareBindings = (scope: Scope, owner: Sym, attrs: Attribute[], bindings: Set<string>, c: WCtx): void => {
    // `repeat: task in tasks` → `task` is one item of `tasks` in each copy
    const rep = attrs.find((a) => a.name === 'repeat')?.value;
    if (rep?.kind === 'binary' && rep.op === 'in' && rep.left.kind === 'var' && !scope.names.has(rep.left.name)) {
      const v = rep.left;
      scope.names.set(v.name, mk(v.name, 'local', v.loc, v.loc, { isForVar: true, iterable: rep.right, valueCtx: c, parent: owner }));
    }
    for (const a of attrs) {
      if (!bindings.has(a.name) || scope.names.has(a.name)) continue;
      const b = mk(a.name, 'local', a.nameLoc, a.loc, { isBinding: true, parent: owner, value: a.value, valueCtx: c });
      scope.names.set(a.name, b);
    }
  };

  const childrenWalk = (value: Expr, c: WCtx): void => {
    const one = (e: Expr): void => {
      switch (e.kind) {
        case 'array':
          e.elements.forEach(one);
          return;
        case 'inline_container':
          walkInline(e.container, c);
          return;
        case 'ternary':
          expr(e.condition, c);
          one(e.thenExpr);
          one(e.elseExpr);
          return;
        case 'var': {
          const t = lookupContainer(c.container, e.name) ?? nestedByName.get(e.name)?.[0] ?? null;
          if (t) symOcc(e.loc, e.name, t);
          else {
            const s = resolveVar(e.name, c);
            if (s) symOcc(e.loc, e.name, s);
            else if (jsNames.has(e.name)) occ({ loc: e.loc, name: e.name, role: 'builtin' });
            else occ({ loc: e.loc, name: e.name, role: 'unknown', attr: 'children' });
          }
          return;
        }
        case 'call':
          if (e.callee.kind === 'var') {
            const t = lookupContainer(c.container, e.callee.name) ?? resolveFn(c.fn, e.callee.name);
            if (t) {
              symOcc(e.callee.loc, e.callee.name, t, { call: true });
              pushCall(t, e.args, c);
            } else if (jsNames.has(e.callee.name)) occ({ loc: e.callee.loc, name: e.callee.name, role: 'builtin', call: true });
            else occ({ loc: e.callee.loc, name: e.callee.name, role: 'unknown', attr: 'children', call: true });
            for (const a of e.args) expr(a, c);
            return;
          }
          expr(e, c);
          return;
        default:
          expr(e, c);
      }
    };
    one(value);
  };

  const walkAttribute = (a: Attribute, owner: Sym | null, c: WCtx, bindings?: Set<string>, scope?: Scope | null): void => {
    if (bindings?.has(a.name) && scope) {
      const b = scope.names.get(a.name);
      if (b) symOcc(a.nameLoc, a.name, b, { decl: b.decl === a.nameLoc, write: true });
    } else {
      occ({ loc: a.nameLoc, name: a.name, role: 'attribute', owner });
    }
    if (a.name === 'children') {
      childrenWalk(a.value, { ...c, attr: 'children' });
      return;
    }
    expr(a.value, { ...c, attr: a.name, keywords: KEYWORD_ATTRS.has(a.name) });
  };

  const walkContainer = (s: Sym, outer: Scope | null): void => {
    symOcc(s.decl, s.name, s, { decl: true, write: true });
    const def = s.def!;
    // a container written inside another sees its values (params, the repeat item, …), like the codegen
    const scope = newScope(outer, null, s, s.full, s.decl.line);
    s.scope = scope;
    const c: WCtx = { scope, container: s, fn: null };
    const bindings = findBindings(def.attributes, []);
    declareBindings(scope, s, def.attributes, bindings, c);
    for (const a of def.duplicates ?? []) walkAttribute(a, s, c, bindings, scope);
    for (const a of def.attributes) walkAttribute(a, s, c, bindings, scope);
    for (const child of def.children) {
      const cs = s.locals!.get(child.name);
      if (cs && cs.def === child) walkContainer(cs, scope);
      else {
        const all = nestedByName.get(child.name)?.find((x) => x.def === child);
        if (all) walkContainer(all, scope);
      }
    }
  };

  // ── Functions ────────────────────────────────────────

  const paramLocs = (def: FunctionDef): Loc[] => {
    const out: Loc[] = [];
    let i = tokenFrom(scanned, def.nameLoc.endLine, def.nameLoc.endCol);
    if (i < 0 || scanned.tokens[i].text !== '(') return def.params.map(() => def.nameLoc);
    i++;
    let p = 0;
    for (; i < scanned.tokens.length && p < def.params.length; i++) {
      const t = scanned.tokens[i];
      if (t.text === ')') break;
      if (t.type === 'ident' && t.text === def.params[p]) {
        out.push(loc(t.line, t.col, t.endLine, t.endCol));
        p++;
      }
    }
    while (out.length < def.params.length) out.push(def.nameLoc);
    return out;
  };

  const forVarLoc = (st: Extract<Stmt, { kind: 'for' }>): Loc => {
    const i = tokenFrom(scanned, st.loc.line, st.loc.col);
    const t = i >= 0 ? scanned.tokens[i + 1] : undefined;
    if (t && t.text === st.varName) return loc(t.line, t.col, t.endLine, t.endCol);
    return loc(st.loc.line, st.loc.col + 4, st.loc.line, st.loc.col + 4 + st.varName.length);
  };

  const walkFunction = (f: Sym, outer: Scope | null): void => {
    const def = f.fnDef!;
    symOcc(f.decl, f.name, f, { decl: true, write: true });
    const isComp = f.kind === 'parameterised_container';
    const scope = newScope(outer, f, isComp ? f : null, f.full, f.decl.line);
    f.scope = scope;
    const c: WCtx = { scope, container: isComp ? f : null, fn: f };
    const pl = paramLocs(def);
    def.params.forEach((p, i) => {
      const ps = mk(p, 'parameter', pl[i], pl[i], { parent: f });
      f.params!.push(ps);
      if (!scope.names.has(p)) scope.names.set(p, ps);
      symOcc(pl[i], p, ps, { decl: true, write: true });
    });
    const body = isComp ? def.body.filter((s) => s.kind !== 'attribute') : def.body;
    let bindings = new Set<string>();
    if (isComp) {
      bindings = findBindings(f.attributes!, body);
      declareBindings(scope, f, f.attributes!, bindings, c);
    }
    declareLocals(scope, f, body, c);
    for (const st of def.body) stmt(st, c, bindings);
  };

  /** Locals of a function-like body (first assignment declares them), like the codegen. */
  const declareLocals = (scope: Scope, owner: Sym, body: Stmt[], c: WCtx): void => {
    const { locals } = collectLocals(body, (n) => lookupScope(scope, n) !== null || vars.has(n));
    if (locals.length === 0) return;
    const first = new Map<string, { at: Loc; value: Expr; full: Loc }>();
    const visit = (stmts: Stmt[]): void => {
      for (const st of stmts) {
        if (st.kind === 'assign' && st.target.kind === 'var' && !first.has(st.target.name)) {
          first.set(st.target.name, { at: st.target.loc, value: st.value, full: st.loc });
        }
        if (st.kind === 'if') {
          visit(st.thenBody);
          visit(st.elseBody);
        } else if (st.kind === 'for' || st.kind === 'while') visit(st.body);
      }
    };
    visit(body);
    for (const n of locals) {
      const f = first.get(n);
      if (!f) continue;
      scope.names.set(n, mk(n, 'local', f.at, f.full, { parent: owner, value: f.value, valueCtx: c }));
    }
  };

  const stmts = (list: Stmt[], c: WCtx, bindings: Set<string>): void => {
    for (const st of list) stmt(st, c, bindings);
  };

  const stmt = (st: Stmt, c: WCtx, bindings: Set<string>): void => {
    switch (st.kind) {
      case 'assign': {
        const t = st.target;
        if (t.kind === 'var') {
          const s = lookupScope(c.scope, t.name) ?? vars.get(t.name) ?? null;
          if (s) symOcc(t.loc, t.name, s, { write: true, decl: s.decl === t.loc });
          else occ({ loc: t.loc, name: t.name, role: 'unknown' });
        } else if (t.kind === 'member') {
          const target = expr(t.object, c);
          const fl = loc(t.loc.endLine, t.loc.endCol - t.field.length, t.loc.endLine, t.loc.endCol);
          if (target) occ({ loc: fl, name: t.field, role: 'attribute', owner: target, write: true });
          else occ({ loc: fl, name: t.field, role: 'property', write: true });
        } else expr(t, c);
        expr(st.value, c);
        return;
      }
      case 'expr':
        expr(st.expr, c);
        return;
      case 'return':
        if (st.value) expr(st.value, c);
        return;
      case 'if':
        expr(st.condition, c);
        stmts(st.thenBody, c, bindings);
        stmts(st.elseBody, c, bindings);
        return;
      case 'while':
        expr(st.condition, c);
        stmts(st.body, c, bindings);
        return;
      case 'for': {
        expr(st.iterable, c);
        const vl = forVarLoc(st);
        const scope = newScope(c.scope, c.fn, c.container, st.loc, st.loc.line);
        const v = mk(st.varName, 'local', vl, st.loc, { isForVar: true, iterable: st.iterable, valueCtx: c, parent: c.fn });
        scope.names.set(st.varName, v);
        symOcc(vl, st.varName, v, { decl: true, write: true });
        stmts(st.body, { ...c, scope }, bindings);
        return;
      }
      case 'modify_container': {
        let target: Sym | null = null;
        const t = st.target;
        if (t.kind === 'var') {
          const s =
            lookupScope(c.scope, t.name) ?? vars.get(t.name) ?? lookupContainer(c.container, t.name) ?? nestedByName.get(t.name)?.[0] ?? null;
          if (s) {
            symOcc(t.loc, t.name, s, { write: true });
            if (s.kind === 'container' || s.kind === 'parameterised_container') target = s;
          } else occ({ loc: t.loc, name: t.name, role: 'unknown' });
        } else target = expr(t, c);
        for (const a of st.attributes) {
          occ({ loc: a.nameLoc, name: a.name, role: 'attribute', owner: target, write: true });
          expr(a.value, { ...c, attr: a.name, keywords: KEYWORD_ATTRS.has(a.name) });
        }
        return;
      }
      case 'attribute':
        walkAttribute(st.attribute, c.container, c, bindings, c.scope);
        return;
      case 'function_def': {
        const nested = c.fn?.nested?.get(st.fn.name);
        if (nested && nested.fnDef === st.fn) walkFunction(nested, c.scope);
        return;
      }
    }
  };

  // ── Walk everything ──────────────────────────────────

  for (const v of program.variables) {
    const s = vars.get(v.name);
    if (s) symOcc(v.nameLoc, v.name, s, { decl: s.decl === v.nameLoc, write: true });
    expr(v.value, { scope: null, container: null, fn: null, constMode: true });
  }
  const walkAllFns = (list: FunctionDef[]): void => {
    for (const def of list) {
      const s = syms.find((x) => x.fnDef === def && !x.parent);
      if (s) walkFunction(s, null);
    }
  };
  walkAllFns(program.functions);
  for (const c of program.containers) {
    const s = syms.find((x) => x.def === c && !x.parent);
    if (s) walkContainer(s, null);
  }
  if (config && program.config) {
    symOcc(config.decl, 'config', config, { decl: true, write: true });
    const cc: WCtx = { scope: null, container: null, fn: null, constMode: true };
    for (const a of program.config.attributes) {
      occ({ loc: a.nameLoc, name: a.name, role: 'configKey' });
      if (a.name === 'screens' && a.value.kind === 'array') {
        for (const el of a.value.elements) {
          if (el.kind === 'kvpair' && typeof el.key === 'string') {
            const sc = screens.get(el.key);
            if (sc) symOcc(sc.decl, el.key, sc, { decl: true, write: true });
            expr(el.value, cc);
          } else expr(el, cc);
        }
        continue;
      }
      expr(a.value, { ...cc, attr: a.name });
    }
    for (const child of program.config.children) {
      occ({ loc: child.nameLoc, name: child.name, role: 'configKey' });
      for (const a of child.attributes) {
        if (child.name === 'screens') {
          const sc = screens.get(a.name);
          if (sc) symOcc(a.nameLoc, a.name, sc, { decl: sc.decl === a.nameLoc, write: true });
        } else occ({ loc: a.nameLoc, name: a.name, role: child.name === 'splash' ? 'splashKey' : 'configKey' });
        expr(a.value, { ...cc, attr: a.name });
      }
    }
  }

  // ── Index ────────────────────────────────────────────

  occs.sort((a, b) => cmpPos(a.loc.line, a.loc.col, b.loc.line, b.loc.col) || b.loc.endCol - a.loc.endCol);
  const deduped: Occ[] = [];
  for (const o of occs) {
    const prev = deduped[deduped.length - 1];
    if (prev && prev.loc.line === o.loc.line && prev.loc.col === o.loc.col && prev.loc.endCol === o.loc.endCol && prev.loc.endLine === o.loc.endLine) {
      // keep the more specific one (a symbol beats unknown/value)
      if (prev.role !== 'symbol' && o.role === 'symbol') deduped[deduped.length - 1] = o;
      continue;
    }
    deduped.push(o);
  }
  const byLine = new Map<number, Occ[]>();
  const refs = new Map<Sym, Occ[]>();
  for (const o of deduped) {
    const list = byLine.get(o.loc.line) ?? [];
    list.push(o);
    byLine.set(o.loc.line, list);
    if (o.sym) {
      const r = refs.get(o.sym) ?? [];
      r.push(o);
      refs.set(o.sym, r);
    }
  }

  for (const v of vars.values()) global.names.set(v.name, v);

  return {
    program,
    syms,
    vars,
    functions,
    containers,
    nestedByName,
    screens,
    config,
    occs: deduped,
    byLine,
    refs,
    scopeByLine,
    defByLine,
    callSites,
    global,
  };
}

function stmtExprList(s: Stmt): Expr[] {
  switch (s.kind) {
    case 'assign':
      return [s.target, s.value];
    case 'expr':
      return [s.expr];
    case 'return':
      return s.value ? [s.value] : [];
    case 'if':
    case 'while':
      return [s.condition];
    case 'for':
      return [s.iterable];
    case 'modify_container':
      return [s.target, ...s.attributes.map((a) => a.value)];
    case 'attribute':
      return [s.attribute.value];
    case 'function_def':
      return [];
  }
}

/** The occurrence at a position (inclusive of the end, so a cursor right after a word still finds it). */
export function occAt(t: SymbolTable, line: number, col: number): Occ | null {
  const list = t.byLine.get(line);
  if (!list) return null;
  let best: Occ | null = null;
  for (const o of list) {
    if (o.loc.endLine !== o.loc.line) continue;
    if (col >= o.loc.col && col < o.loc.endCol) return o;
    if (col === o.loc.endCol && !best) best = o;
  }
  return best;
}

// ── Light type inference (for member completion and hover) ───────────

export type VType =
  | { k: 'array'; elem: VType | null }
  | { k: 'object'; keys: Map<string, VType | null> }
  | { k: 'container'; sym: Sym }
  | { k: 'config' }
  | { k: 'string' }
  | { k: 'number' }
  | { k: 'boolean' };

const inferring = new Set<Sym>();

export function inferSym(t: SymbolTable, s: Sym, depth = 0): VType | null {
  if (depth > 40 || inferring.has(s)) return null;
  inferring.add(s);
  try {
    return inferSymInner(t, s, depth);
  } finally {
    inferring.delete(s);
  }
}

function inferSymInner(t: SymbolTable, s: Sym, depth: number): VType | null {
  switch (s.kind) {
    case 'container':
    case 'parameterised_container':
      return { k: 'container', sym: s };
    case 'config':
      return { k: 'config' };
    case 'screen':
      return { k: 'boolean' };
    case 'variable':
      return s.value ? inferExpr(t, s.value, s.valueCtx ?? { scope: null, container: null, fn: null }, depth + 1) : null;
    case 'local':
      if (s.isForVar && s.iterable) {
        const it = inferExpr(t, s.iterable, s.valueCtx!, depth + 1);
        if (it?.k === 'array') return it.elem;
        if (it?.k === 'container') return it; // for cell in grid.children
        return null;
      }
      return s.value ? inferExpr(t, s.value, s.valueCtx!, depth + 1) : null;
    case 'parameter': {
      const fn = s.parent;
      if (!fn) return null;
      const i = fn.params?.indexOf(s) ?? -1;
      for (const site of t.callSites.get(fn) ?? []) {
        const a = site.args[i];
        if (!a) continue;
        const ty = inferExpr(t, a, site.ctx, depth + 1);
        if (ty) return ty;
      }
      return null;
    }
    default:
      return null;
  }
}

export function resolveIn(t: SymbolTable, name: string, c: WCtx): Sym | null {
  const b = lookupScope(c.scope, name);
  if (b) return b;
  const v = t.vars.get(name);
  if (v) return v;
  if (c.constMode) return null;
  for (let f = c.fn; f; f = f.parent ?? null) {
    const hit = f.nested?.get(name);
    if (hit) return hit;
  }
  const fn = t.functions.get(name);
  if (fn && fn.kind === 'function') return fn;
  for (let k = c.container; k; k = k.parent ?? null) {
    const hit = k.locals?.get(name);
    if (hit) return hit;
  }
  const g = t.containers.get(name);
  if (g) return g;
  const sc = t.screens.get(name);
  if (sc) return sc;
  if (name === 'config' && t.config) return t.config;
  return t.nestedByName.get(name)?.[0] ?? null;
}

export function inferExpr(t: SymbolTable, e: Expr, c: WCtx, depth = 0): VType | null {
  if (depth > 40) return null;
  switch (e.kind) {
    case 'literal':
      return e.valueType === 'empty' ? null : ({ k: e.valueType } as VType);
    case 'template':
      return { k: 'string' };
    case 'array': {
      let elem: VType | null = null;
      for (const el of e.elements) {
        const ty: VType | null = inferExpr(t, el, c, depth + 1);
        if (!ty) continue;
        if (!elem) elem = ty;
        else if (elem.k === 'object' && ty.k === 'object') {
          const keys: Map<string, VType | null> = new Map<string, VType | null>(elem.keys);
          for (const [k, v] of ty.keys) if (!keys.has(k)) keys.set(k, v);
          elem = { k: 'object', keys };
        }
      }
      return { k: 'array', elem };
    }
    case 'object': {
      const keys = new Map<string, VType | null>();
      for (const p of e.properties) keys.set(p.key, inferExpr(t, p.value, c, depth + 1));
      return { k: 'object', keys };
    }
    case 'var': {
      const s = resolveIn(t, e.name, c);
      if (!s && repeatWord(e.name, c)) return { k: 'number' };
      return s ? inferSym(t, s, depth + 1) : null;
    }
    case 'member': {
      const o = inferExpr(t, e.object, c, depth + 1);
      if (!o) return null;
      if (o.k === 'object') return o.keys.get(e.field) ?? null;
      if (o.k === 'container') {
        if (e.field === 'children') return o;
        const local = o.sym.locals?.get(e.field);
        if (local) return { k: 'container', sym: local };
      }
      return null;
    }
    case 'index': {
      const o = inferExpr(t, e.object, c, depth + 1);
      if (o?.k === 'array') return o.elem;
      return null;
    }
    case 'method_call': {
      if (e.method === 'at') return inferExpr(t, e.object, c, depth + 1);
      if (e.method === 'index') return { k: 'number' };
      return null;
    }
    case 'call': {
      if (e.callee.kind !== 'var') return null;
      if (e.callee.name === 'random') return { k: 'number' };
      if (e.callee.name === 'range') return { k: 'array', elem: { k: 'number' } };
      if (e.callee.name === 'rgb') return { k: 'string' };
      return null;
    }
    case 'binary':
      return ['+', '-', '*', '/'].includes(e.op) ? inferExpr(t, e.left, c, depth + 1) : { k: 'boolean' };
    case 'unary':
      return e.op === 'not' ? { k: 'boolean' } : { k: 'number' };
    case 'ternary':
      return inferExpr(t, e.thenExpr, c, depth + 1) ?? inferExpr(t, e.elseExpr, c, depth + 1);
    case 'duration':
      return { k: 'number' };
    default:
      return null;
  }
}

export function describeType(ty: VType | null): string {
  if (!ty) return 'unknown';
  switch (ty.k) {
    case 'array':
      return ty.elem ? `[${describeType(ty.elem)}]` : 'array';
    case 'object':
      return `{ ${[...ty.keys.keys()].join(', ')} }`;
    case 'container':
      return `container ${ty.sym.name}`;
    case 'config':
      return 'config';
    default:
      return ty.k;
  }
}
