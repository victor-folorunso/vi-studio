/**
 * Vi lexer: source text → Token[].
 *
 * A single linear pass over the source:
 *  - Python-style layout: INDENT / DEDENT / NEWLINE. Blank and comment-only
 *    lines produce nothing.
 *  - Inside ( ) [ ] { } no layout tokens are produced (like Python's implicit
 *    line joining), so lists, objects and calls may span lines freely.
 *  - `<# … #>` comments (single or multi-line) and `# …` line comments are skipped; line/col stay exact.
 *  - `@cat.png` → a `path` token with value 'assets/cat.png'.
 *  - Every token has 1-based line/col and an exclusive end.
 *  - Strings may span lines when the continuation lines are indented further
 *    than the line the string starts on. Their raw text is kept in `Token.raw`
 *    for the parser's `{expr}` handling.
 */
import { VI_KEYWORDS, type Token, type TokenType } from './token';
import { ViError } from './diagnostics';
import { decodeString } from './parse/strings';

export function tokenize(source: string): Token[] {
  return new Lexer(source, 1, 1, false).run();
}

/**
 * Tokenizes an expression fragment (a `{…}` placeholder inside a string) that
 * starts at the given source position. No layout tokens; ends with eof.
 */
export function tokenizeFragment(source: string, line: number, col: number): Token[] {
  return new Lexer(source, line, col, true).run();
}

const SINGLE: Record<string, TokenType> = {
  '=': 'assign',
  '+': 'plus',
  '-': 'minus',
  '*': 'multiply',
  '/': 'divide',
  '>': 'gt',
  '<': 'lt',
  ':': 'colon',
  ',': 'comma',
  '.': 'dot',
  '(': 'lparen',
  ')': 'rparen',
  '[': 'lbracket',
  ']': 'rbracket',
  '{': 'lbrace',
  '}': 'rbrace',
};

const DOUBLE: Record<string, TokenType> = { '>=': 'gte', '<=': 'lte', '==': 'eq', '!=': 'neq' };

const CLOSER: Record<string, string> = { '(': ')', '[': ']', '{': '}' };

/** Token types after which `-5` means "minus 5" rather than "negative 5". */
const VALUE_END: ReadonlySet<TokenType> = new Set<TokenType>([
  'number',
  'string',
  'path',
  'identifier',
  'rparen',
  'rbracket',
  'rbrace',
]);

const isDigit = (c: number): boolean => c >= 48 && c <= 57;
const isIdentStart = (c: number): boolean => (c >= 65 && c <= 90) || (c >= 97 && c <= 122) || c === 95;
const isIdentPart = (c: number): boolean => isIdentStart(c) || isDigit(c);
// letters, digits, _ - . /
const isPathChar = (c: number): boolean => isIdentPart(c) || c === 45 || c === 46 || c === 47;

class Lexer {
  private pos = 0;
  private line: number;
  private col: number;
  private readonly tokens: Token[] = [];
  private readonly indents: number[] = [0];
  /** Open bracket tokens, innermost last. */
  private readonly brackets: Token[] = [];
  /** The current logical line has produced at least one token. */
  private lineHasTokens = false;

  constructor(
    private readonly src: string,
    line: number,
    col: number,
    private readonly fragment: boolean,
  ) {
    this.line = line;
    this.col = col;
  }

  run(): Token[] {
    const src = this.src;
    const n = src.length;
    while (this.pos < n) {
      const c = src.charCodeAt(this.pos);
      if (c === 10) {
        this.newline();
        continue;
      }
      if (c === 32 || c === 9 || c === 13 || c === 12 || c === 0xfeff) {
        this.pos++;
        this.col++;
        continue;
      }
      if (c === 60 && src.charCodeAt(this.pos + 1) === 35) {
        this.comment();
        continue;
      }
      if (c === 35) {
        // `# note` runs to the end of the line
        while (this.pos < n && src.charCodeAt(this.pos) !== 10) {
          this.pos++;
          this.col++;
        }
        continue;
      }
      if (!this.fragment && this.brackets.length === 0 && !this.lineHasTokens) this.indentation();
      this.lineHasTokens = true;
      this.token(c);
    }

    if (this.brackets.length > 0) {
      const open = this.brackets[this.brackets.length - 1];
      throw new ViError(
        `'${open.value}' is never closed. Add a matching '${CLOSER[open.value as string]}'.`,
        loc(open),
        'lex/unclosed-bracket',
      );
    }
    const { line, col } = this;
    if (!this.fragment) {
      if (this.lineHasTokens) this.push('newline', null, line, col, line, col);
      while (this.indents.length > 1) {
        this.indents.pop();
        this.push('dedent', null, line, col, line, col);
      }
    }
    this.push('eof', null, line, col, line, col);
    return this.tokens;
  }

