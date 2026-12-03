import { describe, expect, it } from 'vitest';
import * as S from '../../src/service';
import type { DocState } from '../../src/service/document';
import { scan } from '../../src/service/scan';
import { fixture } from './helpers';

const state = (d: S.ViDocument) => d.internal as DocState;

describe('createDocument', () => {
  it('parses the fixtures', () => {
    for (const f of ['counter.vi', 'todo.vi', 'tictactoe.vi']) {
      const doc = S.createDocument(fixture(f));
      expect(doc.program).not.toBeNull();
      expect(doc.diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
    }
  });

  it('reports codegen diagnostics', () => {
    const doc = S.createDocument('main a:\n  colr: red\n');
    expect(doc.diagnostics.map((d) => d.code)).toContain('codegen/unknown-attribute');
  });

  it('keeps a recovered program when a line is broken', () => {
    const doc = S.createDocument('x = 1\nmain a:\n  colo\n  size: 5, auto\nb:\n  size: auto, 3\n');
    expect(doc.program).toBeNull();
    expect(doc.diagnostics[0].code).toBe('parse/expected-colon');
    const st = state(doc);
    expect(st.parsed).toBe(false);
    expect(st.program.containers.map((c) => c.name)).toEqual(['a', 'b']);
    expect(st.program.containers[0].attributes.map((a) => a.name)).toEqual(['size']);
    expect(st.blanked.has(3)).toBe(true);
  });

  it('recovers from an unclosed bracket and an unclosed string', () => {
    const doc = S.createDocument('main a:\n  children: [b, \n  size: 5, auto\nb:\n  text: "hi\n');
    const st = state(doc);
    expect(st.program.containers.map((c) => c.name)).toEqual(['a', 'b']);
  });

  it('recovers a broken header by dropping its block', () => {
    const doc = S.createDocument('main a:\n  size: 1, auto\nbroken(:\n  x = 1\nc:\n  size: 2, auto\n');
    expect(state(doc).program.containers.map((c) => c.name)).toEqual(['a', 'c']);
  });

  it('keeps a loop body alive when its only line is broken', () => {
    const doc = S.createDocument('items = [1]\nf():\n  for t in items:\n    t.\n');
    const fn = state(doc).program.functions[0];
    expect(fn.body[0].kind).toBe('for');
  });

  it('never throws on garbage', () => {
    for (const src of ['', '\n\n', ':::', '<# open', '"', '((((', 'main', 'a:\n\t  b: [', '\\', 'x = {', 'f(:\n  ']) {
      expect(() => S.createDocument(src)).not.toThrow();
      const d = S.createDocument(src);
      expect(() => S.getCompletions(d, { line: 1, col: 1 })).not.toThrow();
      expect(() => S.getSemanticTokens(d)).not.toThrow();
      expect(() => S.format(d)).not.toThrow();
      expect(() => S.getFoldingRanges(d)).not.toThrow();
    }
  });

  it('handles CRLF sources', () => {
    const doc = S.createDocument('main a:\r\n  color: red\r\n');
    expect(doc.program?.containers[0].attributes[0].name).toBe('color');
    expect(S.getColors(doc)).toHaveLength(1);
  });
});

describe('tolerant scanner', () => {
  it('ends an unclosed string at the end of its line', () => {
    const s = scan('a:\n  text: "hi\n  size: 3, auto\n');
    const str = s.tokens.find((t) => t.type === 'string')!;
    expect(str.open).toBe(true);
    expect(str.endLine).toBe(2);
    expect(s.tokens.some((t) => t.text === 'size' && t.line === 3)).toBe(true);
  });

  it('continues a string onto deeper-indented lines', () => {
    const s = scan('a:\n  text: "one\n    two"\n  size: 3, auto\n');
    const str = s.tokens.find((t) => t.type === 'string')!;
    expect(str.open).toBeFalsy();
    expect(str.endLine).toBe(3);
    expect(s.info[3].inString).toBe(true);
  });

  it('drops an unclosed bracket at a dedent', () => {
    const s = scan('a:\n  children: [b,\n  size: 3, auto\n');
    expect(s.info[3].inBracket).toBe(false);
    expect(s.info[3].logicalStart).toBe(3);
  });

  it('tracks multi-line brackets and comments', () => {
    const s = scan('items = [\n  1,\n  2\n]\n<# a\n  b #>\nx = 1\n');
    expect(s.info[2].inBracket).toBe(true);
    expect(s.info[4].logicalStart).toBe(1);
    expect(s.info[6].inComment).toBe(true);
    expect(s.info[7].inComment).toBe(false);
  });
});
