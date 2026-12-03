import { describe, expect, it } from 'vitest';
import * as S from '../../src/service';
import { at, fixture, labels } from './helpers';

function complete(src: string) {
  const { doc, pos } = at(src);
  return S.getCompletions(doc, pos);
}
function sorted(src: string) {
  return complete(src).sort((a, b) => (a.sortText! < b.sortText! ? -1 : a.sortText! > b.sortText! ? 1 : 0));
}
const find = (items: S.CompletionItem[], label: string) => items.find((i) => i.label === label);
const before = (items: S.CompletionItem[], a: string, b: string) => find(items, a)!.sortText! < find(items, b)!.sortText!;

describe('container body: attribute names', () => {
  it('offers attributes with detail, docs and a retrigger', () => {
    const items = complete('main a:\n  col|');
    const color = find(items, 'color')!;
    expect(color.insertText).toBe('color: ');
    expect(color.retrigger).toBe(true);
    expect(color.detail).toBe('colour');
    expect(color.documentation).toContain('Background colour');
    expect(color.documentation).toContain('vi-learn:colour-shape-images');
    expect(color.range).toEqual({ line: 2, col: 3, endLine: 2, endCol: 6 });
    expect(labels(items)).toContain('arrange');
    expect(labels(items)).toContain('on_tap');
    for (const old of ['children_direction', 'width', 'text_content', 'on_click', 'type']) expect(labels(items)).not.toContain(old);
  });

  it('works on an empty indented line and when the rest of the file is broken', () => {
    const items = complete('main a:\n  size: 5, auto\n  |\nb(:\n  ((');
    expect(labels(items)).toContain('color');
  });

  it('ranks attributes already set lower', () => {
    const items = complete('main a:\n  size: 5, auto\n  |');
    expect(before(items, 'color', 'size')).toBe(true);
  });

  it('ranks type-specific attributes up', () => {
    const input = complete('main a:\n  input: "Name"\n  |');
    expect(find(input, 'on_submit')!.sortText! < find(input, 'color')!.sortText!).toBe(true);
    const plain = complete('main a:\n  |');
    expect(find(plain, 'on_submit')!.sortText! > find(plain, 'color')!.sortText!).toBe(true);
  });

  it('offers attributes in nested containers and modify blocks (without children)', () => {
    expect(labels(complete('main a:\n  inner:\n    |'))).toContain('size');
    const mod = complete('main a:\n  size: 1, auto\nf():\n  a:\n    |');
    expect(labels(mod)).toContain('color');
    expect(labels(mod)).not.toContain('children');
  });

  it('offers config and splash keys', () => {
    expect(labels(complete('config:\n  |'))).toEqual(expect.arrayContaining(['name', 'version', 'screens', 'splash']));
    expect(labels(complete('config:\n  splash:\n    |'))).toEqual(expect.arrayContaining(['logo', 'time']));
  });
});

