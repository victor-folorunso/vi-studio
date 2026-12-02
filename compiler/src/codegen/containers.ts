/** Containers → React components that render a runtime <Box>. */
import type { AssignStmt, Attribute, Expr, Stmt } from '../ast';
import { childrenAttr, type ContainerInfo } from './analysis';
import { attrEntries } from './attrs';
import { report, Scope, type ExprCtx, type Gen } from './context';
import { MAX_LINE, Writer } from './emit';
import { expr, lookupContainer, objectCode } from './expressions';
import { KNOWN_ATTRS } from './names';
import { declareLocals, writeHoisted, writeStmts } from './statements';
import { eachStmt, stmtExprs, usesRepeatIndex, varNames } from './walk';

/**
 * `item` (per-instance data) and unknown attributes whose name is read by the container's
 * other attributes are local bindings (`item: items[repeat_by.index]`, `text_content: item.name`).
 */
function findBindings(attrs: Attribute[], extra: Stmt[]): Set<string> {
  const used = new Set<string>();
  for (const a of attrs) varNames(a.value, used);
  eachStmt(extra, (s) => stmtExprs(s).forEach((e) => varNames(e, used)));
  const out = new Set<string>();
  for (const a of attrs) {
    if (a.name === 'item' || (!KNOWN_ATTRS.has(a.name) && !a.name.startsWith('on_') && used.has(a.name))) {
      out.add(a.name);
    }
  }
  return out;
}

function stmtsUseRepeatIndex(stmts: Stmt[]): boolean {
  let found = false;
  eachStmt(stmts, (s) => {
    if (stmtExprs(s).some(usesRepeatIndex)) found = true;
  });
  return found;
}

interface Setup {
  scope: Scope;
  stmts: Stmt[];
  hoisted: string[];
  pending: Set<string>;
  /** Vi names of the setup locals. */
  locals: Set<string>;
  needsCtx: boolean;
  bindings: Set<string>;
}

function buildSetup(g: Gen, info: ContainerInfo): Setup {
  const scope = new Scope(null, info.fn);
  const body = info.fn ? info.fn.def.body.filter((s) => s.kind !== 'attribute') : [];
  for (const p of info.fn?.def.params ?? []) scope.declare(g, p, 'param');
  const bindings = findBindings(info.attributes, body);
  const bindingStmts: AssignStmt[] = info.attributes
    .filter((a) => bindings.has(a.name))
    .map((a) => ({ kind: 'assign', target: { kind: 'var', name: a.name, loc: a.nameLoc }, value: a.value, loc: a.loc }));
  const stmts: Stmt[] = [...body, ...bindingStmts].sort((x, y) => x.loc.line - y.loc.line || x.loc.col - y.loc.col);
  for (const b of bindings) scope.declare(g, b, 'local');
  const before = new Set(scope.vars.keys());
  const { pending, hoisted } = declareLocals(g, scope, stmts);
  for (const b of bindings) pending.add(b);
  const locals = new Set([...bindings, ...[...scope.vars.keys()].filter((k) => !before.has(k))]);
  return { scope, stmts, hoisted, pending, locals, needsCtx: stmtsUseRepeatIndex(stmts), bindings };
}

function writeSetup(g: Gen, w: Writer, setup: Setup, c: ExprCtx): void {
  writeHoisted(w, setup.hoisted);
  writeStmts(g, w, setup.stmts, c, new Set(setup.pending), true);
}

/** Props signature for a parameterised container: `{ user }: { user: any }`. */
function propsSignature(g: Gen, info: ContainerInfo, scope: Scope): string {
  const params = info.fn?.def.params ?? [];
  if (params.length === 0) return '';
  const names = params.map((p) => {
    const js = scope.lookup(p)!.js;
    return js === p ? p : `${p}: ${js}`;
  });
  return `{ ${names.join(', ')} }: { ${params.map((p) => `${p}: any`).join('; ')} }`;
}

// ── Children ───────────────────────────────────────────

interface Child {
  jsx: string;
  /** The container rendered, when the element is a single container. */
  target: ContainerInfo | null;
}

/**
 * Static width of a container: a numeric literal `width:`. Null (never joins a row) when it is
 * repeated or positions itself with `align_self`.
 */
