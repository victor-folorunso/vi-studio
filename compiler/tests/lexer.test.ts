import { describe, it, expect } from 'vitest';
import { tokenize } from '../src/lexer';
import { ViError } from '../src/diagnostics';
import type { Token } from '../src/token';

const types = (src: string) => tokenize(src).map((t) => t.type);
const vals = (src: string) =>
  tokenize(src)
    .filter((t) => t.value !== null)
    .map((t) => t.value);
const find = (toks: Token[], value: unknown) => toks.find((t) => t.value === value)!;

function lexError(src: string): ViError {
  try {
    tokenize(src);
  } catch (e) {
    if (e instanceof ViError) return e;
    throw e;
  }
  throw new Error('expected a ViError');
}

describe('layout', () => {
  it('emits indent, newline and dedent like Python', () => {
    expect(types('a:\n  b: 1\n  c: 2\nd = 3\n')).toEqual([
      'identifier', 'colon', 'newline',
      'indent', 'identifier', 'colon', 'number', 'newline',
      'identifier', 'colon', 'number', 'newline',
      'dedent', 'identifier', 'assign', 'number', 'newline',
      'eof',
    ]);
  });

  it('closes open blocks at the end of the file', () => {
    expect(types('a:\n  b:\n    c: 1')).toEqual([
      'identifier', 'colon', 'newline',
      'indent', 'identifier', 'colon', 'newline',
      'indent', 'identifier', 'colon', 'number', 'newline',
      'dedent', 'dedent', 'eof',
    ]);
  });

  it('emits several dedents at once', () => {
    const t = types('a:\n  b:\n    c\nd\n');
    expect(t.slice(t.indexOf('dedent'), t.lastIndexOf('dedent') + 1)).toEqual(['dedent', 'dedent']);
  });

  it('skips blank and whitespace-only lines', () => {
    expect(types('a\n\n   \n\t\nb')).toEqual(['identifier', 'newline', 'identifier', 'newline', 'eof']);
  });

  it('suppresses layout tokens inside brackets', () => {
    expect(types('x = [\n  1,\n    2\n]\ny = 1')).toEqual([
      'identifier', 'assign', 'lbracket', 'number', 'comma', 'number', 'rbracket', 'newline',
      'identifier', 'assign', 'number', 'newline', 'eof',
    ]);
  });

  it('handles CRLF line endings', () => {
    expect(types('a:\r\n  b: 1\r\n')).toEqual(['identifier', 'colon', 'newline', 'indent', 'identifier', 'colon', 'number', 'newline', 'dedent', 'eof']);
    const b = find(tokenize('a:\r\n  b: 1\r\n'), 'b');
    expect([b.line, b.col]).toEqual([2, 3]);
  });

  it('rejects a dedent that matches no outer block', () => {
    const e = lexError('a:\n    b\n  c\n');
    expect(e.code).toBe('lex/bad-indent');
    expect(e.loc).toEqual({ line: 3, col: 1, endLine: 3, endCol: 3 });
  });

  it('gives indent and dedent tokens useful locations', () => {
    const toks = tokenize('a:\n  b\nc');
    const indent = toks.find((t) => t.type === 'indent')!;
    const dedent = toks.find((t) => t.type === 'dedent')!;
    expect(indent).toMatchObject({ line: 2, col: 1, endLine: 2, endCol: 3 });
    expect(dedent).toMatchObject({ line: 3, col: 1, endCol: 1 });
  });
});

