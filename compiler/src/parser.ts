/**
 * Vi parser: Token[] → Program.
 *
 * Port of legacy vi_ide/parser.dart (top level, container bodies, statements),
 * with the 2027 additions from docs/ARCHITECTURE.md section 1:
 *  - `name: value` inside a function → AttributeStmt; `name:` / `a.b.c:` + block → ModifyContainerStmt
 *  - nested `child:` blocks in containers, `config:` with nested blocks
 *  - `else if`, optional parentheses around conditions
 *  - duplicate attribute → keep the last; duplicate top-level name → error
 * Unlike the Dart parser, unexpected tokens are reported instead of skipped.
 * Expressions live in parse/expressions.ts.
 */
import type { Token } from './token';
import type { Attribute, ContainerDef, Expr, FunctionDef, ImportDef, Loc, Program, Stmt } from './ast';
import { ViError } from './diagnostics';
import { describe, isName, span, tokLoc } from './parse/cursor';
import { addAttribute, ExprParser, makeContainer } from './parse/expressions';

export function parse(tokens: Token[]): Program {
  return new Parser(tokens).parseProgram();
}

interface Body {
  attributes: Attribute[];
  children: ContainerDef[];
  duplicates: Attribute[];
}

class Parser extends ExprParser {
  private readonly containerNames = new Map<string, ContainerDef>();
  private readonly functionNames = new Map<string, FunctionDef>();
  private readonly variableNames = new Map<string, Loc>();

  parseProgram(): Program {
    const program: Program = { imports: [], variables: [], functions: [], containers: [], main: null, config: null };
    this.skipNewlines();
    while (!this.at('eof')) {
      const t = this.peek();
      if (t.type === 'keyword' && (t.value === 'from' || t.value === 'import')) {
        program.imports.push(this.parseImport());
      } else if (t.type === 'keyword' && t.value === 'main') {
        this.next();
        const nameTok = this.peek();
        if (nameTok.type !== 'identifier') {
          this.errorAt(nameTok, `Expected a container name after 'main', but found ${describe(nameTok)}`, 'parse/expected-name');
        }
        this.next();
        // main name(): the entry function of a console program
        if (this.at('lparen')) {
          if (program.mainFunction) {
            throw new ViError(`There is already a main function ('${program.mainFunction}'). A file can have only one.`, tokLoc(nameTok), 'parse/duplicate-main');
          }
          const fn = this.parseFunctionDef(nameTok);
          const prev = this.functionNames.get(fn.name);
          if (prev) throw new ViError(`Function '${fn.name}' is already defined on line ${prev.nameLoc.line}.`, tokLoc(nameTok), 'parse/duplicate-function');
          this.functionNames.set(fn.name, fn);
          program.functions.push(fn);
          program.mainFunction = fn.name;
          this.skipNewlines();
          continue;
        }
        if (program.main !== null) {
          throw new ViError(`There is already a main container ('${program.main}'). A file can have only one.`, tokLoc(nameTok), 'parse/duplicate-main');
        }
        this.expect('colon', `Expected ':' after container name '${nameTok.value}'`, 'parse/expected-colon');
        const body = this.parseContainerBlock(nameTok.value as string);
        this.addContainer(program, this.containerDef(nameTok.value as string, body, span(tokLoc(t), this.lastLoc()), tokLoc(nameTok)));
        program.main = nameTok.value as string;
      } else if (t.type === 'identifier') {
        this.parseTopLevelName(program);
      } else if (t.type === 'indent') {
        this.errorAt(t, 'Unexpected indentation. Top-level definitions must start at the beginning of the line.', 'parse/unexpected-indent');
      } else {
        this.errorAt(t, `Unexpected ${describe(t)}. Expected a container, function, variable or import.`, 'parse/unexpected-token');
      }
      this.skipNewlines();
    }
    return program;
  }

  // ── Top level ──────────────────────────────────────────

