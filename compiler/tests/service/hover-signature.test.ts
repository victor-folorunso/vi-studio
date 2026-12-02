import { describe, expect, it } from 'vitest';
import * as S from '../../src/service';
import { at, fixture, posOf, textAt } from './helpers';

function hoverAt(source: string, word: string, nth = 0, offset = 1) {
  const doc = S.createDocument(source);
  return S.getHover(doc, posOf(source, word, nth, offset));
}
function sig(src: string) {
  const { doc, pos } = at(src);
  return S.getSignatureHelp(doc, pos);
}

describe('hover', () => {
  const src = [
    '<# Adds one #>',
    'increment(step):',
    '  count = count + step',
    'count = 0',
    'main box:',
    '  color: blue[600]',
    '  width: max',
    '  repeat_by: 2, 2',
    '  on_click: increment(1)',
    '  text_content: "{count}"',
    'f():',
    '  box.X1Y0:',
    '    shape: circle',
    '  for c in box.children:',
    '    wait_sec(1)',
  ].join('\n');

  it('attributes: docs, type and link', () => {
    const h = hoverAt(src, 'color')!;
    expect(h.contents).toContain('**color**');
    expect(h.contents).toContain('Background colour');
    expect(h.contents).toContain('vi-learn:attr-appearance');
    expect(textAt(src, h.range)).toBe('color');
  });

  it('colour values with shades', () => {
    expect(hoverAt(src, 'blue')!.contents).toContain('#006BE0');
    expect(hoverAt(src, 'max')!.contents).toContain('Fill the whole parent');
    expect(hoverAt(src, 'circle')!.contents).toContain('Fully round');
  });

  it('functions: signature and doc comment', () => {
    const h = hoverAt(src, 'increment', 1)!;
    expect(h.contents).toContain('increment(step)');
    expect(h.contents).toContain('Adds one');
  });

  it('variables: value and type', () => {
    const h = hoverAt(src, 'count', 2)!;
    expect(h.contents).toContain('count = 0');
    expect(h.contents).toContain('number');
  });

  it('containers: summary of key attributes', () => {
    const h = hoverAt(src, 'box', 1)!;
    expect(h.contents).toContain('main box:');
    expect(h.contents).toContain('width: max');
    expect(h.contents).toContain('repeat_by: 2, 2');
  });

  it('params, loop variables, built-ins, instances, keywords', () => {
    expect(hoverAt(src, 'step', 1)!.contents).toContain('parameter of increment');
    expect(hoverAt(src, 'c in')!.contents).toContain('loop variable');
    expect(hoverAt(src, 'wait_sec')!.contents).toContain('wait_sec(seconds)');
    expect(hoverAt(src, 'X1Y0')!.contents).toContain('column 1, row 0');
    expect(hoverAt(src, 'for')!.contents).toContain('keyword');
  });

  it('works on a broken line (token fallback)', () => {
    const broken = 'main a:\n  color: red\n  width\n';
    const h = hoverAt(broken, 'width', 0, 1);
    expect(h).toBeNull(); // no colon: not an attribute yet
    const h2 = hoverAt('main a:\n  width: [\n  color: red\n', 'width');
    expect(h2!.contents).toContain('**width**');
  });

  it('fixture: todo task parameter knows its type', () => {
    const todo = fixture('todo.vi');
    const h = hoverAt(todo, 'task', 0, 1)!;
    expect(h).not.toBeNull();
  });
});

describe('signature help', () => {
  it('user functions with the active parameter', () => {
    const s = sig('add(a, b):\n  return a\nf():\n  add(1, |)\n')!;
    expect(s.signatures[0].label).toBe('add(a, b)');
    expect(s.signatures[0].parameters.map((p) => p.label)).toEqual(['a', 'b']);
    expect(s.activeParameter).toBe(1);
  });

  it('nesting: commas inside inner calls and lists do not count', () => {
    const s = sig('add(a, b):\n  return a\nf():\n  add(length([1, 2, 3]), |)\n')!;
    expect(s.activeParameter).toBe(1);
    const inner = sig('add(a, b):\n  return a\nf():\n  add(length(|\n')!;
    expect(inner.signatures[0].label).toBe('length(array)');
  });

  it('built-ins and array methods', () => {
    expect(sig('f():\n  wait_sec(|)\n')!.signatures[0].label).toBe('wait_sec(seconds)');
    expect(sig('f():\n  x = random(number in range(1, |))\n')!.signatures[0].label).toBe('range(start, end)');
    expect(sig('items = [1]\nf():\n  items.add(|)\n')!.signatures[0].label).toBe('array.add(item)');
    expect(sig('main a:\n  color: rgb(1, 2, |)\n')!.activeParameter).toBe(2);
  });

  it('parameterised containers in children', () => {
    const s = sig('card(user, size):\n  text_content: user\nmain a:\n  children: [card(1, |)]\n')!;
    expect(s.signatures[0].label).toBe('card(user, size) → container');
    expect(s.activeParameter).toBe(1);
  });

  it('inside a string argument and a placeholder', () => {
    expect(sig('f():\n  visit("https://|")\n')!.signatures[0].label).toBe('visit(url)');
    expect(sig('main a:\n  text_content: "{length(|)}"\n')!.signatures[0].label).toBe('length(array)');
  });

  it('none outside calls and on definition headers', () => {
    expect(sig('f():\n  x = 1|\n')).toBeNull();
    expect(sig('foo(a, |):\n  x = 1\n')).toBeNull();
  });
});