describe('comments', () => {
  it('removes single-line comments', () => {
    expect(vals('<# hi #>\nx = 1 <# trailing #>\n')).toEqual(['x', '=', 1]);
  });

  it('keeps line numbers after a multi-line comment', () => {
    const toks = tokenize('<#\n  one\n  two\n#>\nx = 1\n  <# a\n b #>\ny = 2');
    expect(find(toks, 'x')).toMatchObject({ line: 5, col: 1 });
    expect(find(toks, 'y')).toMatchObject({ line: 8, col: 1 });
    // comment-only lines produce no tokens at all
    expect(toks.filter((t) => t.type === 'indent')).toHaveLength(0);
  });

  it('a comment line between indented lines does not break the block', () => {
    expect(types('a:\n  b\n<# note #>\n  c\n')).toEqual([
      'identifier', 'colon', 'newline', 'indent', 'identifier', 'newline', 'identifier', 'newline', 'dedent', 'eof',
    ]);
  });

  it('code after a multi-line comment on the same line is kept', () => {
    const toks = tokenize('x = 1 <# start\nend #> y = 2');
    expect(find(toks, 'y')).toMatchObject({ line: 2, col: 8 });
    expect(types('x = 1 <# start\nend #>\ny = 2')).toEqual([
      'identifier', 'assign', 'number', 'newline', 'identifier', 'assign', 'number', 'newline', 'eof',
    ]);
  });

  it('reports an unterminated comment', () => {
    const e = lexError('x = 1\n<# never closed\n');
    expect(e.code).toBe('lex/unterminated-comment');
    expect(e.loc).toEqual({ line: 2, col: 1, endLine: 2, endCol: 3 });
  });

  it('does not treat <# inside a string as a comment', () => {
    expect(vals('x = "a <# b"')).toEqual(['x', '=', 'a <# b']);
  });
});

describe('strings', () => {
  it('reads double and single quoted strings', () => {
    expect(vals(`a = "hi" 'there'`)).toEqual(['a', '=', 'hi', 'there']);
  });

  it('decodes escapes', () => {
    expect(vals(String.raw`s = "a\"b\\c\nd\te\'"`)[2]).toBe('a"b\\c\nd\te\'');
  });

  it('turns {{ and }} into literal braces and keeps placeholders', () => {
    expect(vals('s = "{{x}} {y}"')[2]).toBe('{x} {y}');
  });

  it('gives strings exact locations', () => {
    const s = tokenize('t: "Hi {name}"').find((t) => t.type === 'string')!;
    expect(s).toMatchObject({ line: 1, col: 4, endLine: 1, endCol: 15 });
  });

  it('supports multi-line strings indented further', () => {
    const src = 'a:\n  text: "This text can span\n                 multiple lines"\n  b: 1';
    const toks = tokenize(src);
    const s = toks.find((t) => t.type === 'string')!;
    expect(s.value).toBe('This text can span multiple lines');
    expect(s).toMatchObject({ line: 2, col: 9, endLine: 3, endCol: 33 });
    expect(find(toks, 'b')).toMatchObject({ line: 4, col: 3 });
  });

  it('keeps the raw source text of strings in Token.raw', () => {
    const toks = tokenize(String.raw`s = "a\"b {{x}} {y}" + 1`);
    const str = toks.find((t) => t.type === 'string')!;
    expect(str.raw).toBe(String.raw`a\"b {{x}} {y}`);
    expect(str.value).toBe('a"b {x} {y}');
    expect(toks.filter((t) => t.type !== 'string').every((t) => !('raw' in t))).toBe(true);
    expect(tokenize('a:\n  t: "one\n     two"').find((t) => t.type === 'string')!.raw).toBe('one\n     two');
  });

  it('reports an unterminated string at its opening quote', () => {
    const e = lexError('a:\n  text: "Hello\n  b: 2\n');
    expect(e.code).toBe('lex/unterminated-string');
    expect(e.loc).toEqual({ line: 2, col: 9, endLine: 2, endCol: 15 });
  });

  it('reports an unterminated string at the end of the file', () => {
    expect(lexError('x = "abc').code).toBe('lex/unterminated-string');
  });
});

describe('paths', () => {
  it('reads @ asset paths', () => {
    const p = tokenize('icon: @icon.png').find((t) => t.type === 'path')!;
    expect(p).toMatchObject({ value: 'assets/icon.png', line: 1, col: 7, endLine: 1, endCol: 16 });
  });

  it('reads nested paths', () => {
    expect(vals('a: @textures/wood.jpg')[2]).toBe('assets/textures/wood.jpg');
    expect(vals('a: @my-file_2.png')[2]).toBe('assets/my-file_2.png');
  });

  it('stops at punctuation', () => {
    expect(types('play(@a.mp3, @b.png)')).toEqual(['identifier', 'lparen', 'path', 'comma', 'path', 'rparen', 'newline', 'eof']);
  });

  it('has no backslash paths', () => {
    expect(lexError('a: \\\\x.png').code).toBe('lex/unexpected-char');
  });
});

