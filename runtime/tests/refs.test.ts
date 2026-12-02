import { beforeEach, describe, expect, it } from 'vitest';
import { byId, getAttr, matches, modify, overridesFor, ref, register, resetRefs, unregister, type Entry } from '../src/refs';

const entry = (attrs: object, base: string, parent: string | null, x = 0, y = 0, repeated = false): Entry =>
  ({ attrs: { ...attrs }, base, parent, x, y, z: 0, repeated });

/** main_screen.board.grid/X{x}Y{y}, 3 x 3 */
function grid() {
  register('main_screen', entry({}, 'main_screen', null));
  register('main_screen.board', entry({}, 'main_screen.board', 'main_screen'));
  for (let y = 0; y < 3; y++) {
    for (let x = 0; x < 3; x++) {
      const full = 'main_screen.board.grid/X' + x + 'Y' + y;
      register(full, entry({ text_content: '' }, 'main_screen.board.grid', 'main_screen.board', x, y, true));
    }
  }
}

beforeEach(() => resetRefs());

describe('paths', () => {
  it('matches by dotted suffix', () => {
    expect(matches('a.b.grid/X1Y0', 'grid/X1Y0')).toBe(true);
    expect(matches('a.b.grid/X1Y0', 'b.grid/X1Y0')).toBe(true);
    expect(matches('a.bgrid/X1Y0', 'grid/X1Y0')).toBe(false);
    expect(ref('grid').child('X1Y0').path).toBe('grid/X1Y0');
    expect(ref('parent').child('child').path).toBe('parent.child');
  });
});

describe('Ref', () => {
  it('reads rendered values and instance overrides immediately', () => {
    grid();
    const cell = ref('grid').child('X1Y0');
    expect(cell.get('text_content')).toBe('');
    modify(cell, { text_content: 'X' });
    expect(cell.get('text_content')).toBe('X');
    expect(ref('grid/X0Y0').get('text_content')).toBe('');
  });

  it('ctx.self (full path) and grid.X1Y0 reach the same instance', () => {
    grid();
    modify(ref('main_screen.board.grid/X1Y0'), { text_content: 'O' });
    expect(ref('grid').child('X1Y0').get('text_content')).toBe('O');
    modify(ref('grid').child('X1Y0'), { text_content: '' });
    expect(ref('main_screen.board.grid/X1Y0').get('text_content')).toBe('');
  });

  it('children lists repeat instances row by row', () => {
    grid();
    const kids = ref('grid').children;
    expect(kids).toHaveLength(9);
    expect(kids[1].path).toBe('main_screen.board.grid/X1Y0');
    expect(kids[3].path).toBe('main_screen.board.grid/X0Y1');
    for (const c of kids) c.set({ text_content: 'Z' });
    expect(ref('grid/X2Y2').get('text_content')).toBe('Z');
  });

  it('children of a plain container are its rendered children (a grid counted once)', () => {
    grid();
    expect(ref('board').children.map((r) => r.path)).toEqual(['main_screen.board.grid']);
    expect(ref('main_screen').children.map((r) => r.path)).toEqual(['main_screen.board']);
  });

  it('group override applies to all instances; instance wins; a later group modify wins again', () => {
    grid();
    modify('grid', { color: 'red' });
    modify('grid/X0Y0', { color: 'blue' });
    expect(overridesFor('main_screen.board.grid/X1Y1', 'main_screen.board.grid').color).toBe('red');
    expect(overridesFor('main_screen.board.grid/X0Y0', 'main_screen.board.grid').color).toBe('blue');
    modify('grid', { color: 'green' });
    expect(ref('grid/X0Y0').get('color')).toBe('green');
  });

  it('overrides set before the first render still apply (by suffix)', () => {
    modify('message', { visibility: false });
    expect(overridesFor('main_screen.message').visibility).toBe(false);
  });

  it('byId resolves lazily and survives unknown ids', () => {
    register('main.input', entry({ id: 'new_task_input' }, 'main.input', 'main'));
    modify('main.input', { text_content: 'Buy milk' });
    expect(byId('new_task_input').get('text_content')).toBe('Buy milk');
    expect(byId(404).get('text_content')).toBeUndefined();
  });

  it('unregister only removes the current entry', () => {
    const e1 = entry({ text_content: 'a' }, 'x', null);
    const e2 = entry({ text_content: 'b' }, 'x', null);
    register('x', e1);
    register('x', e2);
    unregister('x', e1);
    expect(getAttr('x', 'text_content')).toBe('b');
    unregister('x', e2);
    expect(getAttr('x', 'text_content')).toBeUndefined();
  });
});
