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
    expect(color.documentation).toContain('vi-learn:attr-appearance');
    expect(color.range).toEqual({ line: 2, col: 3, endLine: 2, endCol: 6 });
    expect(labels(items)).toContain('children_direction');
    expect(labels(items)).toContain('on_click');
  });

  it('works on an empty indented line and when the rest of the file is broken', () => {
    const items = complete('main a:\n  width: 5\n  |\nb(:\n  ((');
    expect(labels(items)).toContain('height');
  });

  it('ranks attributes already set lower', () => {
    const items = complete('main a:\n  width: 5\n  |');
    expect(before(items, 'height', 'width')).toBe(true);
  });

  it('ranks type-specific attributes up', () => {
    const input = complete('main a:\n  type: input\n  |');
    expect(find(input, 'placeholder')!.sortText! < find(input, 'color')!.sortText!).toBe(true);
    const icon = complete('main a:\n  type: icon\n  |');
    expect(find(icon, 'icon')!.sortText! < find(icon, 'color')!.sortText!).toBe(true);
    expect(find(icon, 'icon_size')!.sortText! < find(icon, 'color')!.sortText!).toBe(true);
    const plain = complete('main a:\n  |');
    expect(find(plain, 'placeholder')!.sortText! > find(plain, 'color')!.sortText!).toBe(true);
  });

  it('offers attributes in nested containers and modify blocks (without children)', () => {
    expect(labels(complete('main a:\n  inner:\n    |'))).toContain('width');
    const mod = complete('main a:\n  width: 1\nf():\n  a:\n    |');
    expect(labels(mod)).toContain('color');
    expect(labels(mod)).not.toContain('children');
  });

  it('offers config and splash keys', () => {
    expect(labels(complete('config:\n  |'))).toEqual(expect.arrayContaining(['app_name', 'screens', 'splash']));
    expect(labels(complete('config:\n  splash:\n    |'))).toEqual(expect.arrayContaining(['logo', 'duration']));
  });
});

describe('attribute values', () => {
  it('offers the value set for each kind', () => {
    expect(labels(complete('main a:\n  type: |'))).toEqual(expect.arrayContaining(['button', 'link', 'input', 'icon', 'search_bar', 'scroller']));
    expect(labels(complete('main a:\n  shape: |'))).toEqual(expect.arrayContaining(['square', 'circle', 'sqircle']));
    expect(labels(complete('main a:\n  align_self: |'))).toEqual(expect.arrayContaining(['center', 'left', 'right', 'top', 'bottom']));
    expect(labels(complete('main a:\n  scrollable: |')).slice(0, 2)).toEqual(['true', 'false']);
    expect(labels(complete('main a:\n  text_font: |'))).toEqual(expect.arrayContaining(['bold', 'italic']));
    expect(labels(complete('main a:\n  children_direction: |'))).toEqual(expect.arrayContaining(['row', 'column']));
    const size = labels(complete('main a:\n  width: |'));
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
    const items = complete('add(a, b):\n  x = a\ngo():\n  x = 1\nmain m:\n  on_click: |');
    const add = find(items, 'add()')!;
    expect(add.insertText).toBe('add(${1:a}, ${2:b})');
    expect(add.isSnippet).toBe(true);
    expect(find(items, 'go()')!.insertText).toBe('go()');
    expect(labels(items)).toContain('go_to()');
    expect(before(items, 'add()', 'go_to()')).toBe(true);
  });

  it('offers containers for children: not listed yet, not itself or its ancestors', () => {
    const src = 'main root:\n  children: [mid]\nmid:\n  children: [leaf, |]\nleaf:\n  width: 1\nother:\n  width: 1\ncard(x):\n  text_content: x\n';
    const items = complete(src);
    const l = labels(items);
    expect(l).toContain('other');
    expect(l).not.toContain('leaf');
    expect(l).not.toContain('mid');
    expect(l).not.toContain('root');
    expect(find(items, 'card')!.insertText).toBe('card(${1:x})');
  });

  it('ranks local children first', () => {
    const items = complete('main a:\n  children: [|]\n  inner:\n    width: 1\nglobal_one:\n  width: 1\n');
    expect(before(items, 'inner', 'global_one')).toBe(true);
  });

  it('offers event names inside event_listeners and handlers after them', () => {
    expect(labels(complete('f():\n  x = 1\nmain a:\n  event_listeners: [|]'))).toEqual(expect.arrayContaining(['on_click', 'on_swipe_left']));
    expect(labels(complete('f():\n  x = 1\nmain a:\n  event_listeners: [on_click: |]'))).toContain('f()');
  });

  it('offers style keys inside text_content_style', () => {
    expect(labels(complete('main a:\n  text_content_style: [|]'))).toEqual(expect.arrayContaining(['font', 'font_size', 'color']));
    expect(labels(complete('main a:\n  text_content_style: [font: |]'))).toContain('bold');
  });

  it('offers repeat_by snippets', () => {
    expect(find(complete('main a:\n  repeat_by: |'), 'columns, rows')!.insertText).toBe('${1:3}, ${2:3}');
  });

  it('offers values after a comma in an implicit list', () => {
    expect(labels(complete('main a:\n  align_self: bottom, |'))).toContain('right');
  });

  it('offers operators after a complete value', () => {
    expect(labels(complete('v = 1\nmain a:\n  color: red |'))).toContain('if');
    expect(labels(complete('v = 1\nmain a:\n  color: red if (v) |'))[0]).toBe('else');
  });

  it('works for a half-typed value on a broken line', () => {
    const items = complete('main a:\n  shape: sq|\n  width: [\n');
    expect(labels(items)).toContain('sqircle');
    expect(items[0].range).toEqual({ line: 2, col: 10, endLine: 2, endCol: 12 });
  });
});