  private parseTopLevelName(program: Program): void {
    const nameTok = this.next();
    const name = nameTok.value as string;
    const nameLoc = tokLoc(nameTok);
    const t = this.peek();

    // variable: name = value
    if (t.type === 'assign') {
      this.next();
      const value = this.parseValueList();
      this.endLine(`after the value of '${name}'`);
      const prev = this.variableNames.get(name);
      if (prev) throw new ViError(`Variable '${name}' is already defined on line ${prev.line}.`, nameLoc, 'parse/duplicate-variable');
      this.variableNames.set(name, nameLoc);
      program.variables.push({ name, value, loc: span(nameLoc, value.loc), nameLoc });
      return;
    }

    // several containers sharing one body: a, b, c:
    if (t.type === 'comma') {
      const names: Token[] = [nameTok];
      while (this.at('comma')) {
        this.next();
        this.skipNewlines();
        names.push(this.expect('identifier', `Expected a container name after ',', but found ${describe(this.peek())}`, 'parse/expected-name'));
      }
      this.expect('colon', `Expected ':' after container names, but found ${describe(this.peek())}`, 'parse/expected-colon');
      const body = this.parseContainerBlock(name);
      const loc = span(nameLoc, this.lastLoc());
      for (const n of names) {
        const copy: Body = { attributes: body.attributes.slice(), children: body.children.slice(), duplicates: body.duplicates.slice() };
        this.addContainer(program, this.containerDef(n.value as string, copy, loc, tokLoc(n)));
      }
      return;
    }

    // function: name(params):
    if (t.type === 'lparen') {
      const fn = this.parseFunctionDef(nameTok);
      const prev = this.functionNames.get(name);
      if (prev) throw new ViError(`Function '${name}' is already defined on line ${prev.nameLoc.line}.`, nameLoc, 'parse/duplicate-function');
      this.functionNames.set(name, fn);
      program.functions.push(fn);
      return;
    }

    // container (or config): name:
    if (t.type === 'colon') {
      this.next();
      const body = this.parseContainerBlock(name);
      const def = this.containerDef(name, body, span(nameLoc, this.lastLoc()), nameLoc);
      if (name === 'config') {
        if (program.config) throw new ViError(`'config' is already defined on line ${program.config.nameLoc.line}.`, nameLoc, 'parse/duplicate-config');
        program.config = def;
      } else {
        this.addContainer(program, def);
      }
      return;
    }

    if (t.type === 'newline' && this.peek(1).type === 'indent') {
      this.errorAt(t, `Expected ':' after container name '${name}'`, 'parse/expected-colon');
    }
    this.errorAt(t, `Expected ':', '=' or '(' after '${name}', but found ${describe(t)}`, 'parse/unexpected-token');
  }

  private containerDef(name: string, body: Body, loc: Loc, nameLoc: Loc): ContainerDef {
    return makeContainer(name, body.attributes, body.children, body.duplicates, loc, nameLoc);
  }

  private addContainer(program: Program, def: ContainerDef): void {
    const prev = this.containerNames.get(def.name);
    if (prev) {
      throw new ViError(`Container '${def.name}' is already defined on line ${prev.nameLoc.line}.`, def.nameLoc, 'parse/duplicate-container');
    }
    this.containerNames.set(def.name, def);
    program.containers.push(def);
  }

  private parseImport(): ImportDef {
    const kw = this.next();
    const isFrom = kw.value === 'from';
    const source = this.parseImportSource(isFrom);
    let items: string[] | null = null;
    if (isFrom) {
      if (!this.atKeyword('import')) {
        this.errorAt(this.peek(), `Expected 'import' after 'from ${source}', but found ${describe(this.peek())}`, 'parse/expected-import');
      }
      this.next();
      if (this.at('multiply')) {
        this.next();
      } else {
        items = [];
        for (;;) {
          const it = this.peek();
          if (!isName(it)) this.errorAt(it, `Expected a name to import, but found ${describe(it)}`, 'parse/expected-name');
          items.push(this.next().value as string);
          if (!this.at('comma')) break;
          this.next();
        }
      }
    }
    this.endLine('after the import');
    return { source, items, loc: span(tokLoc(kw), this.lastLoc()) };
  }

