import { describe, expect, it } from 'vitest';
import * as S from '../../src/service';
import { compile } from '../../src/index';
import { applyEdits } from './helpers';

const nest = (src: string) => applyEdits(src, S.nestContainers(S.createDocument(src)));

describe('nest single-use containers', () => {
  const src = [
    'main main_screen:',
    '  children:\n    header\n    body',
    '',
    '<# The top bar #>',
    'header:',
    '  size: auto, 10',
    '  children:\n    title',
    '',
    'title:',
    '  text: "Hi"',
    '',
    'body:',
    '  size: auto, max',
    '  children:\n    card\n    card_list',
    '',
    'card:',
    '  size: auto, 20',
    '',
    'card_list:',
    '  children:\n    card',
    '',
  ].join('\n');

  it('moves containers used by one parent into it (recursively), keeps shared ones global', () => {
    const out = nest(src);
    expect(out).toBe([
      'main main_screen:',
      '  children:',
      '    <# The top bar #>',
      '    header:',
      '      size: auto, 10',
      '      children:',
      '        title:',
      '          text: "Hi"',
      '    body:',
      '      size: auto, max',
      '      children:',
      '        card',
      '        card_list:',
      '          children:',
      '            card',
      '',
      'card:',
      '  size: auto, 20',
      '',
    ].join('\n'));
    expect(compile(out).diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
  });

  it('leaves containers mentioned elsewhere (functions, go_to, strings) alone', () => {
    const s = 'main m:\n  children:\n    a\n    b\n    c\n\na:\n  size: 1, auto\n\nb:\n  size: 1, auto\n\nc:\n  text: "see b"\n\nf():\n  a:\n    size: 2, auto\n';
    const out = nest(s);
    expect(out).toContain('\na:\n  size: 1, auto\n'); // modified by f()
    expect(out).toContain('\nb:\n  size: 1, auto\n'); // named in a string
    expect(out).toContain('\n    c:\n      text: "see b"\n'); // only used by m, defined in its children
    const go = 'main m:\n  children:\n    a\n  on_tap: go_to(a)\n\na:\n  size: 1, auto\n';
    expect(S.nestContainers(S.createDocument(go))).toEqual([]);
  });

  it('is offered as a code action and by format', () => {
    const doc = S.createDocument(src);
    const act = S.getCodeActions(doc, { line: 1, col: 1, endLine: 1, endCol: 1 }, []).find((a) => a.title.startsWith('Nest'));
    expect(act?.title).toBe('Nest 4 containers inside the one parent that uses each');
    const formatted = applyEdits(src, S.format(doc, { nestContainers: true }));
    expect(formatted).toBe(nest(src));
    expect(applyEdits(src, S.format(doc))).toBe(src);
  });

  it('does nothing on a file that does not parse', () => {
    expect(S.nestContainers(S.createDocument('main m:\n  children: [a\n\na:\n  size: 1, auto\n'))).toEqual([]);
  });
});