describe('attribute values', () => {
  it('offers the value set for each kind', () => {
    expect(labels(complete('main a:\n  shape: |'))).toEqual(expect.arrayContaining(['square', 'circle', 'rounded']));
    expect(labels(complete('main a:\n  place: |'))).toEqual(expect.arrayContaining(['center', 'left', 'right', 'top', 'bottom']));
    expect(labels(complete('main a:\n  visible: |')).slice(0, 2)).toEqual(['true', 'false']);
    expect(labels(complete('main a:\n  text_style: |'))).toEqual(expect.arrayContaining(['bold', 'italic']));
    expect(labels(complete('main a:\n  arrange: |'))).toEqual(expect.arrayContaining(['row', 'column']));
    const size = labels(complete('main a:\n  size: |, auto'));
    expect(size).toEqual(expect.arrayContaining(['max', 'auto', 'number']));
  });

  it('offers colours with hex details and an rgb snippet', () => {
    const items = sorted('main a:\n  color: |');
    const red = find(items, 'red')!;
    expect(red.detail).toBe('#FF3B30');
    expect(red.kind).toBe('value');
    const rgb = find(items, 'rgb')!;
    expect(rgb.insertText).toBe('rgb(${1:r}, ${2:g}, ${3:b})');
    expect(rgb.isSnippet).toBe(true);
    // colours come before variables
    const withVar = sorted('v = 1\nmain a:\n  color: |');
    expect(before(withVar, 'blue', 'v')).toBe(true);
  });

  it('offers shades after a colour and a bracket', () => {
    const items = complete('main a:\n  color: blue[|');
    expect(labels(items)).toContain('600');
    expect(find(items, '600')!.detail).toBe('#006BE0');
    expect(find(items, '600')!.insertText).toBe('600]');
    const closed = complete('main a:\n  color: blue[|]');
    expect(find(closed, '600')!.insertText).toBe('600');
    expect(labels(complete('main a:\n  color: white[|'))).toEqual(['500']);
  });

  it('offers icons, quoted unless already inside a string', () => {
    expect(find(complete('main a:\n  icon: |'), 'trash')!.insertText).toBe('"trash"');
    const inStr = complete('main a:\n  icon: "tr|"');
    expect(find(inStr, 'trash')!.insertText).toBe('trash');
    expect(inStr[0].range).toEqual({ line: 2, col: 10, endLine: 2, endCol: 12 });
  });

  it('offers the file\'s functions as calls for on_*', () => {
    const items = complete('add(a, b):\n  x = a\ngo():\n  x = 1\nmain m:\n  on_tap: |');
    const add = find(items, 'add()')!;
    expect(add.insertText).toBe('add(${1:a}, ${2:b})');
    expect(add.isSnippet).toBe(true);
    expect(find(items, 'go()')!.insertText).toBe('go()');
    expect(labels(items)).toContain('go_to()');
    expect(before(items, 'add()', 'go_to()')).toBe(true);
  });

  it('offers containers for children: not listed yet, not itself or its ancestors', () => {
    const src = 'main root:\n  children:\n    mid\nmid:\n  children:\n    leaf\n    |\nleaf:\n  size: 1, auto\nother:\n  size: 1, auto\ncard(x):\n  text: x\n';
    const items = complete(src);
    const l = labels(items);
    expect(l).toContain('other');
    expect(l).not.toContain('leaf');
    expect(l).not.toContain('mid');
    expect(l).not.toContain('root');
    expect(find(items, 'card')!.insertText).toBe('card(${1:x})');
  });

  it('ranks local children first', () => {
    const items = complete('main a:\n  children:\n    |\n  inner:\n    size: 1, auto\nglobal_one:\n  size: 1, auto\n');
    expect(before(items, 'inner', 'global_one')).toBe(true);
  });

  it('offers grid and list snippets for repeat', () => {
    expect(find(complete('main a:\n  repeat: |'), 'columns, rows')!.insertText).toBe('${1:3}, ${2:3}');
    expect(find(complete('main a:\n  repeat: |'), 'item in list')!.insertText).toBe('${1:item} in ${2:items}');
  });

  it('offers values after a comma in an implicit list', () => {
    expect(labels(complete('main a:\n  arrange: row, |'))).toContain('center');
  });

  it('offers operators after a complete value', () => {
    expect(labels(complete('v = 1\nmain a:\n  color: red |'))).toContain('if');
    expect(labels(complete('v = 1\nmain a:\n  color: red if (v) |'))[0]).toBe('else');
  });

  it('works for a half-typed value on a broken line', () => {
    const items = complete('main a:\n  shape: sq|\n  size: [, auto\n');
    expect(labels(items)).toContain('square');
    expect(items[0].range).toEqual({ line: 2, col: 10, endLine: 2, endCol: 12 });
  });
});

describe('function bodies', () => {
  const src = 'count = 0\nhelper(n):\n  return n\nmain a:\n  size: 1, auto\nf(p):\n  local = 2\n  |\n';
  it('offers locals, params, state, functions, containers, built-ins and keywords', () => {
    const items = complete(src);
    const l = labels(items);
    for (const w of ['local', 'p', 'count', 'helper', 'a', 'wait', 'if', 'for', 'while', 'return', 'modify container']) expect(l).toContain(w);
    expect(find(items, 'helper')!.insertText).toBe('helper(${1:n})');
    expect(find(items, 'wait')!.insertText).toBe('wait(${1:1} seconds)');
    expect(find(items, 'modify container')!.insertText).toBe('${1:container}:\n  ${2:attr}: $0');
    expect(before(items, 'local', 'count')).toBe(true);
    expect(before(items, 'count', 'helper')).toBe(true);
  });

  it('respects scope: other functions\' locals are not visible', () => {
    const l = labels(complete('f():\n  secret = 1\ng():\n  |\n'));
    expect(l).not.toContain('secret');
  });

  it('sees loop variables and nested functions', () => {
    const l = labels(complete('items = [1]\nf():\n  inner(z):\n    return z\n  for it in items:\n    |\n'));
    expect(l).toContain('it');
    expect(l).toContain('inner');
  });

  it('offers else after an if block', () => {
    expect(labels(complete('f(x):\n  if x:\n    y = 1\n  |\n'))).toContain('else');
  });

  it('offers expressions after = and in conditions', () => {
    expect(labels(complete('count = 0\nf():\n  y = |\n'))).toContain('count');
    expect(labels(complete('count = 0\nf():\n  if co|\n'))).toContain('count');
  });

  it('offers `in` after a for variable and nothing for the new variable name', () => {
    expect(labels(complete('f():\n  for x |\n'))).toEqual(['in']);
    expect(complete('f():\n  for |\n')).toEqual([]);
  });
});