  /** `"url"`, `file.vi`, `lib\\functions.vi`, `\\lib\\x.vi`. */
  private parseImportSource(isFrom: boolean): string {
    if (this.at('string')) return this.next().value as string;
    let source = '';
    for (;;) {
      const t = this.peek();
      if (this.atLineEnd() || (isFrom && t.type === 'keyword' && t.value === 'import')) break;
      if (t.type === 'identifier' || t.type === 'keyword' || t.type === 'number') source += String(t.value);
      else if (t.type === 'dot') source += '.';
      else if (t.type === 'minus') source += '-';
      else if (t.type === 'divide') source += '/';
      else if (t.type === 'path') source += (source ? '/' : '') + String(t.value);
      else this.errorAt(t, `Unexpected ${describe(t)} in the import path`, 'parse/bad-import');
      this.next();
    }
    if (!source) this.errorAt(this.peek(), `Expected a file name after '${isFrom ? 'from' : 'import'}'`, 'parse/bad-import');
    return source;
  }

  /** At `(` after the function name. Parses params, ':' and the body. */
  private parseFunctionDef(nameTok: Token): FunctionDef {
    const name = nameTok.value as string;
    this.next(); // (
    const params: string[] = [];
    while (!this.at('rparen')) {
      const p = this.peek();
      if (p.type !== 'identifier') {
        this.errorAt(p, `Function '${name}' expects parameter names, but found ${describe(p)}`, 'parse/expected-name');
      }
      params.push(this.next().value as string);
      if (this.at('comma')) this.next();
      else if (!this.at('rparen')) {
        this.errorAt(this.peek(), `Expected ',' or ')' in the parameters of '${name}', but found ${describe(this.peek())}`, 'parse/expected-comma');
      }
    }
    this.next(); // )
    this.expect('colon', `Expected ':' after '${name}(${params.join(', ')})'`, 'parse/expected-colon');
    let body: Stmt[] = [];
    if (!this.atLineEnd()) {
      this.errorAt(this.peek(), `Unexpected ${describe(this.peek())} after '${name}(…):'. The body goes on the indented lines below.`, 'parse/expected-block');
    }
    this.skipNewlines();
    if (this.at('indent')) body = this.parseBlock();
    return { name, params, body, loc: span(tokLoc(nameTok), this.lastLoc()), nameLoc: tokLoc(nameTok) };
  }

  /** The current line must end here (newline, end of block or file). */
  private endLine(context: string): void {
    if (this.at('newline')) this.next();
    else if (!this.atLineEnd()) this.errorAt(this.peek(), `Unexpected ${describe(this.peek())} ${context}`, 'parse/unexpected-token');
  }

  // ── Container bodies ───────────────────────────────────

  /** After `name:`. An indented block of attributes and nested containers (may be empty). */
  private parseContainerBlock(name: string): Body {
    const body: Body = { attributes: [], children: [], duplicates: [] };
    if (!this.atLineEnd()) {
      this.errorAt(
        this.peek(),
        `Unexpected ${describe(this.peek())} after '${name}:'. Attributes go on their own indented lines below; to define a variable, write '${name} = …'.`,
        'parse/unexpected-token',
      );
    }
    this.skipNewlines();
    if (!this.at('indent')) return body;
    this.next();
    while (!this.at('dedent') && !this.at('eof')) {
      if (this.at('newline')) {
        this.next();
        continue;
      }
      const t = this.peek();
      if (!isName(t)) {
        this.errorAt(t, `Expected an attribute like 'color: blue', but found ${describe(t)}`, 'parse/expected-attribute');
      }
      this.next();
      const attrName = t.value as string;
      this.expect('colon', `Expected ':' after attribute name '${attrName}'`, 'parse/expected-colon');
      if (this.at('newline') || this.at('eof') || this.at('dedent')) {
        // `child:` + indented block → nested container
        let k = 0;
        while (this.peek(k).type === 'newline') k++;
        if (this.peek(k).type !== 'indent') {
          throw new ViError(`Missing value after '${attrName}:'`, span(tokLoc(t), this.lastLoc()), 'parse/missing-value');
        }
        const nested = this.parseContainerBlock(attrName);
        body.children.push(this.containerDef(attrName, nested, span(tokLoc(t), this.lastLoc()), tokLoc(t)));
        continue;
      }
      const value = this.parseValueList();
      addAttribute(body.attributes, { name: attrName, value, loc: span(tokLoc(t), value.loc), nameLoc: tokLoc(t) }, body.duplicates);
      this.endLine(`after the value of '${attrName}'`);
    }
    if (this.at('dedent')) this.next();
    return body;
  }

