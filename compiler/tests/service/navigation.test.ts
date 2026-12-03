import { describe, expect, it } from 'vitest';
import * as S from '../../src/service';
import { applyEdits, fixture, posOf, textAt } from './helpers';

const src = [
  'count = 0',
  'bump(n):',
  '  total = n',
  '  count = count + total',
  '  go_to(settings)',
  '  panel:',
  '    color: red',
  '  panel.inner.text = "x"',
  'other():',
  '  total = 5',
  '  return total',
  'main panel:',
  '  children:',
  '    inner',
  '    settings',
  '  on_tap: bump(count)',
  '  inner:',
  '    text: "{count}"',
  'settings:',
  '  size: max, auto',
].join('\n');

describe('definition and references', () => {
  const doc = S.createDocument(src);

  it('goes to the declaration of variables, functions, containers, params and locals', () => {
    const def = (word: string, nth: number) => S.getDefinition(doc, posOf(src, word, nth, 1))[0].range;
    expect(def('count', 3)).toEqual(posLoc(src, 'count', 0));
    expect(def('bump', 1)).toEqual(posLoc(src, 'bump', 0));
    expect(def('settings', 1)).toEqual(posLoc(src, 'settings', 2));
    expect(def('n', 1).line).toBe(2);
    expect(def('total', 1)).toEqual(posLoc(src, 'total', 0));
    // parent.child resolves to the nested container
    expect(def('inner', 0).line).toBe(17);
  });

  it('finds all references (with and without the declaration)', () => {
    const refs = S.getReferences(doc, posOf(src, 'count', 0, 1));
    expect(refs.map((r) => r.range.line)).toEqual([1, 4, 4, 16, 18]);
    const noDecl = S.getReferences(doc, posOf(src, 'count', 0, 1), false);
    expect(noDecl.map((r) => r.range.line)).toEqual([4, 4, 16, 18]);
  });

  it('respects scope for locals', () => {
    const refs = S.getReferences(doc, posOf(src, 'total', 0, 1));
    expect(refs.map((r) => r.range.line)).toEqual([3, 4]);
    const other = S.getReferences(doc, posOf(src, 'total', 2, 1));
    expect(other.map((r) => r.range.line)).toEqual([10, 11]);
  });

  it('highlights reads and writes', () => {
    const hl = S.getDocumentHighlights(doc, posOf(src, 'count', 1, 1));
    expect(hl.filter((h) => h.kind === 'write').map((h) => h.range.line)).toEqual([1, 4]);
    expect(hl.filter((h) => h.kind === 'read').length).toBe(3);
  });

  it('containers: children lists, go_to, modify targets and paths', () => {
    const refs = S.getReferences(doc, posOf(src, 'panel', 2, 1));
    expect(refs.map((r) => r.range.line)).toEqual([6, 8, 12]);
    const settings = S.getReferences(doc, posOf(src, 'settings', 2, 1));
    expect(settings.map((r) => r.range.line)).toEqual([5, 15, 19]);
  });
});

function posLoc(source: string, word: string, nth: number) {
  const p = posOf(source, word, nth);
  return { line: p.line, col: p.col, endLine: p.line, endCol: p.col + word.length };
}