function staticWidth(info: ContainerInfo | null): number | null {
  if (!info || info.attributes.some((a) => a.name === 'repeat_by' || a.name === 'align_self')) return null;
  let width: number | null = null;
  for (const a of info.attributes) {
    if (a.name !== 'width') continue;
    width = a.value.kind === 'literal' && a.value.valueType === 'number' ? Number(a.value.value) : null;
  }
  return width;
}

/** The parent forces its own direction (`children_direction: row | column`). */
function hasLiteralDirection(info: ContainerInfo): boolean {
  const a = [...info.attributes].reverse().find((x) => x.name === 'children_direction');
  if (!a) return false;
  const v = a.value;
  const word = v.kind === 'var' ? v.name : v.kind === 'literal' && v.valueType === 'string' ? String(v.value) : null;
  return word === 'row' || word === 'column';
}

/**
 * Automatic rows: consecutive children with a literal width share a <Row> while their
 * widths add up to 100 or less. Single children and children without a width stay alone.
 */
function groupRows(g: Gen, info: ContainerInfo, children: Child[]): string[] {
  if (hasLiteralDirection(info)) return children.map((c) => c.jsx);
  const out: string[] = [];
  let group: Child[] = [];
  let sum = 0;
  const flush = () => {
    if (group.length >= 2) {
      g.usesRow = true;
      out.push(['<Row>', ...group.map((c) => '  ' + c.jsx), '</Row>'].join('\n'));
    } else out.push(...group.map((c) => c.jsx));
    group = [];
    sum = 0;
  };
  for (const child of children) {
    const w = staticWidth(child.target);
    if (w === null || w > 100) {
      flush();
      out.push(child.jsx);
      continue;
    }
    if (sum + w > 100) flush();
    group.push(child);
    sum += w;
  }
  flush();
  return out;
}

function childElements(g: Gen, info: ContainerInfo, value: Expr, c: ExprCtx): string[] {
  const children: Child[] = [];
  const one = (e: Expr): Child | null => {
    switch (e.kind) {
      case 'array': {
        const inner = e.elements.map(one).filter((x): x is Child => x !== null);
        return inner.length === 1 ? inner[0]! : { jsx: `<>${inner.map((x) => x.jsx).join('')}</>`, target: null };
      }
      case 'inline_container': {
        const child = info.locals.get(e.container.name);
        return child ? { jsx: `<${child.component} />`, target: child } : null;
      }
      case 'ternary': {
        const t = one(e.thenExpr)?.jsx ?? 'null';
        const f = one(e.elseExpr)?.jsx ?? 'null';
        return { jsx: `{${expr(g, e.condition, c)} ? ${t} : ${f}}`, target: null };
      }
      case 'var':
        return element(g, info, e.name, [], e.loc, c);
      case 'call':
        if (e.callee.kind === 'var') return element(g, info, e.callee.name, e.args, e.callee.loc, c);
        break;
    }
    report(g, 'error', 'codegen/bad-child', 'Expected a container name in children', e.loc);
    return null;
  };
  const items = value.kind === 'array' ? value.elements : [value];
  for (const item of items) {
    for (const x of item.kind === 'array' ? item.elements : [item]) {
      const el = one(x);
      if (el) children.push(el);
    }
  }
  return groupRows(g, info, children);
}

function element(g: Gen, from: ContainerInfo, name: string, args: Expr[], loc: Expr['loc'], c: ExprCtx): Child | null {
  const target = lookupContainer(g, from, name);
  if (!target) {
    const hidden = g.a.nestedByName.get(name);
    const msg = hidden
      ? `Container '${name}' is defined inside '${hidden[0]!.parent!.name}' and is not visible here`
      : g.a.functions.has(name)
        ? `'${name}' is a function, not a container (a container function needs attribute lines)`
        : `Unknown container '${name}'`;
    report(g, 'error', 'codegen/unknown-container', msg, loc);
    return null;
  }
  const params = target.fn?.def.params ?? [];
  if (args.length !== params.length) {
    report(g, 'warning', 'codegen/argument-count',
      `'${name}' takes ${params.length} argument${params.length === 1 ? '' : 's'}, got ${args.length}`, loc);
  }
  const props = params
    .map((p, i) => (args[i] ? ` ${p}={${expr(g, args[i]!, c)}}` : ''))
    .join('');
  return { jsx: `<${target.component}${props} />`, target };
}

// ── Component ──────────────────────────────────────────