  // ── Statements ─────────────────────────────────────────

  /** INDENT stmt* DEDENT */
  private parseBlock(): Stmt[] {
    this.next(); // indent
    const stmts: Stmt[] = [];
    while (!this.at('dedent') && !this.at('eof')) {
      if (this.at('newline')) {
        this.next();
        continue;
      }
      stmts.push(this.parseStatement());
    }
    if (this.at('dedent')) this.next();
    return stmts;
  }

  /** After a statement's ':' — a newline then an indented block. */
  private parseIndentedBlock(what: string): Stmt[] {
    if (!this.atLineEnd()) {
      this.errorAt(this.peek(), `Unexpected ${describe(this.peek())} after '${what}:'. The body goes on the indented lines below.`, 'parse/expected-block');
    }
    this.skipNewlines();
    if (!this.at('indent')) this.errorAt(this.peek(), `Expected an indented block after '${what}:'`, 'parse/expected-block');
    return this.parseBlock();
  }

  private parseStatement(): Stmt {
    const t = this.peek();

    if (t.type === 'keyword') {
      switch (t.value) {
        case 'return': {
          this.next();
          const value = this.atLineEnd() ? null : this.parseValueList();
          this.endLine("after 'return'");
          return { kind: 'return', value, loc: span(tokLoc(t), this.lastLoc()) };
        }
        case 'if':
          return this.parseIf();
        case 'while': {
          this.next();
          const condition = this.parseExpression();
          this.expect('colon', `Expected ':' after the while condition, but found ${describe(this.peek())}`, 'parse/expected-colon');
          const body = this.parseIndentedBlock('while');
          return { kind: 'while', condition, body, loc: span(tokLoc(t), this.lastLoc()) };
        }
        case 'for': {
          this.next();
          const v = this.expect('identifier', `Expected a loop variable name after 'for', but found ${describe(this.peek())}`, 'parse/expected-name');
          if (!this.atKeyword('in')) this.errorAt(this.peek(), `Expected 'in' after 'for ${v.value}', but found ${describe(this.peek())}`, 'parse/expected-in');
          this.next();
          const iterable = this.parseExpression();
          this.expect('colon', `Expected ':' after 'for ${v.value} in …', but found ${describe(this.peek())}`, 'parse/expected-colon');
          const body = this.parseIndentedBlock('for');
          return { kind: 'for', varName: v.value as string, iterable, body, loc: span(tokLoc(t), this.lastLoc()) };
        }
        case 'else':
          this.errorAt(t, "'else' without a matching 'if'", 'parse/unexpected-else');
      }
    }

    // nested function definition: name(params):
    if (t.type === 'identifier' && this.peek(1).type === 'lparen' && this.isFunctionDefAhead()) {
      this.next();
      const fn = this.parseFunctionDef(t);
      return { kind: 'function_def', fn, loc: fn.loc };
    }

    // name: value  /  name: + block  /  a.b.c: + block
    if (isName(t)) {
      let k = 0;
      while (this.peek(k + 1).type === 'dot' && (this.peek(k + 2).type === 'identifier' || this.peek(k + 2).type === 'keyword')) k += 2;
      if (this.peek(k + 1).type === 'colon') return this.parseAttributeOrModify();
    }

    // assignment or expression statement
    const expr = this.parseExpression();
    if (this.at('assign')) {
      if (expr.kind !== 'var' && expr.kind !== 'member' && expr.kind !== 'index') {
        throw new ViError("Can't assign to this. The left side of '=' must be a name, a field (a.b) or an item (a[i]).", expr.loc, 'parse/invalid-assignment');
      }
      this.next();
      const value = this.parseValueList();
      this.endLine('after the assignment');
      return { kind: 'assign', target: expr, value, loc: span(expr.loc, value.loc) };
    }
    this.endLine('after the statement');
    return { kind: 'expr', expr, loc: expr.loc };
  }

