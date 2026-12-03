import { describe, expect, it } from 'vitest';
import { normalize, parseArrange, parseTextStyle, sides } from '../src/attrs/aliases';
import { boxLayout, looks, ROOT_FRAME } from '../src/attrs/layout';
import { textStyle } from '../src/attrs/text';
import { get, clear, device, setScreenEnv } from '../src/builtins';

describe('written names → runtime keys', () => {
  it('renames to internal keys', () => {
    expect(normalize({ text: 'hi' }).text_content).toBe('hi');
    expect(normalize({ text_content: 'hi' }).text).toBeUndefined();
    expect(normalize({ visible: false }).visibility).toBe(false);
    const tap = () => 1;
    expect(normalize({ on_tap: tap }).on_click).toBe(tap);
    expect(normalize({ on_hold: tap }).on_long_press).toBe(tap);
  });

  it('size: one number is a square, two give height out of the parent height', () => {
    expect(normalize({ size: 30 })).toMatchObject({ width: 30, height: 30 });
    expect(normalize({ size: [50, 20] })).toMatchObject({ width: 50, _size_h: 20 });
    const L = boxLayout(normalize({ size: [50, 20] }), { w: 400, h: 800, fixedH: true, row: false });
    expect(L.px).toEqual({ w: 200, h: 160 });
  });

  it('spacing with sides', () => {
    expect(sides(16, 's')).toEqual([16, 16, 16, 16]);
    expect(sides([16, { top: 32 }], 's')).toEqual([32, 16, 16, 16]);
    expect(sides({ 'left right': 20, 'top bottom': 8 }, 's')).toEqual([8, 20, 8, 20]);
    const n = normalize({ space_inside: [16, { top: 32 }], space_between: 4, space_around: 10 });
    expect(n).toMatchObject({ self_padding_top: 32, self_padding_left: 16, children_padding: 4, margin: [10, 10, 10, 10] });
  });

  it('arrange', () => {
    expect(parseArrange(['row', 'bottom', 'right', 'spread', 'scroll'])).toEqual({ dir: 'row', spot: ['bottom', 'right'], spread: 'spread', scroll: true, pages: false });
    const L = boxLayout(normalize({ arrange: ['row', 'center', 'spread'] }), ROOT_FRAME);
    expect(L.row).toBe(true);
    expect(L.inner.justifyContent).toBe('space-between');
    expect(L.inner.alignItems).toBe('center');
  });

  it('place', () => {
    expect(normalize({ place: ['bottom', 'right'] }).position).toBe('bottom right');
    expect(normalize({ place: [50, 10] }).position).toEqual([50, 10]);
  });

  it('text_style in any order', () => {
    expect(parseTextStyle([28, 'bold', 'white', 'Georgia'])).toEqual({ size: 28, font: ['bold'], color: 'white', family: 'Georgia' });
    const s = textStyle(normalize({ text_style: [28, 'bold', 'white', 'Georgia'] }));
    expect(s).toMatchObject({ fontSize: 28, fontWeight: 'bold', color: '#FFFFFF', fontFamily: 'Georgia' });
  });

  it('kinds of container', () => {
    expect(normalize({ button: 'Save' })).toMatchObject({ type: 'button', text_content: 'Save' });
    expect(normalize({ input: 'Your name' })).toMatchObject({ type: 'input', placeholder: 'Your name' });
    expect(normalize({ search: 'Find' })).toMatchObject({ type: 'search_bar', placeholder: 'Find' });
    expect(normalize({ link: 'https://x.org' })).toMatchObject({ type: 'link', _url: 'https://x.org', text_content: 'https://x.org' });
    expect(normalize({ link: 'https://x.org', text: 'Docs' }).text_content).toBe('Docs');
    expect(normalize({ icon: 'heart' }).type).toBe('icon');
  });

  it('image, shape, outline', () => {
    expect(normalize({ image: [7, 'fill', 'blurred'] })).toMatchObject({ background_image: 7, _image_fit: 'cover', background_image_blur: 0.6 });
    expect(normalize({ image: 7 })._image_fit).toBe('contain');
    expect(normalize({ shape: 'rounded' }).shape).toBe('sqircle');
    expect(normalize({ outline: [2, 'black'] })._outline).toEqual({ width: 2, color: 'black' });
  });

  it('shadow, see_through, flip, tilt', () => {
    expect(looks({ see_through: 25 }).opacity).toBe(0.75);
    expect(looks({ shadow: true }).elevation).toBe(4);
    expect(looks({ flip: 180, tilt: 20 }).transform).toEqual([{ perspective: 800 }, { rotateY: '180deg' }, { rotateX: '20deg' }]);
  });
});

describe('list helpers and devices', () => {
  it('count, first, last, clear', () => {
    expect(get([1, 2, 3], 'count')).toBe(3);
    expect(get([1, 2, 3], 'first')).toBe(1);
    expect(get([1, 2, 3], 'last')).toBe(3);
    expect(get('abc', 'count')).toBe(3);
    expect(get({ count: 9 }, 'count')).toBe(9);
    const xs = [1, 2];
    clear(xs);
    expect(xs).toEqual([]);
  });
  it('phone / tablet / desktop', () => {
    setScreenEnv(390);
    expect([device('phone'), device('tablet'), device('desktop')]).toEqual([true, false, false]);
    setScreenEnv(800);
    expect(device('tablet')).toBe(true);
    setScreenEnv(1280);
    expect(device('desktop')).toBe(true);
  });
});
