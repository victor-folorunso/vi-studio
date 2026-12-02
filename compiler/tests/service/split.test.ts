import { describe, expect, it } from 'vitest';
import * as S from '../../src/service';
import { compile } from '../../src/index';
import { applyTextEdits } from '../../src/service/nest';

const src = [
  'main main_screen:',
  '  width: max',
  '  children: [header, body]',
  '',
  '  header:',
  '    color: blue',
  '    text_content: title',
  '',
  '  body:',
  '    on_click: tap()',
  '',
  'title = "Smart diary"',
  '',
  'tap():',
  '  print("hi")',
  '',
].join('\n');

describe('move containers into files', () => {
  const doc = S.createDocument(src, { fileName: 'main.vi' });

  it('moves a nested container into a folder named after its parent and imports it', () => {
    const acts = S.getCodeActions(doc, { line: 5, col: 3, endLine: 5, endCol: 3 }, []);
    const move = acts.find((a) => a.title === "Move 'header' to main_screen/header.vi")!;
    expect(move).toBeTruthy();
    expect(move.kind).toBe('refactor');
    expect(move.newFiles).toEqual([{ path: 'main_screen/header.vi', text: 'from main.vi import title\n\nheader:\n  color: blue\n  text_content: title\n' }]);
    const after = applyTextEdits(src, move.edits);
    expect(after.startsWith('from main_screen/header.vi import header\n\nmain main_screen:')).toBe(true);
    expect(after).not.toContain('  header:');
    // the project still compiles, and the new file compiles on its own as a library
    const files = { 'main_screen/header.vi': move.newFiles![0].text, 'main.vi': after };
    expect(compile(after, { fileName: 'main.vi', files }).diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
    expect(compile(files['main_screen/header.vi'], { fileName: 'main_screen/header.vi', files, library: true }).diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
  });

  it('splits every nested container of a parent into files', () => {
    const acts = S.getCodeActions(doc, { line: 1, col: 6, endLine: 1, endCol: 6 }, []);
    const split = acts.find((a) => a.title.startsWith("Split 'main_screen' into files"))!;
    expect(split.newFiles!.map((f) => f.path)).toEqual(['main_screen/header.vi', 'main_screen/body.vi']);
    expect(split.newFiles![1].text).toBe('from main.vi import tap\n\nbody:\n  on_click: tap()\n');
    const after = applyTextEdits(src, split.edits);
    expect(after).toBe([
      'from main_screen/header.vi import header',
      'from main_screen/body.vi import body',
      '',
      'main main_screen:',
      '  width: max',
      '  children: [header, body]',
      '',
      'title = "Smart diary"',
      '',
      'tap():',
      '  print("hi")',
      '',
    ].join('\n'));
    const files = Object.fromEntries(split.newFiles!.map((f) => [f.path, f.text]));
    expect(compile(after, { fileName: 'main.vi', files }).diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
  });
});
