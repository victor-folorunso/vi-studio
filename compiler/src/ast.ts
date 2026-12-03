/**
 * AST for the Vi language.
 *
 * Ported from the Dart version (legacy vi_ide/ast_node.dart), with these changes:
 *  - Every node has a `loc` (source range), so the editor can underline errors.
 *  - Nodes are plain objects tagged by `kind` (TypeScript discriminated unions).
 *  - Container attributes keep their order and each has its own loc.
 *  - New nodes: TemplateExpr (string interpolation, already split into parts),
 *    PathExpr (asset paths), AttributeStmt (attribute lines inside a function,
 *    which makes it a "parameterised container").
 */

/** 1-based source range; end is exclusive. */
export interface Loc {
  line: number;
  col: number;
  endLine: number;
  endCol: number;
  /** Set on locations from an imported file (project-relative path). */
  file?: string;
}

// ════════════════════════════════════════════════════════════════════
// EXPRESSIONS
// ════════════════════════════════════════════════════════════════════

export type Expr =
  | LiteralExpr
  | TemplateExpr
  | PathExpr
  | VarExpr
  | ArrayExpr
  | ObjectExpr
  | KvPairExpr
  | BinaryExpr
  | UnaryExpr
  | TernaryExpr
  | MemberExpr
  | IndexExpr
  | CallExpr
  | MethodCallExpr
  | InlineContainerExpr
  | ActionExpr
  | DurationExpr;

/** A time with its unit: `3 seconds`, `delay minutes`. `unit` is singular: second … year. */
export interface DurationExpr {
  kind: 'duration';
  value: Expr;
  unit: 'second' | 'minute' | 'hour' | 'day' | 'week' | 'month' | 'year';
  loc: Loc;
}

/** Number, string (with no interpolation), boolean, or `empty` (no value; value null). */
export interface LiteralExpr {
  kind: 'literal';
  value: number | string | boolean | null;
  valueType: 'number' | 'string' | 'boolean' | 'empty';
  loc: Loc;
}

/**
 * A string containing {expr} placeholders, e.g. "Count: {count}".
 * `parts` alternates freely between text and expressions.
 * "{{" and "}}" are escapes for literal braces and are already unescaped in text parts.
 */
export interface TemplateExpr {
  kind: 'template';
  parts: Array<string | Expr>;
  loc: Loc;
}

/** Unquoted asset path, e.g. \\assets\\logo.png. `path` is normalised to 'assets/logo.png'. */
export interface PathExpr {
  kind: 'path';
  path: string;
  loc: Loc;
}

/** A bare name: variable, container, function, colour/keyword word (red, max, center, bold…). */
export interface VarExpr {
  kind: 'var';
  name: string;
  loc: Loc;
}

/**
 * [a, b, c], an implicit array (a, b, c), or a range (a to b → 2 elements, isRange = true).
 * Elements may be KvPairExpr ([font: bold, size: 16]) or InlineContainerExpr
 * (containers defined inline inside a children array).
 */
export interface ArrayExpr {
  kind: 'array';
  elements: Expr[];
  isRange?: boolean;
  loc: Loc;
}

/** { name: "Alice", age: 25 } */
export interface ObjectExpr {
  kind: 'object';
  properties: Array<{ key: string; value: Expr; loc: Loc }>;
  loc: Loc;
}

/** key: value inside an array, e.g. [font: bold]. Key may be a name or an array key (on_collide). */
export interface KvPairExpr {
  kind: 'kvpair';
  key: string | Expr;
  value: Expr;
  loc: Loc;
}

export type BinaryOp =
  | '+' | '-' | '*' | '/'
  | '>' | '<' | '>=' | '<=' | '==' | '!='
  | 'and' | 'or'
  /** `x in y`, e.g. random(number in range(1, 100)) */
  | 'in';

export interface BinaryExpr {
  kind: 'binary';
  op: BinaryOp;
  left: Expr;
  right: Expr;
  loc: Loc;
}

export interface UnaryExpr {
  kind: 'unary';
  op: 'not' | '-';
  operand: Expr;
  loc: Loc;
}

/** thenExpr if (condition) else elseExpr */
export interface TernaryExpr {
  kind: 'ternary';
  condition: Expr;
  thenExpr: Expr;
  elseExpr: Expr;
  loc: Loc;
}

/** object.field */
export interface MemberExpr {
  kind: 'member';
  object: Expr;
  field: string;
  loc: Loc;
}

/** object[index], also colour shades like blue[600] */
export interface IndexExpr {
  kind: 'index';
  object: Expr;
  index: Expr;
  loc: Loc;
}

/** callee(args) — function call, built-in call, or parameterised container in children. */
export interface CallExpr {
  kind: 'call';
  callee: Expr;
  args: Expr[];
  loc: Loc;
}

/** object.method(args), e.g. items.add(x), text_input.id(abc) */
export interface MethodCallExpr {
  kind: 'method_call';
  object: Expr;
  method: string;
  args: Expr[];
  loc: Loc;
}

/**
 * Statements written as an event's value: `on_tap: count = count + 1`, or
 * `on_tap:` with the actions on indented lines below.
 */
export interface ActionExpr {
  kind: 'action';
  body: Stmt[];
  loc: Loc;
}

