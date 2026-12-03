import { describe, expect, it } from 'vitest';
import * as S from '../../src/service';
import { compile } from '../../src/index';
import { applyTextEdits } from '../../src/service/nest';

const src = [
  'main main_screen:',
  '  size: max, auto',
  '  children:',
  '    header',
  '    body',
  '',
  '  header:',
  '    color: blue',
  '    text: title',
  '',
  '  body:',
  '    on_tap: tap()',
  '',
  'title = "Smart diary"',
  '',
  'tap():',
  '  print("hi")',
  '',
].join('\n');

describe('move containers into files', () => {
  const doc = S.createDocument(src, { fileName: 'main.vi' });

  it('moves a nested container into a folder named after its parent, with no import', () => {
    const acts = S.getCodeActions(doc, { line: 7, col: 3, endLine: 7, endCol: 3 }, []);
    const move = acts.find((a) => a.title.startsWith("Move 'header' to "))!;
    expect(move).toBeTruthy();
    expect(move.kind).toBe('refactor');
    expect(move.newFiles).toEqual([{ path: 'main_screen/header.vi', text: 'header:\n  color: blue\n  text: title\n' }]);
    const after = applyTextEdits(src, move.edits);
    expect(after.startsWith('main main_screen:')).toBe(true);
    expect(after).not.toContain('  header:');
    expect(after).not.toContain('import');
  });

  it('splits every nested container of a parent into files', () => {
    const acts = S.getCodeActions(doc, { line: 1, col: 6, endLine: 1, endCol: 6 }, []);
    const split = acts.find((a) => a.title.startsWith("Split 'main_screen' into files"))!;
    expect(split.newFiles!.map((f) => f.path)).toEqual(['main_screen/header.vi', 'main_screen/body.vi']);
    expect(split.newFiles![1].text).toBe('body:\n  on_tap: tap()\n');
    const after = applyTextEdits(src, split.edits);
    expect(after).toBe([
      'main main_screen:',
      '  size: max, auto',
      '  children:',
      '    header',
      '    body',
      '',
      'title = "Smart diary"',
      '',
      'tap():',
      '  print("hi")',
      '',
    ].join('\n'));
  });
});

describe('inline children (2027 syntax)', () => {
  const SRC = 'main app:\n  color: white\n  children:\n    header:\n      text: "Hi"\n      size: max, 10\n    footer\n\nfooter:\n  text: "Bye"\n';
  const acts = (src: string, line: number, listFiles?: () => string[]) =>
    S.getCodeActions(S.createDocument(src, { fileName: 'src/main.vi', listFiles }), { line, col: 5, endLine: line, endCol: 5 }, []);

  it('Move out: the inline block becomes its own block and its name stays in children', () => {
    const a = acts(SRC, 4).find((x) => x.title === "Move 'header' out (its own block in this file)")!;
    expect(a).toBeTruthy();
    const out = applyTextEdits(SRC, a.edits);
    expect(out).toBe('main app:\n  color: white\n  children:\n    header\n    footer\n\nheader:\n  text: "Hi"\n  size: max, 10\n\nfooter:\n  text: "Bye"\n');
    expect(compile(out).diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
  });

  it('Move in (nest) puts a single-use container in place of its name', () => {
    const src = 'main app:\n  children:\n    header\n    note\n\nheader:\n  text: "Hi"\n\nnote:\n  text: "x"\n  on_tap: header.text = "y"\n';
    const a = S.getCodeActions(S.createDocument(src), { line: 1, col: 1, endLine: 1, endCol: 1 }, []).find((x) => x.title.startsWith("Nest 'note'"))!;
    expect(a).toBeTruthy();
    const out = applyTextEdits(src, a.edits);
    expect(out).toBe('main app:\n  children:\n    header\n    note:\n      text: "x"\n      on_tap: header.text = "y"\n\nheader:\n  text: "Hi"\n');
    expect(compile(out).diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
  });

  it('Move to a file in a project writes no imports', () => {
    const a = acts(SRC, 4, () => ['src/main.vi']).find((x) => x.title.startsWith("Move 'header' to "))!;
    expect(a.newFiles![0]!.path).toBe('src/app/header.vi');
    expect(a.newFiles![0]!.text).toBe('header:\n  text: "Hi"\n  size: max, 10\n');
    const out = applyTextEdits(SRC, a.edits);
    expect(out).toBe('main app:\n  color: white\n  children:\n    header\n    footer\n\nfooter:\n  text: "Bye"\n');
  });
});

describe('time units quick fix', () => {
  it("adds ' seconds' after a plain number", () => {
    const src = 'go():\n  wait(3)\n\nmain home:\n  on_tap: go()\n';
    const doc = S.createDocument(src, { fileName: 'main.vi' });
    const fix = S.getCodeActions(doc, { line: 2, col: 8, endLine: 2, endCol: 8 }, []).find((a) => a.title === "Add 'seconds'")!;
    expect(fix).toBeTruthy();
    expect(applyTextEdits(src, fix.edits)).toBe('go():\n  wait(3 seconds)\n\nmain home:\n  on_tap: go()\n');
  });
});
