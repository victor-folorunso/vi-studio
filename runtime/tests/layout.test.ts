import { describe, expect, it, vi } from 'vitest';
import { boxLayout, edges, parseAlign, type Frame } from '../src/attrs/layout';
import { textStyle } from '../src/attrs/text';
import { iconName } from '../src/icons';

const parent: Frame = { w: 400, h: 800, fixedH: true, row: false };

describe('layout', () => {
  it('numbers are % of the parent, max fills, missing fits content', () => {
    const L = boxLayout({ width: 30, height: 10 }, parent);
    expect(L.style.width).toBe(120);
    expect(L.style.height).toBe(40); // % of the parent's width
    expect(boxLayout({ height: 'max' }, parent).style.flexGrow).toBe(1);
    expect(boxLayout({ width: 'max' }, parent).style.width).toBe(400);
    expect(boxLayout({}, parent).style.width).toBeUndefined();
    expect(boxLayout({ margin: 5 }, parent, undefined, true).style.width).toBe(390); // a container of containers fills the width
    expect(boxLayout({ width: 50 }, { fixedH: true, row: false }).style.width).toBe('50%');
  });
  it('circle is round and square-sized; sqircle is about 22% radius', () => {
    const c = boxLayout({ width: 15, height: 15, shape: 'circle' }, parent);
    expect(c.style.width).toBe(60);
    expect(c.style.height).toBe(60);
    expect(c.style.borderRadius).toBe(30);
    expect(boxLayout({ width: 50, height: 50, shape: 'sqircle' }, parent).style.borderRadius).toBe(28); // capped for big boxes
    expect(boxLayout({ width: 10, height: 10, shape: 'sqircle' }, parent).style.borderRadius).toBe(9);
    expect(boxLayout({ width: 30, height: 30 }, parent).style).toMatchObject({ width: 120, height: 120 });
  });
  it('align_self: one keyword in flow, two keywords pinned to a corner', () => {
    expect(boxLayout({ align_self: 'center' }, parent).style).toMatchObject({ alignSelf: 'center', marginTop: 'auto', marginBottom: 'auto' });
    expect(boxLayout({ align_self: ['bottom', 'right'] }, parent).style).toMatchObject({ position: 'absolute', bottom: 0, right: 0 });
    expect(parseAlign('centre', 'x')).toEqual({ corner: false, h: 'center', v: 'center' });
  });
  it('align_children, gap, paddings, margin', () => {
    const L = boxLayout({ align_children: 'center', children_padding: 4, self_padding_top: 5, children_padding_top: 3, margin: [2, 6] }, parent);
    expect(L.inner).toMatchObject({ justifyContent: 'center', alignItems: 'center', gap: 4, paddingTop: 8 });
    expect(L.style).toMatchObject({ marginTop: 2, marginRight: 6, marginBottom: 2, marginLeft: 6 });
    expect(edges([1, 2, 3, 4], 'm')).toEqual([1, 2, 3, 4]);
  });
  it('bad values warn and fall back', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const L = boxLayout({ width: 'huge', color: 'blurple', shape: 'cube', margin: 'x' }, parent);
    expect(L.style.width).toBeUndefined();
    expect(L.style.backgroundColor).toBeUndefined();
  });
  it('children_direction overrides the direction', () => {
    expect(boxLayout({ children_direction: 'row' }, parent).row).toBe(true);
    expect(boxLayout({ type: 'scroller' }, parent).row).toBe(true);
    expect(boxLayout({ type: 'scroller', children_direction: 'column' }, parent).row).toBe(false);
  });
  it('in a row, a missing width fits the content and max shares the space', () => {
    const inRow = { ...parent, row: true };
    expect(boxLayout({}, inRow, undefined, true).style.width).toBeUndefined();
    expect(boxLayout({ width: 'max' }, inRow).style.flexGrow).toBe(1);
    expect(boxLayout({ width: 70, height: 8 }, inRow).style).toMatchObject({ width: 280, height: 32 });
  });
  it('icon colour is not a background', () => {
    expect(boxLayout({ type: 'icon', color: 'white' }, parent).style.backgroundColor).toBeUndefined();
  });
});

describe('text', () => {
  it('separate attributes and the array syntax', () => {
    expect(textStyle({ text_font: 'bold', text_font_size: 16, text_color: 'blue' })).toEqual({ fontWeight: 'bold', fontSize: 16, color: '#007AFF' });
    expect(textStyle({ text_content_style: { font: 'italic', font_size: 20, color: 'rgb(1, 2, 3)' } })).toEqual({ fontStyle: 'italic', fontSize: 20, color: 'rgb(1, 2, 3)' });
    expect(textStyle({ text_content_style: { font: 'bold' }, text_font: 'italic' })).toEqual({ fontWeight: 'bold', fontStyle: 'italic' });
    expect(textStyle({ text_content_font: '16' })).toEqual({ fontSize: 16 });
    expect(textStyle({ text_content_font: 'Arial' })).toEqual({ fontFamily: 'Arial' });
  });
});

describe('icons', () => {
  it('maps Vi names to Ionicons', () => {
    expect(iconName('plus')).toBe('add');
    expect(iconName('circle_outline')).toBe('ellipse-outline');
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(iconName('unicorn')).toBe('ellipse');
  });
});
