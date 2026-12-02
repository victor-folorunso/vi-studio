/**
 * Expression parser (precedence climbing), ported from the expression half of
 * legacy vi_ide/parser.dart, plus: `to` ranges, `in`, template strings, paths,
 * kvpair arrays with expression keys and inline containers in arrays.
 *
 * Precedence, loosest first:
 *   a to b  →  ternary (x if c else y)  →  or  →  and  →  not  →
 *   comparison (> < >= <= == != in)  →  + -  →  * /  →  unary (! -)  →
 *   postfix (.field  [index]  (args))  →  primary
 */
import type { Token, TokenType } from '../token';
import type { Attribute, BinaryOp, ContainerDef, Expr, KvPairExpr, Loc } from '../ast';
import { Cursor, describe, isName, NAME_KEYWORDS, span, tokLoc } from './cursor';
import { scanString } from './strings';
import { tokenizeFragment } from '../lexer';
import { ViError } from '../diagnostics';

const COMPARISON: Partial<Record<TokenType, BinaryOp>> = {
  gt: '>',
  lt: '<',
  gte: '>=',
  lte: '<=',
  eq: '==',
  neq: '!=',
};

/**
 * Adds an attribute; a later duplicate replaces the earlier one ("keep the last").
 * The replaced attribute goes into `duplicates` when given.
 */
export function addAttribute(list: Attribute[], attr: Attribute, duplicates?: Attribute[]): void {
  const i = list.findIndex((a) => a.name === attr.name);
  if (i >= 0) {
    const [old] = list.splice(i, 1);
    duplicates?.push(old);
  }
  list.push(attr);
}

/** Builds a ContainerDef, adding `duplicates` only when there are any. */
export function makeContainer(
  name: string,
  attributes: Attribute[],
  children: ContainerDef[],
  duplicates: Attribute[],
  loc: Loc,
  nameLoc: Loc,
): ContainerDef {
  const def: ContainerDef = { name, attributes, children, loc, nameLoc };
  if (duplicates.length > 0) def.duplicates = duplicates;
  return def;
}

export class ExprParser extends Cursor {
  /** Full expression, including `a to b` ranges. */
  parseExpression(): Expr {
    const left = this.parseTernary();
    if (!this.atKeyword('to')) return left;
    this.next();
    const right = this.parseTernary();
    return { kind: 'array', elements: [left, right], isRange: true, loc: span(left.loc, right.loc) };
  }

  /** An expression, or an implicit array `a, b, c` (attribute and assignment values). */
  protected parseValueList(): Expr {
    const first = this.parseExpression();
    if (!this.at('comma')) return first;
    const elements = [first];
    while (this.at('comma')) {
      this.next();
      this.skipNewlines();
      elements.push(this.parseExpression());
    }
    return { kind: 'array', elements, loc: span(first.loc, elements[elements.length - 1].loc) };
  }

  private parseTernary(): Expr {
    const thenExpr = this.parseOr();
    if (!this.atKeyword('if')) return thenExpr;
    this.next();
    const condition = this.parseOr();
    if (!this.atKeyword('else')) {
      this.errorAt(
        this.peek(),
        `Expected 'else' to finish the inline if (value if (condition) else other_value), but found ${describe(this.peek())}`,
        'parse/expected-else',
      );
    }
    this.next();
    const elseExpr = this.parseTernary();
    return { kind: 'ternary', condition, thenExpr, elseExpr, loc: span(thenExpr.loc, elseExpr.loc) };
  }

  private parseOr(): Expr {
    let left = this.parseAnd();
    while (this.atKeyword('or')) {
      this.next();
      const right = this.parseAnd();
      left = { kind: 'binary', op: 'or', left, right, loc: span(left.loc, right.loc) };
    }
    return left;
  }

  private parseAnd(): Expr {
    let left = this.parseNot();
    while (this.atKeyword('and')) {
      this.next();
      const right = this.parseNot();
      left = { kind: 'binary', op: 'and', left, right, loc: span(left.loc, right.loc) };
    }
    return left;
  }

  private parseNot(): Expr {
    if (this.atKeyword('not')) {
      const t = this.next();
      const operand = this.parseNot();
      return { kind: 'unary', op: 'not', operand, loc: span(tokLoc(t), operand.loc) };
    }
    return this.parseComparison();
  }

  private parseComparison(): Expr {
    let left = this.parseAdditive();
    for (;;) {
      const t = this.peek();
      const op: BinaryOp | undefined = COMPARISON[t.type] ?? (t.type === 'keyword' && t.value === 'in' ? 'in' : undefined);
      if (!op) return left;
      this.next();
      const right = this.parseAdditive();
      left = { kind: 'binary', op, left, right, loc: span(left.loc, right.loc) };
    }
  }

  private parseAdditive(): Expr {
    let left = this.parseMultiplicative();
    while (this.at('plus') || this.at('minus')) {
      const op = this.next().type === 'plus' ? '+' : '-';
      const right = this.parseMultiplicative();
      left = { kind: 'binary', op, left, right, loc: span(left.loc, right.loc) };
    }
    return left;
  }