describe('member access', () => {
  it('container: attributes, children, locals and at() for repeated ones', () => {
    const items = complete('main grid:\n  repeat: 3, 2\n  inner:\n    size: 1, auto\nf():\n  grid.|\n');
    const l = labels(items);
    expect(l).toEqual(expect.arrayContaining(['at', 'children', 'inner', 'text']));
    expect(l.some((x) => /^X\dY\d$/.test(x))).toBe(false);
    expect(l).not.toContain('id');
    expect(find(items, 'at')!.insertText).toBe('at(${1:0}, ${2:0})');
    expect(labels(complete('main box:\n  size: 1\nf():\n  box.|\n'))).not.toContain('at');
  });

  it('arrays: add / remove / index', () => {
    const items = complete('items = [1, 2]\nf():\n  items.|\n');
    expect(labels(items)).toEqual(['add', 'remove', 'index', 'has', 'clear', 'join']);
    expect(find(items, 'add')!.insertText).toBe('add(${1:item})');
  });

  it('objects: known keys, through loops and call sites', () => {
    expect(labels(complete('user = { name: "a", age: 3 }\nf():\n  user.|\n'))).toEqual(['name', 'age']);
    expect(labels(complete('items = [{ id: 1, text: "a" }]\nf():\n  for t in items:\n    t.|\n'))).toEqual(['id', 'text']);
    expect(labels(complete('items = [{ id: 1, done: false }]\ntoggle(task):\n  task.|\nmain a:\n  on_tap: toggle(items[0])\n'))).toEqual(['id', 'done']);
  });

  it('config.', () => {
    expect(labels(complete('f():\n  x = config.|\n'))).toEqual(expect.arrayContaining(['name', 'screens']));
  });

  it('parent.child path and x.at(…).', () => {
    expect(labels(complete('main p:\n  inner:\n    deep:\n      size: 1, auto\nf():\n  p.inner.|\n'))).toContain('deep');
    expect(labels(complete('main box:\n  repeat: 3\nf():\n  box.at(1).|\n'))).toContain('text');
  });

  it('nothing after a number dot', () => {
    expect(complete('x = 1.|')).toEqual([]);
  });
});

describe('strings, comments, top level', () => {
  it('offers expressions inside "{…}" placeholders', () => {
    const items = complete('count = 0\nmain a:\n  text: "Count: {co|}"\n');
    expect(labels(items)).toContain('count');
    expect(items[0].range).toEqual({ line: 3, col: 18, endLine: 3, endCol: 20 });
    expect(labels(complete('user = { name: "a" }\nmain a:\n  text: "Hi {user.|}"\n'))).toEqual(['name']);
  });

  it('offers nothing in plain strings and comments', () => {
    expect(complete('main a:\n  text: "hel|lo"\n')).toEqual([]);
    expect(complete('<# a com|ment #>\n')).toEqual([]);
    expect(complete('<# multi\n  li|ne #>\nx = 1\n')).toEqual([]);
  });

  it('offers top-level snippets', () => {
    const items = complete('|');
    const l = labels(items);
    expect(l).toEqual(expect.arrayContaining(['main container', 'container', 'function', 'variable', 'config']));
    expect(find(items, 'main container')!.isSnippet).toBe(true);
    // main container ranks lower once there is one
    const withMain = complete('main a:\n  size: 1, auto\n|');
    expect(find(withMain, 'main container')!.sortText! > find(withMain, 'container')!.sortText!).toBe(true);
    expect(labels(withMain)).toContain('config');
    expect(labels(complete('config:\n  name: "x"\n|'))).not.toContain('config');
  });

  it('offers container names after `main `', () => {
    expect(labels(complete('main |\nscreen:\n  size: 1, auto\n'))).toContain('screen');
  });

  it('nothing while typing parameter names', () => {
    expect(complete('foo(a, |')).toEqual([]);
  });
});

describe('fixtures', () => {
  it('todo: task. inside a parameterised container knows the item keys', () => {
    const src = fixture('todo.vi').replace(/\r\n/g, '\n').replace('  text: task.text', '  text: task.|');
    const l = labels(complete(src));
    expect(l).toEqual(expect.arrayContaining(['id', 'text', 'done']));
  });

  it('tictactoe: grid. offers at()', () => {
    const src = fixture('tictactoe.vi').replace(/\r\n/g, '\n').replace('grid.at(0, 0).text', 'grid.|');
    expect(labels(complete(src))).toContain('at');
  });

  it('counter: children of body exclude its ancestors', () => {
    const src = fixture('counter.vi').replace('  children:\n    counter\n    fab', '  children:\n    counter\n    fab\n    |');
    const l = labels(complete(src));
    expect(l).toEqual(expect.arrayContaining(['header', 'header_text', 'icon_container']));
    expect(l).not.toContain('main_screen');
    expect(l).not.toContain('body');
    expect(l).not.toContain('counter');
  });
});
