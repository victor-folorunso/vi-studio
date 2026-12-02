import { describe, expect, it } from 'vitest';
import * as S from '../../src/service';
import { compile } from '../../src/index';
import { applyEdits, fixture, posOf, textAt } from './helpers';

const whole = { line: 1, col: 1, endLine: 999, endCol: 1 };
function actions(source: string) {
  const doc = S.createDocument(source);
  return { doc, acts: S.getCodeActions(doc, whole, doc.diagnostics) };
}
const errors = (source: string) => compile(source).diagnostics.filter((d) => d.severity === 'error');

describe('code actions', () => {
  it('creates an unknown child container', () => {
    const src = 'main a:\n  children: [header]\nb:\n  width: 1\n';
    const { acts } = actions(src);
    const create = acts.find((a) => a.title === "Create container 'header'")!;
    expect(create.fixes).toEqual(['codegen/unknown-container']);
    const out = applyEdits(src, create.edits);
    expect(out).toBe('main a:\n  children: [header]\n\nheader:\n  width: max\n  height: 10\nb:\n  width: 1\n'.replace('height: 10\nb:', 'height: 10\n\nb:'));
    expect(errors(out)).toEqual([]);
  });

  it('suggests a close container name', () => {
    const { acts } = actions('main a:\n  children: [heder]\nheader:\n  width: 1\n');
    expect(acts[0].title).toBe("Change to 'header'");
  });

  it('creates an unknown function with parameters from the call', () => {
    const src = 'count = 0\nmain a:\n  on_click: save(count, 3)\n';
    const { acts } = actions(src);
    const create = acts.find((a) => a.title === "Create function 'save()'")!;
    expect(create).toBeDefined();
    const out = applyEdits(src, create.edits);
    expect(out).toContain('save(count, arg2):\n  <# TODO #>');
    expect(errors(out)).toEqual([]);
  });

  it('fixes a misspelled attribute (top 3 by edit distance)', () => {
    const src = 'main a:\n  colr: red\n';
    const { acts } = actions(src);
    expect(acts.length).toBeLessThanOrEqual(3);
    expect(acts[0].title).toBe("Change to 'color'");
    expect(acts[0].isPreferred).toBe(true);
    expect(applyEdits(src, acts[0].edits)).toBe('main a:\n  color: red\n');
    const ev = actions('main a:\n  on_clik: f()\nf():\n  x = 1\n').acts;
    expect(ev[0].title).toBe("Change to 'on_click'");
  });

  it('adds or marks a main container', () => {
    const src = 'screen:\n  width: 1\n';
    const { acts } = actions(src);
    const mark = acts.find((a) => a.title.startsWith('Mark'))!;
    expect(applyEdits(src, mark.edits)).toBe('main screen:\n  width: 1\n');
    const add = acts.find((a) => a.title === 'Add main container')!;
    const out = applyEdits(src, add.edits);
    expect(out.startsWith('main main_screen:')).toBe(true);
    expect(errors(out)).toEqual([]);
    const empty = actions('x = 1\n').acts.find((a) => a.title === 'Add main container')!;
    expect(errors(applyEdits('x = 1\n', empty.edits))).toEqual([]);
  });

  it('removes a duplicate attribute', () => {
    const src = 'main a:\n  width: 1\n  color: red\n  width: 2\n';
    const { acts } = actions(src);
    const rm = acts.find((a) => a.title === "Remove duplicate 'width'")!;
    expect(applyEdits(src, rm.edits)).toBe('main a:\n  color: red\n  width: 2\n');
  });

  it("adds a missing ':'", () => {
    const src = 'main a:\n  colo red\n';
    const { acts } = actions(src);
    expect(applyEdits(src, acts[0].edits)).toBe('main a:\n  colo: red\n');
  });

  it('uses the given diagnostics, and filters by range otherwise', () => {
    const doc = S.createDocument('main a:\n  colr: red\n');
    expect(S.getCodeActions(doc, { line: 5, col: 1, endLine: 5, endCol: 1 }, [])).toEqual([]);
    expect(S.getCodeActions(doc, { line: 2, col: 3, endLine: 2, endCol: 3 }, []).length).toBeGreaterThan(0);
  });
});

