// A project: every file in src/ sees every name, with no imports between them.
import { describe, expect, it } from 'vitest';
import * as S from '../../src/service';

const widgets = '<# A rounded card #>\ncard:\n  size: max, 20\n  color: blue[100]\n\ngreet(name):\n  return "Hi " + name\n\ntheme = "dark"\n';
const src = 'main main_screen:\n  children:\n    card\n  text: greet(theme)\n';
const files: Record<string, string> = { 'src/widgets.vi': widgets, 'src/main.vi': src };
const listFiles = () => Object.keys(files);

describe('language service across files', () => {
  const doc = S.createDocument(src, { fileName: 'src/main.vi', files, listFiles });

  it('has no errors for names from other files', () => {
    expect(doc.diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
    const alone = S.createDocument(src);
    expect(alone.diagnostics.some((d) => d.severity === 'error')).toBe(true);
  });

  it('completes containers and functions from other files', () => {
    const labels = S.getCompletions(doc, { line: 3, col: 9 }).map((c) => c.label);
    expect(labels).toContain('card');
    const inValue = S.getCompletions(doc, { line: 4, col: 9 }).map((c) => c.label);
    expect(inValue).toContain('greet');
  });

  it('hover says where a name comes from and shows its source', () => {
    const h = S.getHover(doc, { line: 3, col: 6 })!;
    expect(h.contents).toContain('widgets.vi');
    expect(h.contents).toContain('color: blue[100]');
  });

  it('go to definition opens the other file', () => {
    expect(S.getDefinition(doc, { line: 4, col: 10 })).toEqual([
      { range: expect.objectContaining({ line: 6, col: 1 }), file: 'src/widgets.vi' },
    ]);
  });

  it('knows the colours named in the themes: of another file', () => {
    const themes = 'themes:\n  light:\n    paper: white\n  dark:\n    paper: black\n';
    const main = 'main home:\n  color: paper\n';
    const fs = { 'src/theme.vi': themes, 'src/main.vi': main };
    const d = S.createDocument(main, { fileName: 'src/main.vi', files: fs, listFiles: () => Object.keys(fs) });
    expect(S.getDefinition(d, { line: 2, col: 11 })).toEqual([{ range: expect.objectContaining({ line: 3, col: 5 }), file: 'src/theme.vi' }]);
    const h = S.getHover(d, { line: 2, col: 11 })!;
    expect(h.contents).toContain('theme colour');
    expect(h.contents).toContain('light, dark');
    expect(S.getCompletions(d, { line: 2, col: 10 }).map((c) => c.label)).toContain('paper');
  });

  it('the outline lists only the names this file defines', () => {
    const names = (xs: S.DocumentSymbol[]): string[] => xs.flatMap((x) => [x.name, ...names(x.children)]);
    const all = names(S.getDocumentSymbols(doc));
    expect(all).toContain('main_screen');
    expect(all).not.toContain('card');
    expect(all).not.toContain('greet');
    expect(all).not.toContain('theme');
  });

  it('does not rename names defined in another file', () => {
    expect(S.prepareRename(doc, { line: 3, col: 6 })).toBeNull();
  });

  it('an import of a project file is an error with a fix that removes the line', () => {
    const withImport = 'from widgets.vi import *\n\n' + src;
    const d = S.createDocument(withImport, { fileName: 'src/main.vi', files: { ...files, 'src/main.vi': withImport }, listFiles });
    const err = d.diagnostics.find((x) => x.code === 'link/local-import');
    expect(err).toEqual(expect.objectContaining({ line: 1, severity: 'error' }));
    const fix = S.getCodeActions(d, { line: 1, col: 1, endLine: 1, endCol: 1 }, [err!]).find((a) => a.fixes?.includes('link/local-import'));
    expect(fix?.title).toBe('Remove this import line');
  });
});

describe('config in its own file (src/config.vi)', () => {
  const config = 'config:\n  name: "Split"\n  splash:\n    color: white\n';
  const main = 'main app:\n  text: config.name\n';
  const project: Record<string, string> = { 'src/config.vi': config, 'src/main.vi': main };
  const list = () => Object.keys(project);

  it('a config-only file has no diagnostics, and offers config keys', () => {
    const doc = S.createDocument(config, { fileName: 'src/config.vi', library: true, files: project, listFiles: list });
    expect(doc.diagnostics).toEqual([]);
    const labels = S.getCompletions(doc, { line: 2, col: 3 }).map((c) => c.label);
    expect(labels).toContain('version');
  });

  it('main.vi has no diagnostics and completes config.name', () => {
    const doc = S.createDocument(main, { fileName: 'src/main.vi', files: project, listFiles: list });
    expect(doc.diagnostics).toEqual([]);
    expect(S.getCompletions(doc, { line: 2, col: 16 }).map((c) => c.label)).toContain('name');
  });
});
