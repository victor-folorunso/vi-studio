import { describe, expect, it } from 'vitest';
import * as S from '../../src/service';
import { applyEdits } from './helpers';

const fmt = (src: string, nest = false) => applyEdits(src, S.format(S.createDocument(src), { nestContainers: nest }));

describe('format: nested containers', () => {
  it('re-indents children and puts one blank line before each nested container', () => {
    const src = 'main main_screen:\n    children: [header, body]\n    header:\n        text_content: "a"\n    <# the body #>\n    body:\n        height: max\n';
    expect(fmt(src)).toBe('main main_screen:\n  children: [header, body]\n\n  header:\n    text_content: "a"\n\n  <# the body #>\n  body:\n    height: max\n');
  });

  it('leaves modify blocks in functions alone', () => {
    const src = 'go():\n  banner:\n    color: red\n  wait_sec(1)\n';
    expect(fmt(src)).toBe(src);
  });

  it('with nestContainers: nests and formats in one go', () => {
    const src = 'main m:\n  children: [a]\na:\n   width: 10\n';
    expect(fmt(src, true)).toBe('main m:\n  children: [a]\n\n  a:\n    width: 10\n');
  });
});
