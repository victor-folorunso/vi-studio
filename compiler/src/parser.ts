/**
 * Vi parser: Token[] → Program.
 *
 * Top level, container bodies and statements:
 *  - `name: value` inside a function → AttributeStmt; `name:` / `a.b.c:` + block → ModifyContainerStmt
 *  - nested `child:` blocks in containers, `config:` with nested blocks
 *  - `children:`, `on_…:`, `on_swipe:` and `on_hit:` blocks
 *  - `else if`, optional parentheses around conditions
 *  - duplicate attribute → keep the last; duplicate top-level name → error
 * Expressions live in parse/expressions.ts.
 */
import type { Token } from './token';
import type { Attribute, ContainerDef, Expr, FunctionDef, ImportDef, Loc, Program, Stmt } from './ast';
import { ViError } from './diagnostics';
import { describe, isName, span, tokLoc } from './parse/cursor';
import { addAttribute, ExprParser, makeContainer } from './parse/expressions';

/** Spacing attributes that take side words (`space_inside: 16, top 32`). */
const SIDE_ATTRS = new Set(['space_inside', 'space_around']);
const SIDES = new Set(['top', 'bottom', 'left', 'right']);
/** Attributes whose words may be written without commas (`place: bottom right`). */
const WORD_ATTRS = new Set(['arrange', 'place', 'text_style', 'image', 'move']);
/** Words before a variable that say where it is kept. */
const KEEP_WORDS = new Set(['saved', 'secret', 'cloud']);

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
  /** Statements produced ahead of the one being parsed (on_swipe gives one per direction). */
  private readonly extraStmts: Stmt[] = [];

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
      } else if (t.type === 'identifier' && KEEP_WORDS.has(t.value as string) && this.peek(1).type === 'identifier') {
        this.parseKeptVariable(program);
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

  /** `saved best = 0`, `secret token = empty`, `cloud tasks = []`, `cloud tasks from todo_items = []`. */
  private parseKeptVariable(program: Program): void {
    const kw = this.next();
    const keep = kw.value as 'saved' | 'secret' | 'cloud';
    const nameTok = this.next();
    const name = nameTok.value as string;
    const nameLoc = tokLoc(nameTok);
    let table: string | undefined;
    if (this.atKeyword('from')) {
      this.next();
      const tt = this.peek();
      if (keep !== 'cloud') this.errorAt(tt, `'from' names a table, so it only goes with 'cloud' variables`, 'parse/unexpected-token');
      if (tt.type === 'identifier') table = this.next().value as string;
      else if (tt.type === 'string') table = this.next().value as string;
      else this.errorAt(tt, `Expected a table name after 'from', but found ${describe(tt)}`, 'parse/expected-name');
    }
    if (!this.at('assign')) {
      this.errorAt(this.peek(), `Expected '=' and a starting value: ${keep} ${name} = …`, 'parse/expected-assign');
    }
    this.next();
    const value = this.parseValueList();
    this.endLine(`after the value of '${name}'`);
    const prev = this.variableNames.get(name);
    if (prev) throw new ViError(`Variable '${name}' is already defined on line ${prev.line}.`, nameLoc, 'parse/duplicate-variable');
    this.variableNames.set(name, nameLoc);
    const v: Program['variables'][number] = { name, value, loc: span(tokLoc(kw), value.loc), nameLoc, keep };
    if (table) v.table = table;
    program.variables.push(v);
  }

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
      } else if (name === 'themes') {
        if (program.themes) throw new ViError(`'themes' is already defined on line ${program.themes.nameLoc.line}.`, nameLoc, 'parse/duplicate-config');
        program.themes = def;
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
        const special = this.parseBlockAttribute(t);
        if (special) {
          for (const a of special) addAttribute(body.attributes, a, body.duplicates);
          continue;
        }
        const nested = this.parseContainerBlock(attrName);
        body.children.push(this.containerDef(attrName, nested, span(tokLoc(t), this.lastLoc()), tokLoc(t)));
        continue;
      }
      const value = this.parseAttributeValue(attrName);
      addAttribute(body.attributes, { name: attrName, value, loc: span(tokLoc(t), value.loc), nameLoc: tokLoc(t) }, body.duplicates);
      this.endLine(`after the value of '${attrName}'`);
    }
    if (this.at('dedent')) this.next();
    return body;
  }

  /**
   * `children:`, `on_…:`, `on_swipe:` and `on_hit:` followed by an indented block (the
   * current token is the newline after the ':'). Returns null for other names (a nested container).
   */
  private parseBlockAttribute(nameTok: Token): Attribute[] | null {
    const name = nameTok.value as string;
    const attr = (n: string, value: Expr): Attribute => ({ name: n, value, loc: span(tokLoc(nameTok), value.loc), nameLoc: tokLoc(nameTok) });
    if (name === 'children') return [attr(name, this.parseChildrenBlock(nameTok))];
    if (name === 'on_swipe') return this.parseSwipeBlock();
    if (name === 'on_key') return [attr(name, this.parseKeyBlock(nameTok))];
    if (name === 'on_hit') return [{ ...attr('on_collide', this.parseHitBlock(nameTok)), written: 'on_hit' }];
    if (name.startsWith('on_')) return [attr(name, this.parseActionBlock(nameTok))];
    return null;
  }

  /**
   * The children of a container, one per line:
   *     children:
   *       title:            <- a new container defined here
   *         text: "Hi"
   *       footer            <- a container defined elsewhere
   *       card(3)           <- a container that takes values
   */
  private parseChildrenBlock(nameTok: Token): Expr {
    this.skipNewlines();
    this.next(); // indent
    const elements: Expr[] = [];
    while (!this.at('dedent') && !this.at('eof')) {
      if (this.at('newline')) {
        this.next();
        continue;
      }
      const t = this.peek();
      if (isName(t) && this.peek(1).type === 'colon') {
        this.next();
        this.next();
        if (!this.atLineEnd()) {
          this.errorAt(this.peek(), `A child is written as '${t.value}:' with its attributes on the indented lines below`, 'parse/unexpected-token');
        }
        const body = this.parseContainerBlock(t.value as string);
        const container = this.containerDef(t.value as string, body, span(tokLoc(t), this.lastLoc()), tokLoc(t));
        elements.push({ kind: 'inline_container', container, loc: container.loc });
        continue;
      }
      if (t.type === 'lbracket') this.errorAt(t, 'Children go one per line, without brackets', 'parse/children-inline');
      elements.push(this.parseExpression());
      this.endLine('after the child (one child per line)');
    }
    if (this.at('dedent')) this.next();
    const loc = elements.length ? span(elements[0].loc, elements[elements.length - 1].loc) : tokLoc(nameTok);
    return { kind: 'array', elements, loc };
  }

  /** `on_tap:` + indented statements. The current token is the newline after ':'. */
  private parseActionBlock(nameTok: Token): Expr {
    this.skipNewlines();
    const body = this.parseBlock();
    const loc = body.length ? span(body[0].loc, body[body.length - 1].loc) : tokLoc(nameTok);
    return { kind: 'action', body, loc };
  }

  /** The value of `name: …` on the same line. */
  private parseAttributeValue(name: string): Expr {
    if (name === 'children') {
      this.errorAt(this.peek(), "Children go one per line on the indented lines below 'children:'", 'parse/children-inline');
    }
    if (name.startsWith('on_')) return this.parseInlineAction();
    if (SIDE_ATTRS.has(name)) return this.parseSides();
    if (WORD_ATTRS.has(name)) return this.parseWords();
    return this.parseValueList();
  }

  /** Words with or without commas: `arrange: column, bottom right`, `place: bottom right`. */
  private parseWords(): Expr {
    const parts: Expr[] = [this.parseExpression()];
    for (;;) {
      if (this.at('comma')) {
        this.next();
        parts.push(this.parseExpression());
      } else if (this.peek().type === 'identifier' && this.peek().line === this.last.endLine) {
        parts.push(this.parseExpression());
      } else if (this.atKeyword('from') && this.peek().line === this.last.endLine) {
        // move: away from player
        const f = this.next();
        parts.push({ kind: 'var', name: 'from', loc: tokLoc(f) });
      } else break;
    }
    if (parts.length === 1) return parts[0]!;
    return { kind: 'array', elements: parts, loc: span(parts[0]!.loc, parts[parts.length - 1]!.loc) };
  }

  /**
   * Spacing with sides: `16`, `16, top 32`, `left right 20, top bottom 8`. A part with side
   * words becomes a pair `"top bottom": 8`; a plain number means every side.
   */
  private parseSides(): Expr {
    const parts: Expr[] = [];
    for (;;) {
      const sides: Token[] = [];
      while (this.peek().type === 'identifier' && SIDES.has(this.peek().value as string) && this.peek(1).type !== 'comma' && !this.atLineEndAt(1)) {
        sides.push(this.next());
      }
      const value = this.parseExpression();
      parts.push(sides.length
        ? { kind: 'kvpair', key: sides.map((s) => s.value).join(' '), value, loc: span(tokLoc(sides[0]!), value.loc) }
        : value);
      if (!this.at('comma')) break;
      this.next();
    }
    if (parts.length === 1 && parts[0]!.kind !== 'kvpair') return parts[0]!;
    return { kind: 'array', elements: parts, loc: span(parts[0]!.loc, parts[parts.length - 1]!.loc) };
  }

  private atLineEndAt(k: number): boolean {
    const t = this.peek(k).type;
    return t === 'newline' || t === 'eof' || t === 'dedent' || t === 'indent';
  }

  /**
   * An event's value on the same line: a call or list of calls (`go_back()`), or one
   * assignment (`count = count + 1`), which becomes an action.
   */
  private parseInlineAction(): Expr {
    const value = this.parseValueList();
    if (!this.at('assign')) return value;
    if (value.kind !== 'var' && value.kind !== 'member' && value.kind !== 'index') {
      throw new ViError("Can't assign to this. The left side of '=' must be a name, a field (a.b) or an item (a[i]).", value.loc, 'parse/invalid-assignment');
    }
    this.next();
    const rhs = this.parseValueList();
    const loc = span(value.loc, rhs.loc);
    return { kind: 'action', body: [{ kind: 'assign', target: value, value: rhs, loc }], loc };
  }

  /** After a ':' that starts an action: the rest of the line, or an indented block. */
  private parseActionAfterColon(nameTok: Token): Expr {
    if (this.atLineEnd()) {
      let k = 0;
      while (this.peek(k).type === 'newline') k++;
      if (this.peek(k).type !== 'indent') throw new ViError(`Missing action after '${nameTok.value}:'`, tokLoc(nameTok), 'parse/missing-value');
      return this.parseActionBlock(nameTok);
    }
    const v = this.parseInlineAction();
    this.endLine('after the action');
    return v;
  }

  /** `on_key:` + lines `space: jump(player)` (one key per line) → [key: action, …]. */
  private parseKeyBlock(nameTok: Token): Expr {
    this.skipNewlines();
    this.next(); // indent
    const elements: Expr[] = [];
    while (!this.at('dedent') && !this.at('eof')) {
      if (this.at('newline')) {
        this.next();
        continue;
      }
      const t = this.peek();
      if (t.value === undefined || t.value === null || this.peek(1).type !== 'colon') {
        this.errorAt(t, `Expected a key and ':' in 'on_key' (e.g. space: jump(player)), but found ${describe(t)}`, 'parse/expected-attribute');
      }
      this.next();
      this.next(); // :
      const value = this.parseActionAfterColon(t);
      elements.push({ kind: 'kvpair', key: String(t.value).toLowerCase(), value, loc: span(tokLoc(t), value.loc) });
    }
    if (this.at('dedent')) this.next();
    const loc = elements.length ? span(elements[0]!.loc, elements[elements.length - 1]!.loc) : tokLoc(nameTok);
    return { kind: 'array', elements, loc };
  }

  /** `on_swipe:` + lines `left: action` (left, right, up, down). */
  private parseSwipeBlock(): Attribute[] {
    this.skipNewlines();
    this.next(); // indent
    const out: Attribute[] = [];
    while (!this.at('dedent') && !this.at('eof')) {
      if (this.at('newline')) {
        this.next();
        continue;
      }
      const t = this.peek();
      const dir = String(t.value);
      if (!isName(t) || !['left', 'right', 'up', 'down'].includes(dir)) {
        this.errorAt(t, `Expected left, right, up or down in 'on_swipe', but found ${describe(t)}`, 'parse/expected-attribute');
      }
      this.next();
      this.expect('colon', `Expected ':' after '${dir}'`, 'parse/expected-colon');
      const value = this.parseActionAfterColon(t);
      out.push({ name: `on_swipe_${dir}`, value, loc: span(tokLoc(t), value.loc), nameLoc: tokLoc(t), written: 'on_swipe' });
    }
    if (this.at('dedent')) this.next();
    return out;
  }

  /** `on_hit:` + lines `ball, wall: action` -> the on_collide rule list. */
  private parseHitBlock(nameTok: Token): Expr {
    this.skipNewlines();
    this.next(); // indent
    const elements: Expr[] = [];
    while (!this.at('dedent') && !this.at('eof')) {
      if (this.at('newline')) {
        this.next();
        continue;
      }
      const a = this.parseExpression();
      this.expect('comma', "Expected ',' between the two containers, like 'ball, wall: bounce()'", 'parse/expected-comma');
      const b = this.parseExpression();
      const colon = this.expect('colon', "Expected ':' after the two containers, like 'ball, wall: bounce()'", 'parse/expected-colon');
      const value = this.parseActionAfterColon(colon);
      const key: Expr = { kind: 'array', elements: [a, b], loc: span(a.loc, b.loc) };
      elements.push({ kind: 'kvpair', key, value, loc: span(a.loc, value.loc) });
    }
    if (this.at('dedent')) this.next();
    const loc = elements.length ? span(elements[0].loc, elements[elements.length - 1].loc) : tokLoc(nameTok);
    return { kind: 'array', elements, loc };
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
      const st = this.parseStatement();
      stmts.push(...this.extraStmts.splice(0), st);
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
      if (target.kind === 'var') {
        const special = this.parseBlockAttribute(first);
        if (special) {
          // on_swipe gives several attributes: all but the last become their own statements
          const stmts = special.map((attribute): Stmt => ({ kind: 'attribute', attribute, loc: attribute.loc }));
          this.extraStmts.push(...stmts.slice(0, -1));
          return stmts[stmts.length - 1];
        }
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
    const value = this.parseAttributeValue(target.name);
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
      const value = this.parseAttributeValue(t.value as string);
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
