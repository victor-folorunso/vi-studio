/** Generic AST traversal helpers. */
import type { Expr, Stmt } from '../ast';

/** Direct sub-expressions (not crossing into inline container definitions). */
export function exprChildren(e: Expr): Expr[] {
  switch (e.kind) {
    case 'literal':
    case 'path':
    case 'var':
    case 'inline_container':
      return [];
    case 'template':
      return e.parts.filter((p): p is Expr => typeof p !== 'string');
    case 'array':
      return e.elements;
    case 'object':
      return e.properties.map((p) => p.value);
    case 'kvpair':
      return typeof e.key === 'string' ? [e.value] : [e.key, e.value];
    case 'binary':
      return [e.left, e.right];
    case 'unary':
      return [e.operand];
    case 'ternary':
      return [e.condition, e.thenExpr, e.elseExpr];
    case 'duration':
      return [e.value];
    case 'member':
      return [e.object];
    case 'index':
      return [e.object, e.index];
    case 'call':
      return [e.callee, ...e.args];
    case 'method_call':
      return [e.object, ...e.args];
    case 'action': {
      const out: Expr[] = [];
      eachStmt(e.body, (s) => out.push(...stmtExprs(s)));
      return out;
    }
  }
}

/** True when `pred` holds for `e` or any sub-expression. */
export function someExpr(e: Expr, pred: (e: Expr) => boolean): boolean {
  if (pred(e)) return true;
  for (const c of exprChildren(e)) if (someExpr(c, pred)) return true;
  return false;
}

/** Visit `e` and every sub-expression. */
export function eachExpr(e: Expr, visit: (e: Expr) => void): void {
  visit(e);
  for (const c of exprChildren(e)) eachExpr(c, visit);
}

/**
 * Expressions owned directly by a statement (not by nested bodies).
 * `skipHandlers` leaves out event attribute values in modify / attribute statements,
 * since those run later, not when the statement runs.
 */
export function stmtExprs(s: Stmt, skipHandlers = false): Expr[] {
  const isHandler = (name: string) =>
    skipHandlers && (name.startsWith('on_') || name === 'event_listeners');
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
      return [s.target, ...s.attributes.filter((a) => !isHandler(a.name)).map((a) => a.value)];
    case 'attribute':
      return isHandler(s.attribute.name) ? [] : [s.attribute.value];
    case 'function_def':
      return [];
  }
}

/** Nested statement lists (not nested function bodies). */
export function stmtBodies(s: Stmt): Stmt[][] {
  switch (s.kind) {
    case 'if':
      return [s.thenBody, s.elseBody];
    case 'for':
    case 'while':
      return [s.body];
    default:
      return [];
  }
}

/** Visit every statement of a function body, depth-first, without entering nested functions. */
export function eachStmt(stmts: Stmt[], visit: (s: Stmt, depth: number) => void, depth = 0): void {
  for (const s of stmts) {
    visit(s, depth);
    for (const body of stmtBodies(s)) eachStmt(body, visit, depth + 1);
  }
}

/** `repeat_by.index` (or a bare `repeat_by`) appears in the expression. */
export function usesRepeatIndex(e: Expr): boolean {
  return someExpr(
    e,
    (x) =>
      (x.kind === 'member' && x.object.kind === 'var' && x.object.name === 'repeat_by') ||
      (x.kind === 'var' && x.name === 'repeat_by'),
  );
}

/** Names of all VarExprs in the expression. */
export function varNames(e: Expr, into: Set<string> = new Set()): Set<string> {
  eachExpr(e, (x) => {
    if (x.kind === 'var') into.add(x.name);
  });
  return into;
}
