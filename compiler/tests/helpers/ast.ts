/** Small builders for hand-written ASTs in codegen tests. */
import type {
  Attribute, ContainerDef, Expr, FunctionDef, ImportDef, Loc, Program, Stmt, VariableDef,
} from '../../src/ast';

export const L = (line = 1, col = 1, endCol = col + 1): Loc => ({ line, col, endLine: line, endCol });

export const num = (value: number, loc = L()): Expr => ({ kind: 'literal', value, valueType: 'number', loc });
export const str = (value: string, loc = L()): Expr => ({ kind: 'literal', value, valueType: 'string', loc });
export const bool = (value: boolean, loc = L()): Expr => ({ kind: 'literal', value, valueType: 'boolean', loc });
export const v = (name: string, loc = L()): Expr => ({ kind: 'var', name, loc });
export const arr = (...elements: Expr[]): Expr => ({ kind: 'array', elements, loc: L() });
export const to = (a: Expr, b: Expr): Expr => ({ kind: 'array', elements: [a, b], isRange: true, loc: L() });
export const obj = (props: Record<string, Expr>): Expr => ({
  kind: 'object',
  properties: Object.entries(props).map(([key, value]) => ({ key, value, loc: L() })),
  loc: L(),
});
export const kv = (key: string | Expr, value: Expr, loc = L()): Expr => ({ kind: 'kvpair', key, value, loc });
export const bin = (op: Extract<Expr, { kind: 'binary' }>['op'], left: Expr, right: Expr): Expr => ({
  kind: 'binary', op, left, right, loc: L(),
});
export const not = (operand: Expr): Expr => ({ kind: 'unary', op: 'not', operand, loc: L() });
export const neg = (operand: Expr): Expr => ({ kind: 'unary', op: '-', operand, loc: L() });
export const tern = (thenExpr: Expr, condition: Expr, elseExpr: Expr): Expr => ({
  kind: 'ternary', condition, thenExpr, elseExpr, loc: L(),
});
export const mem = (object: Expr, field: string): Expr => ({ kind: 'member', object, field, loc: L() });
export const idx = (object: Expr, index: Expr): Expr => ({ kind: 'index', object, index, loc: L() });
export const call = (callee: string | Expr, args: Expr[] = [], loc = L()): Expr => ({
  kind: 'call', callee: typeof callee === 'string' ? v(callee, loc) : callee, args, loc,
});
export const mcall = (object: Expr, method: string, args: Expr[] = [], loc = L()): Expr => ({
  kind: 'method_call', object, method, args, loc,
});
export const tpl = (...parts: Array<string | Expr>): Expr => ({ kind: 'template', parts, loc: L() });
export const path = (p: string): Expr => ({ kind: 'path', path: p, loc: L() });
export const inline = (container: ContainerDef): Expr => ({ kind: 'inline_container', container, loc: container.loc });

// Statements
export const assign = (target: string | Expr, value: Expr, loc = L()): Stmt => ({
  kind: 'assign', target: typeof target === 'string' ? v(target) : target, value, loc,
});
export const ex = (expr: Expr, loc = L()): Stmt => ({ kind: 'expr', expr, loc });
export const ret = (value: Expr | null = null): Stmt => ({ kind: 'return', value, loc: L() });
export const iff = (condition: Expr, thenBody: Stmt[], elseBody: Stmt[] = []): Stmt => ({
  kind: 'if', condition, thenBody, elseBody, loc: L(),
});
export const forS = (varName: string, iterable: Expr, body: Stmt[]): Stmt => ({ kind: 'for', varName, iterable, body, loc: L() });
export const whileS = (condition: Expr, body: Stmt[]): Stmt => ({ kind: 'while', condition, body, loc: L() });
export const modify = (target: string | Expr, attributes: Attribute[]): Stmt => ({
  kind: 'modify_container', target: typeof target === 'string' ? v(target) : target, attributes, loc: L(),
});
export const attrStmt = (name: string, value: Expr, line = 1): Stmt => ({
  kind: 'attribute', attribute: attr(name, value, line), loc: L(line),
});
export const fnStmt = (fn: FunctionDef): Stmt => ({ kind: 'function_def', fn, loc: fn.loc });

// Top level
export const attr = (name: string, value: Expr, line = 1, col = 3): Attribute => ({
  name, value, loc: L(line, col, col + name.length + 5), nameLoc: L(line, col, col + name.length),
});
export const container = (name: string, attributes: Attribute[], children: ContainerDef[] = [], line = 1): ContainerDef => ({
  name, attributes, children, loc: L(line), nameLoc: L(line, 1, 1 + name.length),
});
export const fn = (name: string, params: string[], body: Stmt[], line = 1): FunctionDef => ({
  name, params, body, loc: L(line), nameLoc: L(line, 1, 1 + name.length),
});
export const variable = (name: string, value: Expr, line = 1): VariableDef => ({
  name, value, loc: L(line), nameLoc: L(line, 1, 1 + name.length),
});
export const imp = (source: string, line = 1): ImportDef => ({ source, items: null, loc: L(line, 1, 20) });

export function program(p: Partial<Program> = {}): Program {
  return {
    imports: p.imports ?? [],
    variables: p.variables ?? [],
    functions: p.functions ?? [],
    containers: p.containers ?? [],
    main: p.main === undefined ? (p.containers?.[0]?.name ?? null) : p.main,
    config: p.config ?? null,
  };
}