/** Lines of the `attrs={…}` prop (first line starts with `attrs=`). */
function attrsProp(g: Gen, info: ContainerInfo, setup: Setup, indent: number): { lines: string[]; inline: string | null } {
  const ctxUsed = { v: false };
  const c: ExprCtx = { scope: setup.scope, container: info, hasCtx: true, ctxUsed, inAsync: false, constMode: false };
  const pre = new Writer(indent + 1);
  if (setup.needsCtx) writeSetup(g, pre, setup, c);
  const entries = attrEntries(g, info.attributes, c, {
    where: `'${info.name}'`,
    bindings: setup.bindings,
    duplicates: info.def?.duplicates,
  });
  const head = ctxUsed.v ? '(ctx: Ctx) =>' : '() =>';
  if (pre.lines.length > 0) {
    const w = new Writer(indent);
    w.line(`attrs={${head} {`);
    w.raw(pre.lines);
    w.indent(() => {
      if (entries.length === 0) w.line('return {};');
      else {
        w.line('return {');
        w.indent(() => entries.forEach((e) => w.line(e + ',')));
        w.line('};');
      }
    });
    w.line('}}');
    return { lines: w.lines, inline: null };
  }
  const inline = `attrs={${head} (${objectCode(entries)})}`;
  const w = new Writer(indent);
  if (entries.length === 0) w.line(inline);
  else {
    w.line(`attrs={${head} ({`);
    w.indent(() => entries.forEach((e) => w.line(e + ',')));
    w.line('})}');
  }
  return { lines: w.lines, inline };
}

export function writeContainer(g: Gen, w: Writer, info: ContainerInfo): void {
  const setup = buildSetup(g, info);
  const sig = propsSignature(g, info, setup.scope);
  if (info.fn) w.line(`// Parameterised container: ${info.name}(${info.fn.def.params.join(', ')})`);
  w.line(`function ${info.component}(${sig}) {`);
  w.indent(() => {
    const staticCtx: ExprCtx = {
      scope: setup.scope, container: info, hasCtx: false, ctxUsed: { v: false }, inAsync: false, constMode: false,
    };
    if (!setup.needsCtx) writeSetup(g, w, setup, staticCtx);

    // Children: static JSX, or a function of ctx when they read per-instance locals.
    const childrenValue = childrenAttr(info.attributes)?.value;
    let childLines: string[] = [];
    if (childrenValue) {
      const perInstance =
        setup.needsCtx && [...varNames(childrenValue)].some((n) => setup.locals.has(n));
      if (perInstance) {
        const c: ExprCtx = { ...staticCtx, hasCtx: true, ctxUsed: { v: false } };
        const fw = new Writer(w.indentLevel + 2);
        fw.line('{(ctx: Ctx) => {');
        fw.indent(() => {
          writeSetup(g, fw, setup, c);
          const els = childElements(g, info, childrenValue, c);
          fw.line('return (');
          fw.indent(() => {
            fw.line('<>');
            fw.indent(() => els.forEach((e) => fw.line(e)));
            fw.line('</>');
          });
          fw.line(');');
        });
        fw.line('}}');
        childLines = fw.lines;
      } else {
        const fw = new Writer(w.indentLevel + 2);
        childElements(g, info, childrenValue, staticCtx).forEach((e) => fw.line(e));
        childLines = fw.lines;
      }
    }

    const attrs = attrsProp(g, info, setup, w.indentLevel + 2);
    const name = `name="${info.name}"`;
    const close = childLines.length > 0 ? '>' : ' />';
    if (attrs.inline !== null && !attrs.inline.includes('\n')) {
      const single = `<Box ${name} ${attrs.inline}${close}`;
      if (childLines.length === 0 && w.pad.length + 'return '.length + single.length + 1 <= MAX_LINE) {
        w.line(`return ${single};`);
        return;
      }
      if (w.pad.length + 2 + single.length <= MAX_LINE) {
        w.line('return (');
        w.indent(() => {
          w.line(single);
          if (childLines.length > 0) {
            w.raw(childLines);
            w.line('</Box>');
          }
        });
        w.line(');');
        return;
      }
    }
    w.line('return (');
    w.indent(() => {
      w.line('<Box');
      w.indent(() => w.line(name));
      w.raw(attrs.lines);
      w.line(childLines.length > 0 ? '>' : '/>');
      if (childLines.length > 0) {
        w.raw(childLines);
        w.line('</Box>');
      }
    });
    w.line(');');
  });
  w.line('}');
}