  // ── Layout ─────────────────────────────────────────────

  private newline(): void {
    if (!this.fragment && this.brackets.length === 0 && this.lineHasTokens) {
      this.push('newline', null, this.line, this.col, this.line, this.col + 1);
      this.lineHasTokens = false;
    }
    this.pos++;
    this.line++;
    this.col = 1;
  }

  /** Called at the first token of a logical line: emits INDENT / DEDENTs. */
  private indentation(): void {
    const indent = this.col - 1;
    const { line, col } = this;
    const top = this.indents[this.indents.length - 1];
    if (indent > top) {
      this.indents.push(indent);
      this.push('indent', null, line, 1, line, col);
    } else if (indent < top) {
      while (this.indents[this.indents.length - 1] > indent) {
        this.indents.pop();
        this.push('dedent', null, line, col, line, col);
      }
      const outer = this.indents[this.indents.length - 1];
      if (outer !== indent) {
        throw new ViError(
          `This line is indented by ${indent}, which doesn't line up with any enclosing block (expected ${outer}${top !== outer ? ` or ${top}` : ''}).`,
          { line, col: 1, endLine: line, endCol: col },
          'lex/bad-indent',
        );
      }
    }
  }

  private comment(): void {
    const startLine = this.line;
    const startCol = this.col;
    const src = this.src;
    this.pos += 2;
    this.col += 2;
    while (this.pos < src.length) {
      const c = src.charCodeAt(this.pos);
      if (c === 35 && src.charCodeAt(this.pos + 1) === 62) {
        this.pos += 2;
        this.col += 2;
        return;
      }
      if (c === 10) {
        this.newline();
      } else {
        this.pos++;
        this.col++;
      }
    }
    throw new ViError(
      "This comment is never closed. End it with '#>'.",
      { line: startLine, col: startCol, endLine: startLine, endCol: startCol + 2 },
      'lex/unterminated-comment',
    );
  }

  // ── Tokens ─────────────────────────────────────────────

  private token(c: number): void {
    const src = this.src;
    const next = src.charCodeAt(this.pos + 1);

    if (isDigit(c) || (c === 45 && isDigit(next) && !this.prevIsValue())) return this.number();
    if (c === 34 || c === 39) return this.string(c);
    if (isIdentStart(c)) return this.identifier();
    if (c === 64) return this.asset();

    const { line, col } = this;
    const two = src.substr(this.pos, 2);
    const dbl = DOUBLE[two];
    if (dbl) {
      this.pos += 2;
      this.col += 2;
      this.push(dbl, two, line, col, line, col + 2);
      return;
    }

    const ch = src[this.pos];
    const single = SINGLE[ch];
    if (ch === '!') {
      throw new ViError("Write 'not' instead of '!', e.g. not done", { line, col, endLine: line, endCol: col + 1 }, 'lex/unexpected-char');
    }
    if (!single) {
      throw new ViError(`Unexpected character '${ch}'.`, { line, col, endLine: line, endCol: col + 1 }, 'lex/unexpected-char');
    }
    this.pos++;
    this.col++;
    const tok = this.push(single, ch, line, col, line, col + 1);
    if (ch === '(' || ch === '[' || ch === '{') {
      this.brackets.push(tok);
    } else if (ch === ')' || ch === ']' || ch === '}') {
      const open = this.brackets.pop();
      if (!open) {
        throw new ViError(`Unexpected '${ch}': there is no matching opening bracket.`, loc(tok), 'lex/unmatched-bracket');
      }
      const want = CLOSER[open.value as string];
      if (want !== ch) {
        throw new ViError(
          `Expected '${want}' to close '${open.value}' from line ${open.line}, but found '${ch}'.`,
          loc(tok),
          'lex/mismatched-bracket',
        );
      }
    }
  }

  private prevIsValue(): boolean {
    const t = this.tokens[this.tokens.length - 1];
    if (!t) return false;
    return VALUE_END.has(t.type) || (t.type === 'keyword' && (t.value === 'true' || t.value === 'false' || t.value === 'empty'));
  }

