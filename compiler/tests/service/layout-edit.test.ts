import { describe, expect, it } from 'vitest';
import { compile, service } from '../../src';

const APP = `main app:
  size: max, auto
  children:
    header
    body
    footer

header:
  text: "Top"

body:
  color: white
  children:
    row(1)
    row(2)

footer:
  size: auto, 10

row(n):
  text: "Row {n}"

box:
  size: 10
`;

function move(src: string, req: service.MoveRequest): string {
  const r = service.moveContainer(src, req);
  if (!r.ok) throw new Error(r.error);
  return r.text;
}

describe('moveContainer', () => {
  it('reorders within the same list', () => {
    const out = move(APP, { child: 'header', from: 'app', target: 'body', targetParent: 'app', where: 'after' });
    expect(out).toContain('children:\n    body\n    header\n    footer');
    expect(move(APP, { child: 'footer', from: 'app', target: 'header', targetParent: 'app', where: 'before' })).toContain('children:\n    footer\n    header\n    body');
  });

  it('dropping in place changes nothing', () => {
    expect(move(APP, { child: 'header', from: 'app', target: 'body', targetParent: 'app', where: 'before' })).toBe(APP);
  });

  it('moves into another container, keeping call arguments', () => {
    const out = move(APP, { child: 'row', from: 'body', target: 'footer', targetParent: 'app', where: 'after' });
    expect(out).toContain('children:\n    header\n    body\n    footer\n    row(1)');
    expect(out).toContain('children:\n    row(2)');
  });

  it('drops inside a container without children by adding a children line', () => {
    const out = move(APP, { child: 'footer', from: 'app', target: 'body', where: 'inside' });
    expect(out).toContain('children:\n    header\n    body\n');
    expect(out).toContain('children:\n    row(1)\n    row(2)\n    footer');
    const out2 = move(APP.replace('    footer\n\nheader:', '    footer\n    box\n\nheader:'), { child: 'box', from: 'app', target: 'footer', where: 'inside' });
    expect(out2).toMatch(/footer:\n  size: auto, 10\n  children:\n    box/);
    expect(compile(out2).diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
  });

  it('rewrites children blocks one name per line', () => {
    const src = 'main app:\n  children:\n    header\n    body\n    footer\n\nheader:\n  size: auto, 10\n\nbody:\n  size: auto, 10\n  children:\n    note\n\nfooter:\n  size: auto, 10\n\nnote:\n  text: "x"\n';
    const out = move(src, { child: 'footer', from: 'app', target: 'header', targetParent: 'app', where: 'before' });
    expect(out).toContain('  children:\n    footer\n    header\n    body\n\n');
    const out2 = move(src, { child: 'footer', from: 'app', target: 'body', where: 'inside' });
    expect(out2).toContain('main app:\n  children:\n    header\n    body\n\n');
    expect(out2).toContain('body:\n  size: auto, 10\n  children:\n    note\n    footer\n');
    expect(compile(out2).diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
    // the last child moved out leaves an empty list
    const out3 = move(out2, { child: 'note', from: 'body', target: 'footer', where: 'inside' });
    expect(out3).toContain('footer:\n  size: auto, 10\n  children:\n    note\n');
    const out4 = move(src.replace('  children:\n    note\n', ''), { child: 'header', from: 'app', target: 'footer', where: 'inside' });
    expect(compile(out4).diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
    // a text container can't hold children, in the new names too
    expect(service.moveContainer(src, { child: 'footer', from: 'app', target: 'note', where: 'inside' }).ok).toBe(false);
  });

  it('refuses text containers as drop targets and unknown names', () => {
    expect(service.moveContainer(APP, { child: 'footer', from: 'app', target: 'header', where: 'inside' }).ok).toBe(false);
    expect(service.moveContainer(APP, { child: 'nope', from: 'app', target: 'body', targetParent: 'app', where: 'after' }).ok).toBe(false);
    expect(service.moveContainer(APP, { child: 'header', from: 'app', target: 'header', where: 'inside' }).ok).toBe(false);
  });

  it('the result still compiles', () => {
    const out = move(APP, { child: 'header', from: 'app', target: 'footer', targetParent: 'app', where: 'after' });
    expect(compile(out).diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
  });
});

describe('setAttribute', () => {
  it('replaces, adds before children, and removes', () => {
    const set = (src: string, c: string, a: string, v: string | null) => {
      const r = service.setAttribute(src, c, a, v);
      if (!r.ok) throw new Error(r.error);
      return r.text;
    };
    expect(set(APP, 'footer', 'size', 'auto, 20')).toContain('footer:\n  size: auto, 20\n');
    expect(set(APP, 'body', 'space_between', '8')).toContain('body:\n  color: white\n  space_between: 8\n  children:\n    row(1)\n    row(2)');
    expect(set(APP, 'footer', 'space_around', '16')).toContain('footer:\n  size: auto, 10\n  space_around: 16\n');
    expect(set(APP, 'body', 'color', null)).toContain('body:\n  children:\n    row(1)\n    row(2)');
    expect(set(APP, 'row', 'space_inside', '4')).toContain('row(n):\n  text: "Row {n}"\n  space_inside: 4\n');
    expect(compile(set(APP, 'row', 'space_inside', '4')).diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
  });
  it('layout bar values compile (arrange, place, spacing)', () => {
    let src = APP;
    for (const [a, v] of [['arrange', 'row, top, left'], ['place', 'bottom right'], ['space_between', '8'], ['space_around', '16'], ['space_inside', '4']] as const) {
      const r = service.setAttribute(src, 'body', a, v);
      if (!r.ok) throw new Error(r.error);
      src = r.text;
    }
    expect(compile(src).diagnostics).toEqual([]);
    expect(service.containerAttributes(src, 'body')?.arrange).toBe('row, top, left');
  });
  it('reads attributes and snaps spacing', () => {
    expect(service.containerAttributes(APP, 'body')).toEqual({ color: 'white', children: 'row(1)\n    row(2)' });
    expect(service.snapSpacing(13)).toBe(12);
    expect(service.snapSpacing(0.0001)).toBe(0);
  });
});
