import { describe, expect, it } from 'vitest';
import * as S from '../../src/service';
import { applyEdits } from './helpers';

const fmt = (src: string, nest = false) => applyEdits(src, S.format(S.createDocument(src), { nestContainers: nest }));

describe('format: nested containers', () => {
  it('re-indents children and puts one blank line before each nested container', () => {
    const src = 'main main_screen:\n    children:\n      header\n      body\n    header:\n        text: "a"\n    <# the body #>\n    body:\n        size: auto, max\n';
    expect(fmt(src)).toBe('main main_screen:\n  children:\n    header\n    body\n\n  header:\n    text: "a"\n\n  <# the body #>\n  body:\n    size: auto, max\n');
  });

  it('leaves modify blocks in functions alone', () => {
    const src = 'go():\n  banner:\n    color: red\n  wait(1 second)\n';
    expect(fmt(src)).toBe(src);
  });

  it('with nestContainers: nests and formats in one go', () => {
    const src = 'main m:\n  children:\n    a\na:\n   size: 10, auto\n';
    expect(fmt(src, true)).toBe('main m:\n  children:\n    a:\n      size: 10, auto\n');
  });
});
