import { describe, expect, it } from 'vitest';
import { compile, service } from '../../src';

const APP = `main app:
  width: max
  children: [header, body, footer]

header:
  text_content: "Top"

body:
  color: white
  children: [row(1), row(2)]

footer:
  height: 10

row(n):
  text_content: "Row {n}"

box:
  width: 10
`;

function move(src: string, req: service.MoveRequest): string {
  const r = service.moveContainer(src, req);
  if (!r.ok) throw new Error(r.error);
  return r.text;
}

describe('moveContainer', () => {
  it('reorders within the same list', () => {
    const out = move(APP, { child: 'header', from: 'app', target: 'body', targetParent: 'app', where: 'after' });
    expect(out).toContain('children: [body, header, footer]');
    expect(move(APP, { child: 'footer', from: 'app', target: 'header', targetParent: 'app', where: 'before' })).toContain('children: [footer, header, body]');
  });

  it('dropping in place changes nothing', () => {
    expect(move(APP, { child: 'header', from: 'app', target: 'body', targetParent: 'app', where: 'before' })).toBe(APP);
  });

  it('moves into another container, keeping call arguments', () => {
    const out = move(APP, { child: 'row', from: 'body', target: 'footer', targetParent: 'app', where: 'after' });
    expect(out).toContain('children: [header, body, footer, row(1)]');
    expect(out).toContain('children: [row(2)]');
  });

  it('drops inside a container without children by adding a children line', () => {
    const out = move(APP, { child: 'footer', from: 'app', target: 'body', where: 'inside' });
    expect(out).toContain('children: [header, body]');
    expect(out).toContain('children: [row(1), row(2), footer]');
    const out2 = move(APP.replace('children: [header, body, footer]', 'children: [header, body, footer, box]'), { child: 'box', from: 'app', target: 'footer', where: 'inside' });
    expect(out2).toMatch(/footer:\n  height: 10\n  children: \[box\]/);
    expect(compile(out2).diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
  });

  it('keeps multi-line lists multi-line', () => {
    const src = APP.replace('children: [header, body, footer]', 'children: [\n    header,\n    body,\n    footer\n  ]');
    const out = move(src, { child: 'footer', from: 'app', target: 'header', targetParent: 'app', where: 'before' });
    expect(out).toContain('children: [\n    footer,\n    header,\n    body\n  ]');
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
    expect(set(APP, 'footer', 'height', '20')).toContain('footer:\n  height: 20\n');
    expect(set(APP, 'body', 'children_padding', '8')).toContain('body:\n  color: white\n  children_padding: 8\n  children: [row(1), row(2)]');
    expect(set(APP, 'footer', 'margin', '16')).toContain('footer:\n  height: 10\n  margin: 16\n');
    expect(set(APP, 'body', 'color', null)).toContain('body:\n  children: [row(1), row(2)]');
    expect(set(APP, 'row', 'self_padding_top', '4')).toContain('row(n):\n  text_content: "Row {n}"\n  self_padding_top: 4\n');
    expect(compile(set(APP, 'row', 'self_padding_top', '4')).diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
  });
  it('layout bar values compile (alignment pairs, direction, spacing)', () => {
    let src = APP;
    for (const [a, v] of [['align_children', 'top, left'], ['align_self', 'bottom, right'], ['children_direction', 'row'], ['children_padding', '8'], ['margin', '16'], ['self_padding_top', '4'], ['self_padding_left', '4']] as const) {
      const r = service.setAttribute(src, 'body', a, v);
      if (!r.ok) throw new Error(r.error);
      src = r.text;
    }
    expect(compile(src).diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
    expect(service.containerAttributes(src, 'body')?.align_children).toBe('top, left');
  });
  it('reads attributes and snaps spacing', () => {
    expect(service.containerAttributes(APP, 'body')).toEqual({ color: 'white', children: '[row(1), row(2)]' });
    expect(service.snapSpacing(13)).toBe(12);
    expect(service.snapSpacing(0.0001)).toBe(0);
  });
});
