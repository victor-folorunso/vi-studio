import { afterEach, describe, expect, it } from 'vitest';
import { check, clearRules, newBody, overlaps, resetCollide, setBodyNode, setRules } from '../src/collide';

/** A fake web view: its rectangle can be moved between checks. */
const node = (x: number, y: number, w = 10, h = 10) => {
  const n = { r: { left: x, top: y, width: w, height: h }, getBoundingClientRect: () => n.r, moveTo: (nx: number, ny: number) => { n.r = { ...n.r, left: nx, top: ny }; } };
  return n;
};

afterEach(() => resetCollide());

describe('overlaps', () => {
  it('needs real overlap, not touching edges', () => {
    expect(overlaps({ x: 0, y: 0, w: 10, h: 10 }, { x: 5, y: 5, w: 10, h: 10 })).toBe(true);
    expect(overlaps({ x: 0, y: 0, w: 10, h: 10 }, { x: 10, y: 0, w: 10, h: 10 })).toBe(false);
    expect(overlaps({ x: 0, y: 0, w: 0, h: 10 }, { x: 0, y: 0, w: 10, h: 10 })).toBe(false);
  });
});

describe('on_collide', () => {
  it('fires once when a pair starts to overlap, again only after they separate', () => {
    const hits: string[] = [];
    const ball = newBody('main.field.ball', 'main.field.ball');
    const wall = newBody('main.field.wall', 'main.field.wall');
    const bn = node(0, 0), wn = node(50, 0);
    setBodyNode(ball, bn);
    setBodyNode(wall, wn);
    const owner = {};
    setRules(owner, [{ a: 'ball', b: 'wall', run: () => hits.push('hit') }], (fn) => (fn as () => void)());
    check();
    expect(hits).toEqual([]);
    bn.moveTo(45, 0);
    check();
    check();
    expect(hits).toEqual(['hit']);
    bn.moveTo(0, 0);
    check();
    bn.moveTo(45, 0);
    check();
    expect(hits).toEqual(['hit', 'hit']);
    clearRules(owner);
  });

  it('counts every copy of a container, ignores hidden ones and its own children', () => {
    const hits: number[] = [];
    const comet = newBody('home.field.comet', 'home.field.comet');
    const part = newBody('home.field.comet.head', 'home.field.comet.head');
    const gates = [0, 1, 2].map(() => newBody('home.field.gate', 'home.field.gate'));
    setBodyNode(comet, node(100, 0));
    setBodyNode(part, node(100, 0));
    gates.forEach((g, i) => setBodyNode(g, node(i * 100, 0)));
    setRules({}, [{ a: 'comet', b: 'gate', run: () => hits.push(1) }], (fn) => (fn as () => void)());
    check();
    expect(hits).toEqual([1]); // only gate 1 overlaps
    setBodyNode(gates[1], null); // hidden
    gates[2].node = null;
    check();
    expect(hits).toEqual([1]);
  });

  it('accepts Refs and dotted paths', () => {
    const hits: number[] = [];
    const a = newBody('main.box.a', 'main.box.a');
    const b = newBody('main.b', 'main.b');
    setBodyNode(a, node(0, 0));
    setBodyNode(b, node(5, 5));
    setRules({}, [{ a: { path: 'box.a' }, b: 'main.b', run: () => hits.push(1) }], (fn) => (fn as () => void)());
    check();
    expect(hits).toEqual([1]);
  });
});