describe('rename', () => {
  it('prepareRename gives the range and name; rejects non-symbols', () => {
    const doc = S.createDocument(src);
    const p = S.prepareRename(doc, posOf(src, 'bump', 1, 1))!;
    expect(textAt(src, p.range)).toBe('bump');
    expect(p.placeholder).toBe('bump');
    expect(S.prepareRename(doc, posOf(src, 'color', 0, 1))).toBeNull();
    expect(S.prepareRename(doc, posOf(src, 'red', 0, 1))).toBeNull();
    expect(S.prepareRename(doc, posOf(src, 'go_to', 0, 1))).toBeNull();
  });

  it('renames a container everywhere it is used', () => {
    const doc = S.createDocument(src);
    const edits = S.getRenameEdits(doc, posOf(src, 'panel', 2, 1), 'card') as S.TextEdit[];
    const out = applyEdits(src, edits);
    expect(out).toContain('  card:\n    color: red');
    expect(out).toContain('  card.inner.text');
    expect(out).toContain('main card:');
    expect(S.createDocument(out).diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
  });

  it('renames a nested container through parent.child paths and children lists', () => {
    const doc = S.createDocument(src);
    const edits = S.getRenameEdits(doc, posOf(src, 'inner', 1, 1), 'body') as S.TextEdit[];
    const out = applyEdits(src, edits);
    expect(out).toContain('panel.body.text');
    expect(out).toContain('children:\n    body\n    settings');
    expect(out).toContain('  body:\n');
  });

  it('renaming a local does not touch a same-named local elsewhere or a global', () => {
    const s2 = 'x = 1\nf():\n  y = 2\n  return y\ng():\n  y = 3\n  return y + x\n';
    const doc = S.createDocument(s2);
    const out = applyEdits(s2, S.getRenameEdits(doc, posOf(s2, 'y', 0, 1), 'z') as S.TextEdit[]);
    expect(out).toBe('x = 1\nf():\n  z = 2\n  return z\ng():\n  y = 3\n  return y + x\n');
    const s3 = 'item = 1\nf(item):\n  return item\ng():\n  return item\n';
    const out3 = applyEdits(s3, S.getRenameEdits(S.createDocument(s3), posOf(s3, 'item', 1, 1), 'thing') as S.TextEdit[]);
    expect(out3).toBe('item = 1\nf(thing):\n  return thing\ng():\n  return item\n');
  });

  it('renames functions, params and loop variables', () => {
    const s = 'f(a):\n  for v in a:\n    g(v)\ng(x):\n  return x\nmain m:\n  on_tap: f([1])\n';
    const doc = S.createDocument(s);
    expect(applyEdits(s, S.getRenameEdits(doc, posOf(s, 'g', 1, 1), 'h') as S.TextEdit[])).toContain('    h(v)\nh(x):');
    expect(applyEdits(s, S.getRenameEdits(doc, posOf(s, 'v', 1, 1), 'w') as S.TextEdit[])).toContain('for w in a:\n    g(w)');
  });

  it('rejects invalid names, keywords and conflicts', () => {
    const doc = S.createDocument(src);
    const at = posOf(src, 'bump', 1, 1);
    expect(S.getRenameEdits(doc, at, '1abc')).toHaveProperty('error');
    expect(S.getRenameEdits(doc, at, 'my-name')).toHaveProperty('error');
    expect((S.getRenameEdits(doc, at, 'while') as { error: string }).error).toContain('keyword');
    expect((S.getRenameEdits(doc, at, 'other') as { error: string }).error).toContain('already used');
    expect(S.getRenameEdits(doc, posOf(src, 'settings', 2, 1), 'size')).toHaveProperty('error');
    expect(S.getRenameEdits(doc, posOf(src, 'total', 0, 1), 'count')).toHaveProperty('error');
  });

  it('fixture: renaming a tictactoe container updates its uses', () => {
    const t = fixture('tictactoe.vi');
    const doc = S.createDocument(t);
    const edits = S.getRenameEdits(doc, posOf(t, 'grid:', 0, 1), 'board') as S.TextEdit[];
    const out = applyEdits(t, edits);
    expect(out).not.toMatch(/\bgrid\b/);
    expect(S.createDocument(out).diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
    expect(edits.length).toBeGreaterThan(10);
  });
});

describe('document symbols', () => {
  it('nests containers by children and local definitions; lists functions, variables and config', () => {
    const s = [
      'v = 1',
      'config:',
      '  app_name: "x"',
      '  screens:',
      '    mobile: 0 to 600',
      'outer():',
      '  inner():',
      '    return 1',
      'main root:',
      '  children:\n    a\n    b',
      'a:',
      '  children:\n    local_one',
      '  local_one:',
      '    size: 1, auto',
      'b:',
      '  size: 1, auto',
      'loose:',
      '  size: 1, auto',
      'card(x):',
      '  text: x',
    ].join('\n');
    const syms = S.getDocumentSymbols(S.createDocument(s));
    const names = syms.map((x) => `${x.kind}:${x.name}`);
    expect(names).toEqual(['variable:v', 'config:config', 'function:outer', 'container:root', 'container:loose', 'parameterised_container:card']);
    const root = syms.find((x) => x.name === 'root')!;
    expect(root.detail).toContain('main');
    expect(root.children.map((c) => c.name)).toEqual(['a', 'b']);
    expect(root.children[0].children.map((c) => c.name)).toEqual(['local_one']);
    expect(syms.find((x) => x.name === 'outer')!.children.map((c) => c.name)).toEqual(['inner']);
    const config = syms.find((x) => x.name === 'config')!;
    expect(config.children.map((c) => c.name)).toEqual(['app_name', 'screens']);
    expect(config.children[1].children.map((c) => c.name)).toEqual(['mobile']);
  });

  it('every container of the fixtures appears once', () => {
    for (const f of ['counter.vi', 'todo.vi', 'tictactoe.vi']) {
      const doc = S.createDocument(fixture(f));
      const all: string[] = [];
      const walk = (l: S.DocumentSymbol[]) => l.forEach((x) => {
        if (x.kind === 'container' || x.kind === 'parameterised_container') all.push(x.name);
        walk(x.children);
      });
      walk(S.getDocumentSymbols(doc));
      expect(new Set(all).size).toBe(all.length);
      expect(all.length).toBe(doc.program!.containers.length + doc.program!.functions.filter((fn) => fn.body.some((st) => st.kind === 'attribute')).length);
    }
  });

  it('survives a broken file', () => {
    const syms = S.getDocumentSymbols(S.createDocument('main a:\n  size: 1, auto\nb:\n  colo\n'));
    expect(syms.map((x) => x.name)).toEqual(['a', 'b']);
  });
});