describe('numbers', () => {
  it('reads integers and decimals', () => {
    expect(vals('x = 12 3.5 0.25')).toEqual(['x', '=', 12, 3.5, 0.25]);
  });

  it('reads negative numbers only where a value cannot precede', () => {
    expect(vals('x = -5')).toEqual(['x', '=', -5]);
    expect(vals('x = a -5')).toEqual(['x', '=', 'a', '-', 5]);
    expect(vals('x = f(-1, 2)')).toEqual(['x', '=', 'f', '(', -1, ',', 2, ')']);
    expect(vals('x = (1)-2')).toEqual(['x', '=', '(', 1, ')', '-', 2]);
  });

  it('does not swallow a member dot', () => {
    expect(types('grid.X1Y0')).toEqual(['identifier', 'dot', 'identifier', 'newline', 'eof']);
    expect(types('a = 1.x')).toEqual(['identifier', 'assign', 'number', 'dot', 'identifier', 'newline', 'eof']);
  });
});

describe('operators and keywords', () => {
  it('reads every operator', () => {
    expect(types('>= <= == != = + - * / > < : , . ( ) [ ] { }').slice(0, -2)).toEqual([
      'gte', 'lte', 'eq', 'neq', 'assign', 'plus', 'minus', 'multiply', 'divide', 'gt', 'lt',
      'colon', 'comma', 'dot', 'lparen', 'rparen', 'lbracket', 'rbracket', 'lbrace', 'rbrace',
    ]);
  });

  it('separates keywords from identifiers', () => {
    const toks = tokenize('main if else for in while return true false and or not to from import all range maine _x x1');
    const kinds = toks.filter((t) => t.value !== null).map((t) => t.type);
    expect(kinds.slice(0, 15).every((k) => k === 'keyword')).toBe(true);
    expect(kinds.slice(15)).toEqual(['identifier', 'identifier', 'identifier', 'identifier', 'identifier']);
  });

  it("explains that '!' is written 'not'", () => {
    expect(lexError('x = !done').message).toContain("Write 'not' instead of '!'");
  });

  it('gives every token 1-based, end-exclusive locations', () => {
    const toks = tokenize('ab:\n  cd >= 10');
    expect(find(toks, 'ab')).toMatchObject({ line: 1, col: 1, endLine: 1, endCol: 3 });
    expect(find(toks, ':')).toMatchObject({ line: 1, col: 3, endCol: 4 });
    expect(find(toks, 'cd')).toMatchObject({ line: 2, col: 3, endCol: 5 });
    expect(find(toks, '>=')).toMatchObject({ line: 2, col: 6, endCol: 8 });
    expect(find(toks, 10)).toMatchObject({ line: 2, col: 9, endCol: 11 });
    expect(toks[toks.length - 1].type).toBe('eof');
  });
});

describe('errors', () => {
  it('reports unexpected characters', () => {
    const e = lexError('a = 1\nb = 2 $ 3');
    expect(e.code).toBe('lex/unexpected-char');
    expect(e.loc).toEqual({ line: 2, col: 7, endLine: 2, endCol: 8 });
  });

  it('reports an unclosed bracket where it was opened', () => {
    const e = lexError('a:\n  children: [x, y\n  b: 1\n');
    expect(e.code).toBe('lex/unclosed-bracket');
    expect(e.loc).toEqual({ line: 2, col: 13, endLine: 2, endCol: 14 });
  });

  it('reports mismatched and unmatched brackets', () => {
    expect(lexError('x = (1]').code).toBe('lex/mismatched-bracket');
    expect(lexError('x = 1)').code).toBe('lex/unmatched-bracket');
  });
});

describe('performance', () => {
  it('lexes a large file quickly', () => {
    const block = 'box:\n  color: blue\n  text: "Count: {count}"\n  children:\n    a\n    b\n    c\n<# comment #>\n';
    const src = block.repeat(5000);
    const t0 = performance.now();
    const toks = tokenize(src);
    expect(toks.length).toBeGreaterThan(5000 * 15);
    expect(performance.now() - t0).toBeLessThan(1000);
  });
});