/** A container defined inline inside a children array: `header:` + indented attributes. */
export interface InlineContainerExpr {
  kind: 'inline_container';
  container: ContainerDef;
  loc: Loc;
}

// ════════════════════════════════════════════════════════════════════
// STATEMENTS (function bodies)
// ════════════════════════════════════════════════════════════════════

export type Stmt =
  | AssignStmt
  | ExprStmt
  | ReturnStmt
  | IfStmt
  | ForStmt
  | WhileStmt
  | ModifyContainerStmt
  | AttributeStmt
  | FunctionDefStmt;

/** target = value. Target is a VarExpr, MemberExpr or IndexExpr. */
export interface AssignStmt {
  kind: 'assign';
  target: Expr;
  value: Expr;
  loc: Loc;
}

export interface ExprStmt {
  kind: 'expr';
  expr: Expr;
  loc: Loc;
}

export interface ReturnStmt {
  kind: 'return';
  value: Expr | null;
  loc: Loc;
}

/** if / else if / else. `else if` is an IfStmt as the only statement of elseBody. */
export interface IfStmt {
  kind: 'if';
  condition: Expr;
  thenBody: Stmt[];
  elseBody: Stmt[];
  loc: Loc;
}

export interface ForStmt {
  kind: 'for';
  varName: string;
  iterable: Expr;
  body: Stmt[];
  loc: Loc;
}

export interface WhileStmt {
  kind: 'while';
  condition: Expr;
  body: Stmt[];
  loc: Loc;
}

/**
 * Change a container's attributes at run time:
 *     main_screen:
 *       color: blue
 * Target is a VarExpr (container name, a parameter holding a container, or a
 * for-loop variable) or a MemberExpr (screen.children.X1Y1, parent.child).
 */
export interface ModifyContainerStmt {
  kind: 'modify_container';
  target: Expr;
  attributes: Attribute[];
  loc: Loc;
}

/**
 * `name: value` on ONE line inside a function body. A function containing any
 * of these is a parameterised container (see wiki "Parameterized Containers").
 * (`name:` followed by an indented block is a ModifyContainerStmt instead.)
 */
export interface AttributeStmt {
  kind: 'attribute';
  attribute: Attribute;
  loc: Loc;
}

/** Nested function definition inside a function. */
export interface FunctionDefStmt {
  kind: 'function_def';
  fn: FunctionDef;
  loc: Loc;
}

// ════════════════════════════════════════════════════════════════════
// TOP LEVEL
// ════════════════════════════════════════════════════════════════════

/** One `name: value` attribute line. */
export interface Attribute {
  name: string;
  value: Expr;
  /** Range of the whole line; nameLoc covers just the name. */
  loc: Loc;
  nameLoc: Loc;
  /** Made by the compiler for `repeat: item in list`: a per-copy local, not an attribute. */
  binding?: boolean;
  /** The name as written, when the compiler turned it into another one (`on_hit` → on_collide). */
  written?: string;
}

export interface ContainerDef {
  name: string;
  attributes: Attribute[];
  /** Containers defined in the body (nested `child:` blocks). Locally scoped. */
  children: ContainerDef[];
  /** Earlier attributes that a later line with the same name replaced (codegen warns on them). */
  duplicates?: Attribute[];
  loc: Loc;
  nameLoc: Loc;
}

export interface FunctionDef {
  name: string;
  params: string[];
  body: Stmt[];
  loc: Loc;
  nameLoc: Loc;
}

export interface VariableDef {
  name: string;
  value: Expr;
  /** Where it is kept: `saved` (on the phone), `secret` (the keychain), `cloud` (a database table). */
  keep?: 'saved' | 'secret' | 'cloud';
  /** `cloud tasks from todo_items = []`: the table, when it has another name. */
  table?: string;
  loc: Loc;
  nameLoc: Loc;
}

export interface ImportDef {
  source: string;
  /** null = everything (`import x` or `from x import *`). */
  items: string[] | null;
  loc: Loc;
}

/**
 * A whole .vi file. Arrays keep source order. Names are unique per kind; the
 * parser reports a duplicate as an error. `name1, name2:` produces one
 * ContainerDef per name, each a copy of the shared body.
 */
export interface Program {
  imports: ImportDef[];
  variables: VariableDef[];
  functions: FunctionDef[];
  containers: ContainerDef[];
  /** Name of the `main` container, or null if the file has none. */
  main: string | null;
  /**
   * Name of the `main name():` function: a console program (no screen). It runs once and
   * its print() output is shown instead of a GUI. Absent or null when there is none.
   */
  mainFunction?: string | null;
  config: ContainerDef | null;
  /** `themes:` holds named themes (`light:`, `dark:`), each naming its colours. */
  themes?: ContainerDef | null;
  /** Exports of the project's .js / .ts / .tsx files (piece 32), seen everywhere like Vi names. */
  js?: JsExport[];
}

/** Something a project .js / .ts / .tsx file exports (the escape hatch, piece 32). */
export interface JsExport {
  name: string;
  /** Project-relative path of the file ('src/js/confetti.ts'). */
  file: string;
  /** A function (called like a Vi function), a component (used in children:) or a plain value. */
  kind: 'function' | 'component' | 'value';
  /** An async function: waited for, like wait(). */
  async: boolean;
  /** A component's props, in the order its values are written: `chart(data, title)` → data, title. */
  props: string[];
  loc: Loc;
}
