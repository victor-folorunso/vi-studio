/** Pieces 17–32: the pure helpers (dates, text and number helpers, places, themes, kept values, normalize). */
import { describe, expect, it, vi } from 'vitest';
import { normalize, placeAnchor, sliderRange } from '../src/attrs/aliases';
import { toColor } from '../src/attrs/colors';
import { get, str } from '../src/builtins';
import { date, months, timeMath, timeUntil } from '../src/dates';
import { keep, reset } from '../src/kept';
import { setThemes, useTheme } from '../src/look';
import { state } from '../src/store';
import { call, location, number } from '../src/values';

describe('dates', () => {
  it('reads a date in words', () => {
    const d = date(2026, 12, 25);
    expect(get(d, 'year')).toBe(2026);
    expect(get(d, 'month')).toBe(12);
    expect(get(d, 'day')).toBe(25);
    expect(get(d, 'weekday')).toBe('Friday');
  });
  it('adds days and calendar months', () => {
    const d = date(2026, 1, 31);
    expect(get(timeMath(d, '+', 2 * 86400), 'day')).toBe(2);
    expect(get(timeMath(d, '+', months(1)), 'month')).toBe(2);
  });
  it('time_until gives days', () => {
    const later = timeMath(date(2026, 1, 1), '+', 3 * 86400 + 60);
    const span = timeUntil(later) as unknown as { days: number };
    expect(typeof span.days).toBe('number');
  });
});

describe('text and number helpers', () => {
  it('text', () => {
    expect(get('  hi  ', 'tidy')).toBe('hi');
    expect(get('abc', 'upper')).toBe('ABC');
    expect(call('a,b', 'split', ',')).toEqual(['a', 'b']);
    expect(call(['a', 'b'], 'join', ', ')).toBe('a, b');
    expect(get('me@x.com', 'is_email')).toBe(true);
    expect(get('nope', 'is_email')).toBe(false);
    expect(number('42')).toBe(42);
    expect(number('x')).toBe(null);
  });
  it('numbers and lists', () => {
    expect(call(3.14159, 'round', 2)).toBe(3.14);
    expect(get(1250000, 'commas')).toBe('1,250,000');
    expect(get([1, 2, 3], 'total')).toBe(6);
    expect(get([1, 2, 3], 'average')).toBe(2);
    expect(get([1, 5, 3], 'biggest')).toBe(5);
  });
  it('distance between places', () => {
    const d = call(location(6.6, 3.35), 'distance_to', location(6.5, 3.35)) as { km: number; text: string };
    expect(d.km).toBeGreaterThan(10);
    expect(d.text).toMatch(/km$/);
  });
});

describe('themes', () => {
  it('theme colour names are colours', () => {
    setThemes({ light: { background: 'white' }, dark: { background: '#111111' } });
    expect(toColor('background')).toBe('#FFFFFF');
    useTheme('dark');
    expect(toColor('background')).toBe('#111111');
  });
});

describe('reset', () => {
  it('puts a variable back to its starting value', () => {
    const S = state({ score: 0, names: ['a'] }) as Record<string, unknown>;
    keep(S, {});
    S.score = 5;
    (S.names as string[]).push('b');
    reset(S, 'score');
    reset(S, 'names');
    expect(S.score).toBe(0);
    expect(S.names).toEqual(['a']);
  });
});

describe('new attributes', () => {
  it('kinds of container', () => {
    expect(normalize({ slider: [0, 100] })).toMatchObject({ type: 'slider', _range: [0, 100] });
    expect(normalize({ camera: 'scan' })).toMatchObject({ type: 'camera', _camera: 'scan' });
    expect(normalize({ map: 'Lagos' })).toMatchObject({ type: 'map' });
    expect(normalize({ ad: 'banner' })).toMatchObject({ type: 'ad' });
    expect(normalize({ arrange: 'pages' })).toMatchObject({ _pages: true });
  });
  it('place: below x and pins', () => {
    expect(placeAnchor(['below', 'title'])).toEqual({ side: 'below', target: 'title' });
    expect(placeAnchor(['right', 'of', 'menu'])).toEqual({ side: 'right', target: 'menu' });
    expect(placeAnchor(['bottom', 'right'])).toBe(null);
    expect(normalize({ place: { latitude: 1, longitude: 2 } })._pin).toEqual({ latitude: 1, longitude: 2 });
    expect(sliderRange([100, 0])).toEqual([0, 100]);
  });
  it('str shows a date', () => {
    expect(str(date(2026, 12, 3))).toContain('2026');
  });
});

describe('tap areas', () => {
  it('warns once when something you tap is smaller than a fingertip', async () => {
    const { checkTapArea } = await import('../src/a11y');
    const { onWarn } = await import('../src/store');
    const seen: string[] = [];
    const off = onWarn((m) => seen.push(m));
    vi.useFakeTimers();
    checkTapArea({ on_click: () => {} }, 'tiny', 'tiny', 20, 20);
    checkTapArea({ on_click: () => {} }, 'tiny', 'tiny', 20, 20);
    checkTapArea({ on_click: () => {} }, 'big', 'big', 60, 50);
    checkTapArea({}, 'label', 'label', 10, 10);
    // a size seen while the screen is still settling doesn't count
    checkTapArea({ on_click: () => {} }, 'icon', 'icon', 20, 20);
    checkTapArea({ on_click: () => {} }, 'icon', 'icon', 44, 46);
    vi.runAllTimers();
    checkTapArea({ on_click: () => {} }, 'tiny', 'tiny', 20, 20);
    vi.runAllTimers();
    vi.useRealTimers();
    off();
    expect(seen).toHaveLength(1);
    expect(seen[0]).toContain("'tiny' is 20 × 20 points");
  });
});
