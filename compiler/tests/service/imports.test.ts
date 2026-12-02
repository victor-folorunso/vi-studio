import { describe, expect, it } from 'vitest';
import * as S from '../../src/service';

const files = {
  'widgets.vi': '<# A rounded card #>\ncard:\n  width: max\n  height: 20\n  color: blue[100]\n\ngreet(name):\n  return "Hi " + name\n\ntheme = "dark"\n',
};
const src = 'from widgets.vi import *\n\nmain main_screen:\n  children: [card]\n  text_content: greet(theme)\n';

describe('language service across files', () => {
  const doc = S.createDocument(src, { fileName: 'main.vi', files });

  it('has no errors for imported names', () => {
    expect(doc.diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
    const alone = S.createDocument(src);
    expect(alone.diagnostics.some((d) => d.severity === 'error')).toBe(true);
  });

  it('completes imported containers and functions', () => {
    const labels = S.getCompletions(doc, { line: 4, col: 14 }).map((c) => c.label);
    expect(labels).toContain('card');
    const inValue = S.getCompletions(doc, { line: 5, col: 17 }).map((c) => c.label);
    expect(inValue).toContain('greet');
  });

  it('hover says where a name comes from and shows its source', () => {
    const h = S.getHover(doc, { line: 4, col: 14 })!;
    expect(h.contents).toContain('from widgets.vi');
    expect(h.contents).toContain('color: blue[100]');
  });

  it('go to definition opens the other file', () => {
    expect(S.getDefinition(doc, { line: 5, col: 18 })).toEqual([
      { range: expect.objectContaining({ line: 7, col: 1 }), file: 'widgets.vi' },
    ]);
  });

  it('does not rename names defined in another file', () => {
    expect(S.prepareRename(doc, { line: 4, col: 14 })).toBeNull();
  });

  it('reports a missing import at the import line', () => {
    const d = S.createDocument('from nope.vi import *\nmain s:\n  width: 1\n', { files });
    expect(d.diagnostics).toEqual([expect.objectContaining({ code: 'link/missing-file', line: 1 })]);
  });

  it('a named import shows only the names it imports', () => {
    const named = S.createDocument('from widgets.vi import card\n\nmain main_screen:\n  children: [card]\n  text_content: \n', { fileName: 'main.vi', files });
    const labels = S.getCompletions(named, { line: 5, col: 17 }).map((c) => c.label);
    expect(labels).not.toContain('greet');
    expect(S.getCompletions(named, { line: 4, col: 14 }).map((c) => c.label)).toContain('card');
  });

  it('using a name the file did not import is an error with a quick fix', () => {
    const src2 = 'from widgets.vi import card\n\nmain main_screen:\n  children: [card]\n  text_content: greet("me")\n';
    const d = S.createDocument(src2, { fileName: 'main.vi', files });
    const err = d.diagnostics.find((x) => x.code === 'link/not-imported');
    expect(err).toEqual(expect.objectContaining({ line: 5 }));
    const fix = S.getCodeActions(d, { line: 5, col: 17, endLine: 5, endCol: 22 }, [err!]).find((a) => a.fixes?.includes('link/not-imported'));
    expect(fix?.title).toBe("Add 'greet' to the import from widgets.vi");
    expect(fix?.edits[0]).toEqual(expect.objectContaining({ newText: ', greet', range: expect.objectContaining({ line: 1, col: 28 }) }));
  });
});

describe('config in its own file (config.vi)', () => {
  const config = 'config:\n  app_name: "Split"\n  splash:\n    color: white\n';
  const main = 'import config.vi\n\nmain app:\n  text_content: config.app_name\n';

  it('a config-only library file has no diagnostics, and offers config keys', () => {
    const doc = S.createDocument(config, { fileName: 'config.vi', library: true, files: { 'main.vi': main } });
    expect(doc.diagnostics).toEqual([]);
    const labels = S.getCompletions(doc, { line: 2, col: 3 }).map((c) => c.label);
    expect(labels).toContain('version');
  });

  it('main.vi that imports it has no diagnostics and completes config.app_name', () => {
    const doc = S.createDocument(main, { fileName: 'main.vi', files: { 'config.vi': config } });
    expect(doc.diagnostics).toEqual([]);
    expect(S.getCompletions(doc, { line: 4, col: 24 }).map((c) => c.label)).toContain('app_name');
  });
});