describe('semantic tokens', () => {
  it('classifies names', () => {
    const src = 'count = 0\nf(p):\n  l = p\n  wait_sec(1)\nmain box:\n  color: red\n  on_click: f(count)\n  children: [nope]\n';
    const toks = S.getSemanticTokens(S.createDocument(src));
    const of = (word: string, nth = 0) => {
      const p = posOf(src, word, nth);
      return toks.find((t) => t.range.line === p.line && t.range.col === p.col);
    };
    expect(of('count')).toMatchObject({ type: 'variable', modifiers: ['declaration'] });
    expect(of('f')!.type).toBe('function');
    expect(of('p', 1)!.type).toBe('parameter');
    expect(of('l')).toMatchObject({ type: 'variable', modifiers: ['local', 'declaration'] });
    expect(of('wait_sec')!.type).toBe('builtin');
    expect(of('box')!.type).toBe('container');
    expect(of('color')!.type).toBe('attribute');
    expect(of('red')!.type).toBe('value');
    expect(of('on_click')!.type).toBe('event');
    expect(of('nope')!.modifiers).toContain('unknown');
    // sorted
    for (let i = 1; i < toks.length; i++) {
      const a = toks[i - 1].range;
      const b = toks[i].range;
      expect(a.line < b.line || (a.line === b.line && a.col < b.col)).toBe(true);
    }
  });

  it('covers broken lines with heuristics', () => {
    const src = 'main box:\n  width: 1\n  color: [red\n  height: 2\n';
    const toks = S.getSemanticTokens(S.createDocument(src));
    expect(toks.find((t) => t.range.line === 3 && t.range.col === 3)!.type).toBe('attribute');
  });
});

describe('colours', () => {
  it('finds names, shades and rgb()', () => {
    const src = 'main a:\n  color: red\n  text_color: blue[600]\n  children_padding_color: rgb(10, 20, 300)\n  text_content: "red"\n';
    const cs = S.getColors(S.createDocument(src));
    expect(cs.map((c) => textAt(src, c.range))).toEqual(['red', 'blue[600]', 'rgb(10, 20, 300)']);
    expect(cs[0].rgba).toEqual([0xff, 0x3b, 0x30, 1]);
    expect(cs[1].rgba).toEqual([0x00, 0x6b, 0xe0, 1]);
    expect(cs[2].rgba).toEqual([10, 20, 255, 1]);
  });

  it('skips user names that shadow colours', () => {
    const src = 'red = 1\nmain a:\n  width: red\n';
    expect(S.getColors(S.createDocument(src))).toEqual([]);
  });

  it('works in the fixtures', () => {
    expect(S.getColors(S.createDocument(fixture('tictactoe.vi'))).length).toBeGreaterThan(5);
  });
});

describe('folding', () => {
  it('folds blocks, multi-line lists and comments', () => {
    const src = '<# a\n   b #>\nitems = [\n  1,\n  2\n]\nmain a:\n  width: 1\n  inner:\n    width: 2\n\nf():\n  if x:\n    y = 1\n';
    const r = S.getFoldingRanges(S.createDocument(src));
    expect(r).toEqual([
      { startLine: 1, endLine: 2, kind: 'comment' },
      { startLine: 3, endLine: 6 },
      { startLine: 7, endLine: 10 },
      { startLine: 9, endLine: 10 },
      { startLine: 12, endLine: 14 },
      { startLine: 13, endLine: 14 },
    ]);
  });
});

describe('format', () => {
  const fmt = (src: string) => applyEdits(src, S.format(S.createDocument(src)));

  it('normalises indentation, spacing, blank lines and trailing whitespace', () => {
    const src = 'x = 1\ny = 2\n\n\nmain a:\n    width :   5   \n    inner:\n        color:red\nf():\n    if x:\n        y = 2\n\n\n\n    return x\n';
    expect(fmt(src)).toBe('x = 1\ny = 2\n\nmain a:\n  width: 5\n\n  inner:\n    color: red\n\nf():\n  if x:\n    y = 2\n\n  return x\n');
  });

  it('keeps comments attached to the next block and does not touch strings or comment interiors', () => {
    const src = 'main a:\n  text_content: "a  :  b   "\n<# about f\n      keep   this #>\nf():\n  x = 1\n';
    expect(fmt(src)).toBe('main a:\n  text_content: "a  :  b   "\n\n<# about f\n      keep   this #>\nf():\n  x = 1\n');
  });

  it('shifts multi-line lists and strings with their line', () => {
    const src = 'main a:\n    children: [\n        b,\n        c\n    ]\n    text_content: "one\n        two"\n';
    const out = fmt(src);
    expect(out).toBe('main a:\n  children: [\n      b,\n      c\n  ]\n  text_content: "one\n      two"\n');
    expect(compile(out).files).toEqual(compile(src).files);
  });

  it('is idempotent and keeps the fixtures meaning', () => {
    for (const f of ['counter.vi', 'todo.vi', 'tictactoe.vi']) {
      const src = fixture(f);
      const once = fmt(src);
      expect(fmt(once)).toBe(once);
      const a = compile(src);
      const b = compile(once);
      expect(b.files['App.tsx']).toBe(a.files['App.tsx']);
    }
  });

  it('does nothing on a file that does not lex, and keeps CRLF', () => {
    expect(S.format(S.createDocument('main a:\n  text_content: "open\n'))).toEqual([]);
    expect(fmt('main a:\r\n    width:  1\r\n')).toBe('main a:\r\n  width: 1\r\n');
  });

  it('returns no edits for an already formatted file', () => {
    expect(S.format(S.createDocument('main a:\n  width: 1\n'))).toEqual([]);
  });
});
