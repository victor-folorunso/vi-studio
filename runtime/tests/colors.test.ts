import { describe, expect, it, vi } from 'vitest';
import { rgb, shade, toColor } from '../src/attrs/colors';

describe('colours', () => {
  it('named colours are shade 500', () => {
    expect(toColor('blue')).toBe('#007AFF');
    expect(toColor('grey')).toBe(toColor('gray'));
    expect(toColor('white')).toBe('#FFFFFF');
  });
  it('shades', () => {
    expect(shade('purple', 300)).toBe('#D3A0ED');
    expect(shade('green', 600)).toBe('#2EAF4E');
    expect(shade('grey', 100)).toBe('#F2F2F7');
  });
  it('odd levels use the nearest shade, unknown colours fall back to gray', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(shade('blue', 620)).toBe(shade('blue', 600));
    expect(shade('nope', 500)).toBe('#8E8E93');
    expect(shade('white', 200)).toBe('#FFFFFF');
  });
  it('rgb clamps and formats', () => {
    expect(rgb(255, 0, 0)).toBe('rgb(255, 0, 0)');
    expect(rgb(300, -5, 10.4)).toBe('rgb(255, 0, 10)');
    expect(toColor(rgb(1, 2, 3))).toBe('rgb(1, 2, 3)');
  });
  it('passes hex through and rejects junk', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(toColor('#abc')).toBe('#abc');
    expect(toColor('blurple')).toBeUndefined();
    expect(toColor(42)).toBeUndefined();
  });
});
