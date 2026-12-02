import { describe, expect, it } from 'vitest';
import * as S from '../../src/service';
import { compile } from '../../src/index';
import { applyEdits } from './helpers';

const nest = (src: string) => applyEdits(src, S.nestContainers(S.createDocument(src)));

describe('nest single-use containers', () => {
  const src = [
    'main main_screen:',
    '  children: [header, body]',
    '',
    '<# The top bar #>',
    'header:',
    '  height: 10',
    '  children: [title]',
    '',
    'title:',
    '  text_content: "Hi"',
    '',
    'body:',
    '  height: max',
    '  children: [card, card_list]',
    '',
    'card:',
    '  height: 20',
    '',
    'card_list:',
    '  children: [card]',
    '',
  ].join('\n');

  it('moves containers used by one parent into it (recursively), keeps shared ones global', () => {
    const out = nest(src);
    expect(out).toBe([
      'main main_screen:',
      '  children: [header, body]',
      '',
      '  <# The top bar #>',
      '  header:',
      '    height: 10',
      '    children: [title]',
      '',
      '    title:',
      '      text_content: "Hi"',
      '',
      '  body:',
      '    height: max',
      '    children: [card, card_list]',
      '',
      '    card_list:',
      '      children: [card]',
      '',
      'card:',
      '  height: 20',
      '',
    ].join('\n'));
    expect(compile(out).diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
  });

  it('leaves containers mentioned elsewhere (functions, go_to, strings) alone', () => {
    const s = 'main m:\n  children: [a, b, c]\n\na:\n  width: 1\n\nb:\n  width: 1\n\nc:\n  text_content: "see b"\n\nf():\n  a:\n    width: 2\n';
    const out = nest(s);
    expect(out).toContain('\na:\n  width: 1\n'); // modified by f()
    expect(out).toContain('\nb:\n  width: 1\n'); // named in a string
    expect(out).toContain('\n  c:\n    text_content: "see b"\n'); // only used by m
    const go = 'main m:\n  children: [a]\n  on_click: go_to(a)\n\na:\n  width: 1\n';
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
    expect(S.nestContainers(S.createDocument('main m:\n  children: [a\n\na:\n  width: 1\n'))).toEqual([]);
  });
});