  private number(): void {
    const src = this.src;
    const start = this.pos;
    const { line, col } = this;
    let i = this.pos;
    if (src.charCodeAt(i) === 45) i++;
    while (i < src.length && isDigit(src.charCodeAt(i))) i++;
    if (src.charCodeAt(i) === 46 && isDigit(src.charCodeAt(i + 1))) {
      i++;
      while (i < src.length && isDigit(src.charCodeAt(i))) i++;
    }
    const raw = src.slice(start, i);
    this.col += i - start;
    this.pos = i;
    this.push('number', Number(raw), line, col, line, this.col);
  }

  private identifier(): void {
    const src = this.src;
    const start = this.pos;
    const { line, col } = this;
    let i = this.pos + 1;
    while (i < src.length && isIdentPart(src.charCodeAt(i))) i++;
    const word = src.slice(start, i);
    this.col += i - start;
    this.pos = i;
    this.push(VI_KEYWORDS.has(word) ? 'keyword' : 'identifier', word, line, col, line, this.col);
  }

  /** `@cat.png`, `@sounds/jump.mp3` → a path token 'assets/…'. */
  private asset(): void {
    const src = this.src;
    const { line, col } = this;
    let i = this.pos + 1;
    while (i < src.length && isPathChar(src.charCodeAt(i))) i++;
    const text = src.slice(this.pos + 1, i);
    this.col += i - this.pos;
    this.pos = i;
    const rest = text.split(/[\\/]+/).filter((s) => s.length > 0).join('/');
    if (!rest) {
      throw new ViError("Expected a file name after '@', like @logo.png", { line, col, endLine: line, endCol: this.col }, 'lex/bad-path');
    }
    this.push('path', rest.startsWith('assets/') ? rest : 'assets/' + rest, line, col, line, this.col);
  }

  private string(quote: number): void {
    const src = this.src;
    const n = src.length;
    const { line, col } = this;
    const q = String.fromCharCode(quote);
    const openPos = this.pos;
    const unterminated = (): never => {
      let end = src.indexOf('\n', openPos);
      if (end < 0) end = n;
      const lineStart = src.lastIndexOf('\n', openPos - 1) + 1;
      // end column of the string's first line (strip a trailing \r)
      let endCol = end - lineStart + 1;
      if (src.charCodeAt(end - 1) === 13) endCol--;
      throw new ViError(
        `This string is missing its closing ${q}.`,
        { line, col, endLine: line, endCol: Math.max(endCol, col + 1) },
        'lex/unterminated-string',
      );
    };
    const lineIndent = this.fragment ? -1 : this.physicalIndent(this.pos);
    this.pos++;
    this.col++;
    const rawStart = this.pos;
    for (;;) {
      if (this.pos >= n) unterminated();
      let c = src.charCodeAt(this.pos);
      if (c === quote) break;
      if (c === 92 && this.pos + 1 < n) {
        this.pos++;
        this.col++;
        c = src.charCodeAt(this.pos);
      }
      if (c === 10) {
        if (!this.fragment) {
          // Continue only onto a line indented deeper than the opening line.
          let k = this.pos + 1;
          while (k < n && (src.charCodeAt(k) === 32 || src.charCodeAt(k) === 9)) k++;
          const blank = k >= n || src.charCodeAt(k) === 10 || src.charCodeAt(k) === 13;
          if (!blank && k - (this.pos + 1) <= lineIndent) unterminated();
        }
        this.pos++;
        this.line++;
        this.col = 1;
        continue;
      }
      this.pos++;
      this.col++;
    }
    const raw = src.slice(rawStart, this.pos);
    this.pos++;
    this.col++;
    const tok = this.push('string', decodeString(raw), line, col, this.line, this.col);
    tok.raw = raw;
  }

  /** Number of leading spaces/tabs on the physical line containing `pos`. */
  private physicalIndent(pos: number): number {
    const src = this.src;
    let i = src.lastIndexOf('\n', pos - 1) + 1;
    const start = i;
    while (i < pos && (src.charCodeAt(i) === 32 || src.charCodeAt(i) === 9)) i++;
    return i - start;
  }

  private push(type: TokenType, value: string | number | null, line: number, col: number, endLine: number, endCol: number): Token {
    const tok: Token = { type, value, line, col, endLine, endCol };
    this.tokens.push(tok);
    return tok;
  }
}

function loc(t: Token) {
  return { line: t.line, col: t.col, endLine: t.endLine, endCol: t.endCol };
}