  private parseMultiplicative(): Expr {
    let left = this.parseUnary();
    while (this.at('multiply') || this.at('divide')) {
      const op = this.next().type === 'multiply' ? '*' : '/';
      const right = this.parseUnary();
      left = { kind: 'binary', op, left, right, loc: span(left.loc, right.loc) };
    }
    return left;
  }

  private parseUnary(): Expr {
    if (this.at('not') || this.at('minus')) {
      const t = this.next();
      const operand = this.parseUnary();
      return { kind: 'unary', op: t.type === 'not' ? 'not' : '-', operand, loc: span(tokLoc(t), operand.loc) };
    }
    return this.parsePostfix();
  }

  private parsePostfix(): Expr {
    let expr = this.parsePrimary();
    for (;;) {
      const t = this.peek();
      if (t.type === 'dot') {
        this.next();
        const f = this.peek();
        if (f.type !== 'identifier' && f.type !== 'keyword') {
          this.errorAt(f, `Expected a name after '.', but found ${describe(f)}`, 'parse/expected-name');
        }
        this.next();
        expr = { kind: 'member', object: expr, field: f.value as string, loc: span(expr.loc, tokLoc(f)) };
      } else if (t.type === 'lbracket' && t.line === this.last.endLine) {
        this.next();
        const index = this.parseExpression();
        const close = this.expect('rbracket', `Expected ']' to close the index, but found ${describe(this.peek())}`);
        expr = { kind: 'index', object: expr, index, loc: span(expr.loc, tokLoc(close)) };
      } else if (t.type === 'lparen' && t.line === this.last.endLine) {
        this.next();
        const args: Expr[] = [];
        while (!this.at('rparen')) {
          args.push(this.parseExpression());
          if (this.at('comma')) this.next();
          else if (!this.at('rparen')) {
            this.errorAt(this.peek(), `Expected ',' or ')' in the call, but found ${describe(this.peek())}`, 'parse/expected-comma');
          }
        }
        const close = this.next();
        const loc = span(expr.loc, tokLoc(close));
        expr =
          expr.kind === 'member'
            ? { kind: 'method_call', object: expr.object, method: expr.field, args, loc }
            : { kind: 'call', callee: expr, args, loc };
      } else {
        return expr;
      }
    }
  }

  private parsePrimary(): Expr {
    const t = this.peek();
    switch (t.type) {
      case 'number':
        this.next();
        return { kind: 'literal', value: t.value as number, valueType: 'number', loc: tokLoc(t) };
      case 'string':
        this.next();
        return this.stringExpr(t);
      case 'path':
        this.next();
        return { kind: 'path', path: t.value as string, loc: tokLoc(t) };
      case 'identifier':
        this.next();
        return { kind: 'var', name: t.value as string, loc: tokLoc(t) };
      case 'keyword':
        if (t.value === 'true' || t.value === 'false') {
          this.next();
          return { kind: 'literal', value: t.value === 'true', valueType: 'boolean', loc: tokLoc(t) };
        }
        if (t.value === 'not') {
          this.next();
          const operand = this.parseUnary();
          return { kind: 'unary', op: 'not', operand, loc: span(tokLoc(t), operand.loc) };
        }
        if (NAME_KEYWORDS.has(t.value as string)) {
          this.next();
          return { kind: 'var', name: t.value as string, loc: tokLoc(t) };
        }
        break;
      case 'lbracket':
        return this.parseArray();
      case 'lbrace':
        return this.parseObject();
      case 'lparen': {
        this.next();
        const first = this.parseExpression();
        let expr = first;
        if (this.at('comma')) {
          const elements = [first];
          while (this.at('comma')) {
            this.next();
            if (this.at('rparen')) break;
            elements.push(this.parseExpression());
          }
          expr = { kind: 'array', elements, loc: span(first.loc, elements[elements.length - 1].loc) };
        }
        this.expect('rparen', `Expected ')' to close '(' from line ${t.line}, but found ${describe(this.peek())}`);
        return expr;
      }
    }
    this.errorAt(t, `Expected a value, but found ${describe(t)}`, 'parse/expected-value');
  }

  // ── Strings ────────────────────────────────────────────

  private stringExpr(t: Token): Expr {
    const raw = t.raw ?? String(t.value);
    const parts = scanString(raw, t.line, t.col + 1, true);
    if (parts.every((p) => typeof p === 'string')) {
      return { kind: 'literal', value: parts.join(''), valueType: 'string', loc: tokLoc(t) };
    }
    const out: Array<string | Expr> = [];
    for (const p of parts) {
      if (typeof p === 'string') {
        out.push(p);
        continue;
      }
      if (p.src.trim() === '') {
        this.fail(p.loc, "Empty '{}' in string. Put an expression inside, or write '{{}}' for literal braces.", 'parse/empty-placeholder');
      }
      const sub = new ExprParser(tokenizeFragment(p.src, p.line, p.col));
      out.push(sub.parsePlaceholder());
    }
    return { kind: 'template', parts: out, loc: tokLoc(t) };
  }