  /** Is `name( … )` followed by ':'? (Brackets are balanced: the lexer checks.) */
  private isFunctionDefAhead(): boolean {
    let depth = 0;
    for (let i = this.pos + 1; i < this.tokens.length; i++) {
      const type = this.tokens[i].type;
      if (type === 'lparen') depth++;
      else if (type === 'rparen' && --depth === 0) return this.tokens[i + 1]?.type === 'colon';
      else if (type === 'eof') return false;
    }
    return false;
  }

  private parseIf(): Stmt {
    const ifTok = this.next();
    const condition = this.parseExpression();
    this.expect('colon', `Expected ':' after the if condition, but found ${describe(this.peek())}`, 'parse/expected-colon');
    const thenBody = this.parseIndentedBlock('if');
    let elseBody: Stmt[] = [];
    if (this.atKeyword('else')) {
      this.next();
      if (this.atKeyword('if')) {
        elseBody = [this.parseIf()];
      } else {
        this.expect('colon', `Expected ':' after 'else', but found ${describe(this.peek())}`, 'parse/expected-colon');
        elseBody = this.parseIndentedBlock('else');
      }
    }
    return { kind: 'if', condition, thenBody, elseBody, loc: span(tokLoc(ifTok), this.lastLoc()) };
  }

  private parseAttributeOrModify(): Stmt {
    const first = this.next();
    let target: Expr = { kind: 'var', name: first.value as string, loc: tokLoc(first) };
    while (this.at('dot')) {
      this.next();
      const f = this.next();
      target = { kind: 'member', object: target, field: f.value as string, loc: span(target.loc, tokLoc(f)) };
    }
    const colon = this.next();
    const text = this.pathText(target);

    if (this.atLineEnd()) {
      let k = 0;
      while (this.peek(k).type === 'newline') k++;
      if (this.peek(k).type !== 'indent') {
        throw new ViError(`Missing value after '${text}:'`, span(target.loc, tokLoc(colon)), 'parse/missing-value');
      }
      this.skipNewlines();
      const attributes = this.parseModifyBlock(text);
      return { kind: 'modify_container', target, attributes, loc: span(target.loc, this.lastLoc()) };
    }

    if (target.kind !== 'var') {
      throw new ViError(
        `To change attributes of '${text}', put them on indented lines below '${text}:'.`,
        span(target.loc, tokLoc(colon)),
        'parse/expected-block',
      );
    }
    const value = this.parseValueList();
    this.endLine(`after the value of '${text}'`);
    const attribute: Attribute = { name: target.name, value, loc: span(target.loc, value.loc), nameLoc: target.loc };
    return { kind: 'attribute', attribute, loc: attribute.loc };
  }

  /** Indented `name: value` lines of a container change. */
  private parseModifyBlock(target: string): Attribute[] {
    const attributes: Attribute[] = [];
    this.next(); // indent
    while (!this.at('dedent') && !this.at('eof')) {
      if (this.at('newline')) {
        this.next();
        continue;
      }
      const t = this.peek();
      if (!isName(t)) {
        this.errorAt(t, `Expected an attribute like 'color: blue' to change on '${target}', but found ${describe(t)}`, 'parse/expected-attribute');
      }
      this.next();
      this.expect('colon', `Expected ':' after attribute name '${t.value}'`, 'parse/expected-colon');
      if (this.atLineEnd()) {
        throw new ViError(`Missing value after '${t.value}:'`, span(tokLoc(t), this.lastLoc()), 'parse/missing-value');
      }
      const value = this.parseValueList();
      addAttribute(attributes, { name: t.value as string, value, loc: span(tokLoc(t), value.loc), nameLoc: tokLoc(t) });
      this.endLine(`after the value of '${t.value}'`);
    }
    if (this.at('dedent')) this.next();
    return attributes;
  }

  private pathText(e: Expr): string {
    return e.kind === 'member' ? `${this.pathText(e.object)}.${e.field}` : e.kind === 'var' ? e.name : '?';
  }
}
