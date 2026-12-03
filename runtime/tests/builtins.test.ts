import { describe, expect, it, vi } from 'vitest';
import { add, get, indexOf, isEmpty, random, range, remove, screen, setScreenEnv, str } from '../src/builtins';
import { ref } from '../src/refs';

describe('str', () => {
  it('formats values for interpolation', () => {
    expect(str(3)).toBe('3');
    expect(str(0.1 + 0.2)).toBe('0.3');
    expect(str(undefined)).toBe('');
    expect(str(null)).toBe('');
    expect(str(true)).toBe('true');
    expect(str([1, 'a'])).toBe('1, a');
    expect(str({ a: 1 })).toBe('{"a":1}');
  });
});

describe('lists', () => {
  it('add / remove / indexOf', () => {
    const t = { id: 1 };
    const items: unknown[] = [t];
    add(items, { id: 2 });
    expect(get(items, 'count')).toBe(2);
    expect(indexOf(items, { id: 2 })).toBe(1); // structural match
    remove(items, t);
    expect(items).toEqual([{ id: 2 }]);
  });
  it('bad inputs never throw', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(() => add(undefined as never, 1)).not.toThrow();
    expect(indexOf(null as never, 1)).toBe(-1);
  });
});

describe('range / random', () => {
  it('range is end-exclusive', () => {
    expect(range(0, 3)).toEqual([0, 1, 2]);
    expect(range(3)).toEqual([0, 1, 2]);
    expect(range(5, 1)).toEqual([]);
  });
  it('random is an integer in [min, max)', () => {
    for (let i = 0; i < 200; i++) {
      const n = random(0, 3);
      expect(Number.isInteger(n) && n >= 0 && n < 3).toBe(true);
    }
    expect(random(5, 5)).toBe(5);
  });
});

describe('get', () => {
  it('reads objects and is null-safe', () => {
    expect(get({ name: 'a' }, 'name')).toBe('a');
    expect(get(undefined, 'name')).toBeUndefined();
    expect(get([1, 2], 'count')).toBe(2);
  });
  it('reads Ref attributes', () => {
    expect(get(ref('nothing_here'), 'text_content')).toBeUndefined();
  });
});

describe('screen', () => {
  it('checks config.screens breakpoints', () => {
    setScreenEnv(700, { mobile: [0, 600], tablet: [600, 1200], desktop: [1200, 'max'] });
    expect(screen('mobile')).toBe(false);
    expect(screen('tablet')).toBe(true);
    setScreenEnv(5000);
    expect(screen('desktop')).toBe(true);
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(screen('watch')).toBe(false);
  });
});

describe('isEmpty', () => {
  it('no value, "", [] and {} are empty; 0, false and text are not', () => {
    for (const v of [null, undefined, '', [], {}]) expect(isEmpty(v)).toBe(true);
    for (const v of [0, false, 'a', [0], { a: 1 }]) expect(isEmpty(v)).toBe(false);
  });
});