  private parsePlaceholder(): Expr {
    const e = this.parseExpression();
    if (!this.at('eof')) {
      this.errorAt(this.peek(), `Unexpected ${describe(this.peek())} inside '{…}' in this string`, 'parse/bad-placeholder');
    }
    return e;
  }

  private fail(loc: Loc, message: string, code: string): never {
    throw new ViError(message, loc, code);
  }

  // ── Arrays and objects ─────────────────────────────────

  private parseArray(): Expr {
    const open = this.next();
    const elements: Expr[] = [];
    while (!this.at('rbracket')) {
      elements.push(this.parseArrayElement());
      if (this.at('comma')) this.next();
      else if (!this.at('rbracket')) {
        this.errorAt(this.peek(), `Expected ',' or ']' in the list, but found ${describe(this.peek())}`, 'parse/expected-comma');
      }
    }
    const close = this.next();
    return { kind: 'array', elements, loc: span(tokLoc(open), tokLoc(close)) };
  }

  private parseArrayElement(): Expr {
    const t = this.peek();
    if (isName(t) && this.peek(1).type === 'colon') {
      const colon = this.peek(1);
      // `name:` with nothing after it on the same line → inline container
      if (this.peek(2).line > colon.endLine) {
        const container = this.parseInlineContainer();
        return { kind: 'inline_container', container, loc: container.loc };
      }
      this.next();
      this.next();
      const value = this.parseExpression();
      return { kind: 'kvpair', key: t.value as string, value, loc: span(tokLoc(t), value.loc) } satisfies KvPairExpr;
    }
    const e = this.parseExpression();
    if (this.at('colon')) {
      // expression key, e.g. on_collide: [[a, b]: [f()]]
      this.next();
      const value = this.parseExpression();
      return { kind: 'kvpair', key: e, value, loc: span(e.loc, value.loc) };
    }
    return e;
  }

  /**
   * A container written inside a list (no layout tokens there, so the
   * structure comes from line/column positions):
   *     children: [
   *       header:
   *         height: 15
   *         color: blue,
   *       footer
   *     ]
   * Attributes are `name: value` lines that start a new line and are indented
   * further than the container name. `name:` with nothing after it on the
   * same line is a nested child container.
   */
  private parseInlineContainer(): ContainerDef {
    const nameTok = this.next();
    this.next(); // ':'
    const attributes: Attribute[] = [];
    const children: ContainerDef[] = [];
    const duplicates: Attribute[] = [];
    for (;;) {
      const t = this.peek();
      if (!(isName(t) && this.peek(1).type === 'colon' && t.line > this.last.endLine && t.col > nameTok.col)) break;
      const colon = this.peek(1);
      if (this.peek(2).line > colon.endLine) {
        children.push(this.parseInlineContainer());
        continue;
      }
      this.next();
      this.next();
      let value = this.parseExpression();
      // implicit array, only while the next element stays on the same line
      if (this.at('comma') && this.peek(1).line === this.peek().line && this.peek(1).type !== 'rbracket') {
        const elements = [value];
        while (this.at('comma') && this.peek(1).line === this.peek().line && this.peek(1).type !== 'rbracket') {
          this.next();
          elements.push(this.parseExpression());
        }
        value = { kind: 'array', elements, loc: span(elements[0].loc, elements[elements.length - 1].loc) };
      }
      addAttribute(attributes, { name: t.value as string, value, loc: span(tokLoc(t), value.loc), nameLoc: tokLoc(t) }, duplicates);
    }
    return makeContainer(nameTok.value as string, attributes, children, duplicates, span(tokLoc(nameTok), this.lastLoc()), tokLoc(nameTok));
  }

  private parseObject(): Expr {
    const open = this.next();
    const properties: Array<{ key: string; value: Expr; loc: Loc }> = [];
    while (!this.at('rbrace')) {
      const k = this.peek();
      if (k.type !== 'identifier' && k.type !== 'keyword' && k.type !== 'string') {
        this.errorAt(k, `Expected a property name, but found ${describe(k)}`, 'parse/expected-name');
      }
      this.next();
      this.expect('colon', `Expected ':' after property name '${k.value}'`, 'parse/expected-colon');
      const value = this.parseExpression();
      properties.push({ key: String(k.value), value, loc: span(tokLoc(k), value.loc) });
      if (this.at('comma')) this.next();
      else if (!this.at('rbrace')) {
        this.errorAt(this.peek(), `Expected ',' or '}' in the object, but found ${describe(this.peek())}`, 'parse/expected-comma');
      }
    }
    const close = this.next();
    return { kind: 'object', properties, loc: span(tokLoc(open), tokLoc(close)) };
  }
}
