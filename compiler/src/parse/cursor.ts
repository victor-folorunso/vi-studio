/** Token cursor with error helpers, shared by the expression and statement parsers. */
import type { Token, TokenType } from '../token';
import type { Loc } from '../ast';
import { ViError } from '../diagnostics';

export function tokLoc(t: Token): Loc {
  return { line: t.line, col: t.col, endLine: t.endLine, endCol: t.endCol };
}

/** Range from the start of `a` to the end of `b`. */
export function span(a: Loc, b: Loc): Loc {
  return { line: a.line, col: a.col, endLine: b.endLine, endCol: b.endCol };
}

const LAYOUT: ReadonlySet<TokenType> = new Set<TokenType>(['newline', 'indent', 'dedent', 'eof']);

/** Keywords that may also be used as a name (attribute, kvpair key, value). */
export const NAME_KEYWORDS: ReadonlySet<string> = new Set(['event_listeners', 'all', 'range']);

/** True for an identifier, or a keyword usable as a name (`event_listeners: […]`). */
export function isName(t: Token): boolean {
  return t.type === 'identifier' || (t.type === 'keyword' && NAME_KEYWORDS.has(t.value as string));
}

function short(s: string): string {
  return s.length > 30 ? s.slice(0, 27) + '...' : s;
}

/** Human description of a token for error messages. */
export function describe(t: Token): string {
  switch (t.type) {
    case 'newline':
      return 'the end of the line';
    case 'indent':
      return 'an indented line';
    case 'dedent':
      return 'the end of the block';
    case 'eof':
      return 'the end of the file';
    case 'string':
      return `the string "${short(String(t.value))}"`;
    case 'number':
      return `the number ${t.value}`;
    case 'path':
      return `the path '${t.value}'`;
    case 'keyword':
      return `the keyword '${t.value}'`;
    default:
      return `'${t.value}'`;
  }
}

export class Cursor {
  protected pos = 0;
  protected readonly tokens: Token[];
  /** Last consumed token that is not newline/indent/dedent/eof. */
  protected last: Token;

  constructor(tokens: Token[]) {
    const lastTok = tokens[tokens.length - 1];
    if (!lastTok || lastTok.type !== 'eof') {
      const line = lastTok ? lastTok.endLine : 1;
      const col = lastTok ? lastTok.endCol : 1;
      tokens = [...tokens, { type: 'eof', value: null, line, col, endLine: line, endCol: col }];
    }
    this.tokens = tokens;
    const first = tokens[0];
    this.last = { type: 'newline', value: null, line: first.line, col: first.col, endLine: first.line, endCol: first.col };
  }

  protected peek(offset = 0): Token {
    const i = this.pos + offset;
    return i < this.tokens.length ? this.tokens[i] : this.tokens[this.tokens.length - 1];
  }

  protected at(type: TokenType): boolean {
    return this.tokens[this.pos].type === type;
  }

  protected atKeyword(word: string): boolean {
    const t = this.tokens[this.pos];
    return t.type === 'keyword' && t.value === word;
  }

  /** True at newline, dedent or eof: the current line is over. */
  protected atLineEnd(): boolean {
    const type = this.tokens[this.pos].type;
    return type === 'newline' || type === 'dedent' || type === 'eof';
  }

  protected next(): Token {
    const t = this.tokens[this.pos];
    if (t.type !== 'eof') this.pos++;
    if (!LAYOUT.has(t.type)) this.last = t;
    return t;
  }

  protected skipNewlines(): void {
    while (this.tokens[this.pos].type === 'newline') this.pos++;
  }

  protected expect(type: TokenType, message: string, code = 'parse/unexpected-token'): Token {
    if (this.peek().type !== type) this.errorAt(this.peek(), message, code);
    return this.next();
  }

  /** Where to underline a problem at `t`: layout tokens point just past the previous token. */
  protected errorLoc(t: Token): Loc {
    if (t.type === 'newline' || t.type === 'dedent' || t.type === 'eof') {
      const l = this.last;
      return { line: l.endLine, col: l.endCol, endLine: l.endLine, endCol: l.endCol + 1 };
    }
    return tokLoc(t);
  }

  protected errorAt(t: Token, message: string, code = 'parse/unexpected-token'): never {
    throw new ViError(message, this.errorLoc(t), code);
  }

  /** Loc of the last consumed real token. */
  protected lastLoc(): Loc {
    return tokLoc(this.last);
  }
}