describe('function bodies', () => {
  const src = 'count = 0\nhelper(n):\n  return n\nmain a:\n  width: 1\nf(p):\n  local = 2\n  |\n';
  it('offers locals, params, state, functions, containers, built-ins and keywords', () => {
    const items = complete(src);
    const l = labels(items);
    for (const w of ['local', 'p', 'count', 'helper', 'a', 'wait_sec', 'if', 'for', 'while', 'return', 'modify container']) expect(l).toContain(w);
    expect(find(items, 'helper')!.insertText).toBe('helper(${1:n})');
    expect(find(items, 'wait_sec')!.insertText).toBe('wait_sec(${1:1})');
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
  it('container: attributes, children, id(), locals and repeat instances', () => {
    const items = complete('main grid:\n  repeat_by: 3, 2\n  inner:\n    width: 1\nf():\n  grid.|\n');
    const l = labels(items);
    expect(l).toEqual(expect.arrayContaining(['X0Y0', 'X2Y1', 'children', 'id', 'inner', 'text_content']));
    expect(l).not.toContain('X3Y0');
    expect(l.filter((x) => /^X\dY\d$/.test(x))).toHaveLength(6);
    expect(find(items, 'id')!.insertText).toBe('id(${1:id})');
  });

  it('container.children. → instances only', () => {
    const l = labels(complete('main grid:\n  repeat_by: 2, 2\nf():\n  grid.children.|\n'));
    expect(l).toEqual(['X0Y0', 'X1Y0', 'X0Y1', 'X1Y1']);
  });

  it('arrays: add / remove / index', () => {
    const items = complete('items = [1, 2]\nf():\n  items.|\n');
    expect(labels(items)).toEqual(['add', 'remove', 'index']);
    expect(find(items, 'add')!.insertText).toBe('add(${1:item})');
  });

  it('objects: known keys, through loops and call sites', () => {
    expect(labels(complete('user = { name: "a", age: 3 }\nf():\n  user.|\n'))).toEqual(['name', 'age']);
    expect(labels(complete('items = [{ id: 1, text: "a" }]\nf():\n  for t in items:\n    t.|\n'))).toEqual(['id', 'text']);
    expect(labels(complete('items = [{ id: 1, done: false }]\ntoggle(task):\n  task.|\nmain a:\n  on_click: toggle(items[0])\n'))).toEqual(['id', 'done']);
  });

  it('config. and repeat_by.', () => {
    expect(labels(complete('f():\n  x = config.|\n'))).toEqual(expect.arrayContaining(['app_name', 'screens']));
    expect(labels(complete('main a:\n  text_content: repeat_by.|\n'))).toEqual(['index']);
  });

  it('parent.child path and x.id(…).', () => {
    expect(labels(complete('main p:\n  inner:\n    deep:\n      width: 1\nf():\n  p.inner.|\n'))).toContain('deep');
    expect(labels(complete('main box:\n  id: k\nf():\n  box.id(k).|\n'))).toContain('text_content');
  });

  it('nothing after a number dot', () => {
    expect(complete('x = 1.|')).toEqual([]);
  });
});

describe('strings, comments, top level', () => {
  it('offers expressions inside "{…}" placeholders', () => {
    const items = complete('count = 0\nmain a:\n  text_content: "Count: {co|}"\n');
    expect(labels(items)).toContain('count');
    expect(items[0].range).toEqual({ line: 3, col: 26, endLine: 3, endCol: 28 });
    expect(labels(complete('user = { name: "a" }\nmain a:\n  text_content: "Hi {user.|}"\n'))).toEqual(['name']);
  });

  it('offers nothing in plain strings and comments', () => {
    expect(complete('main a:\n  text_content: "hel|lo"\n')).toEqual([]);
    expect(complete('<# a com|ment #>\n')).toEqual([]);
    expect(complete('<# multi\n  li|ne #>\nx = 1\n')).toEqual([]);
  });

  it('offers top-level snippets', () => {
    const items = complete('|');
    const l = labels(items);
    expect(l).toEqual(expect.arrayContaining(['main container', 'container', 'function', 'variable', 'config']));
    expect(find(items, 'main container')!.isSnippet).toBe(true);
    // main container ranks lower once there is one
    const withMain = complete('main a:\n  width: 1\n|');
    expect(find(withMain, 'main container')!.sortText! > find(withMain, 'container')!.sortText!).toBe(true);
    expect(labels(withMain)).toContain('config');
    expect(labels(complete('config:\n  app_name: "x"\n|'))).not.toContain('config');
  });

  it('offers container names after `main `', () => {
    expect(labels(complete('main |\nscreen:\n  width: 1\n'))).toContain('screen');
  });

  it('nothing while typing parameter names', () => {
    expect(complete('foo(a, |')).toEqual([]);
  });
});

describe('fixtures', () => {
  it('todo: task. inside a parameterised container knows the item keys', () => {
    const src = fixture('todo.vi').replace(/\r\n/g, '\n').replace('  text_content: task.text', '  text_content: task.|');
    const l = labels(complete(src));
    expect(l).toEqual(expect.arrayContaining(['id', 'text', 'done']));
  });

  it('tictactoe: grid. offers its 9 instances', () => {
    const src = fixture('tictactoe.vi').replace('  A = grid.X0Y0.text_content', '  A = grid.|');
    const l = labels(complete(src));
    expect(l.filter((x) => /^X\dY\d$/.test(x))).toHaveLength(9);
  });

  it('counter: children of body exclude its ancestors', () => {
    const src = fixture('counter.vi').replace('  children: [counter, fab]', '  children: [counter, fab, |]');
    const l = labels(complete(src));
    expect(l).toEqual(expect.arrayContaining(['header', 'header_text', 'icon_container']));
    expect(l).not.toContain('main_screen');
    expect(l).not.toContain('body');
    expect(l).not.toContain('counter');
  });
});
