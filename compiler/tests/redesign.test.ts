/** The 2027 redesign (docs/REDESIGN.md): new grammar and attributes. */
import { describe, expect, it } from 'vitest';
import { compile } from '../src/index';
import { tokenize } from '../src/lexer';
import { typecheckApp } from './helpers/typecheck';

function out(src: string, check = true): string {
  const r = compile(src, { fileName: 'main.vi' });
  const errs = r.diagnostics.filter((d) => d.severity === 'error');
  expect(errs).toEqual([]);
  const app = r.files['App.tsx']!;
  if (check) expect(typecheckApp(app)).toEqual([]);
  return app;
}
function warnings(src: string): string[] {
  return compile(src, { fileName: 'main.vi' }).diagnostics.map((d) => `${d.code}: ${d.message}`);
}

describe('comments and assets', () => {
  it('# runs to the end of the line', () => {
    const t = tokenize('a = 1 # the count\n# whole line\nb = 2');
    expect(t.filter((x) => x.type === 'number').map((x) => x.value)).toEqual([1, 2]);
  });
  it('@name is an asset path', () => {
    const t = tokenize('x: @cat.png\ny: @sounds/jump.mp3');
    expect(t.filter((x) => x.type === 'path').map((x) => x.value)).toEqual(['assets/cat.png', 'assets/sounds/jump.mp3']);
  });
});

describe('children by indentation', () => {
  const src = [
    'main home:',
    '  children:',
    '    title:',
    '      text: "Hi"',
    '    footer',
    '    card(3)',
    '',
    'footer:',
    '  color: blue',
    '',
    'card(n):',
    '  text: "{n}"',
  ].join('\n');
  it('defines inline children, uses named ones and calls', () => {
    const app = out(src);
    expect(app).toContain('function Title');
    expect(app).toMatch(/<Footer \/>/);
    expect(app).toMatch(/<Card n=\{3\} \/>|Card\(/);
  });
  it('nested inline children reach each other by name', () => {
    out(['main home:', '  children:', '    row:', '      children:', '        a:', '          color: red', '        b:', '          color: blue'].join('\n'));
  });
});

describe('event actions', () => {
  it('an inline assignment is an action', () => {
    const app = out(['count = 0', 'main home:', '  on_tap: count = count + 1'].join('\n'));
    expect(app).toContain('S.count = S.count + 1;');
  });
  it('a block of actions', () => {
    const app = out(['count = 0', 'main home:', '  on_tap:', '    count = count + 1', '    wait(1 second)', '    count = 0'].join('\n'));
    expect(app).toMatch(/async \(\) => \{/);
  });
  it('on_swipe directions', () => {
    const app = out(['main home:', '  on_swipe:', '    left: go_back()', '    up:', '      print("up")'].join('\n'));
    expect(app).toContain('on_swipe_left');
    expect(app).toContain('on_swipe_up');
  });
  it('on_hit pairs', () => {
    const app = out(['score = 0', 'main home:', '  children:', '    ball:', '      size: 10', '    wall:', '      size: 10', '  on_hit:', '    ball, wall: score = score + 1'].join('\n'));
    expect(app).toContain("on_collide: [{ a: 'ball', b: 'wall'");
  });
});

describe('no local imports', () => {
  it('names from other project files are visible without an import', () => {
    const r = compile('main home:\n  children:\n    header\n', {
      fileName: 'src/main.vi',
      files: { 'src/components/header.vi': 'header:\n  text: "Top"\n' },
      listFiles: () => ['src/main.vi', 'src/components/header.vi'],
    });
    expect(r.diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
    expect(r.files['App.tsx']).toContain('function Header');
  });
  it('a name defined in two files is an error', () => {
    const r = compile('main home:\n  color: red\n', {
      fileName: 'src/main.vi',
      files: { 'src/a.vi': 'x:\n  color: red\n', 'src/b.vi': 'x:\n  color: blue\n' },
      listFiles: () => ['src/main.vi', 'src/a.vi', 'src/b.vi'],
    });
    expect(r.diagnostics.some((d) => d.code === 'link/duplicate-name')).toBe(true);
  });
});

describe('new attributes', () => {
  const lines = (...l: string[]) => l.join('\n');
  it('compile without unknown-attribute warnings', () => {
    const src = lines(
      'name = ""',
      'main home:',
      '  size: 100, 50',
      '  space_inside: 16, top 32',
      '  space_between: 8',
      '  space_around: left right 20, top bottom 8',
      '  arrange: row, center, spread',
      '  text: "Hi"',
      '  text_style: 28, bold, white, "Georgia"',
      '  image: @cat.png, fill, blurred',
      '  shape: rounded',
      '  outline: 2, black',
      '  shadow: true',
      '  see_through: 20',
      '  flip: 180',
      '  tilt: 20',
      '  animate: 0.3 seconds',
      '  visible: true',
      '  children:',
      '    save:',
      '      button: "Save"',
      '      on_tap: print("saved")',
      '    who:',
      '      input: "Your name"',
      '      on_change: name = who.text',
      '      on_submit: print(name)',
      '    help:',
      '      link: "https://example.com"',
      '    star:',
      '      icon: heart',
      '      place: bottom right',
    );
    const ws = warnings(src);
    expect(ws.filter((w) => w.startsWith('codegen/unknown'))).toEqual([]);
    const app = out(src);
    expect(app).toContain("space_inside: [16, { top: 32 }]");
    expect(app).toContain("space_around: { 'left right': 20, 'top bottom': 8 }");
    expect(app).toContain("arrange: ['row', 'center', 'spread']");
    expect(app).toContain("image: [require('./assets/cat.png'), 'fill', 'blurred']");
    expect(app).toContain("text_style: [28, 'bold', 'white', 'Georgia']");
  });
  it('repeat: item in list, index, at()', () => {
    const app = out(lines(
      'tasks = ["a", "b"]',
      'main home:',
      '  children:',
      '    row:',
      '      repeat: task in tasks',
      '      text: "{index}: {task}"',
      '      on_tap: row.at(0).color = red',
    ));
    expect(app).toContain("repeat_by: vi.get(S.tasks, 'count')");
    expect(app).toContain('S.tasks[ctx.index]');
    expect(app).toContain('${vi.str(ctx.index)}');
    expect(app).toContain(".at(0)");
  });
  it('a grid with x and y', () => {
    const app = out(lines('main home:', '  children:', '    cell:', '      repeat: 3, 3', '      text: "{x},{y}"'));
    expect(app).toContain('repeat_by: [3, 3]');
    expect(app).toContain('ctx.x');
  });
  it('list helpers and device words', () => {
    const app = out(lines(
      'items = [1, 2]',
      'f():',
      '  print(items.count, items.first, items.last, items.has(2))',
      '  items.clear()',
      '  if phone:',
      '    print("small")',
      'main home:',
      '  on_tap: f()',
    ));
    expect(app).toContain("vi.get(S.items, 'count')");
    expect(app).toContain('vi.indexOf(S.items, 2) >= 0');
    expect(app).toContain('vi.clear(S.items)');
    expect(app).toContain("vi.device('phone')");
  });
  it('go_to with values and a transition, play loop, stop(sounds), wait', () => {
    const app = out(lines(
      'tasks = ["a"]',
      'main home:',
      '  on_tap:',
      '    play(@music.mp3, loop)',
      '    wait(1 second)',
      '    stop(sounds)',
      '    go_to(details(tasks[0]), fade)',
      'details(task):',
      '  text: task',
    ));
    expect(app).toContain("vi.play(require('./assets/music.mp3'), 'loop')");
    expect(app).toContain('await vi.wait(1)');
    expect(app).toContain('vi.stopSounds()');
    expect(app).toContain("vi.goTo('details', 'fade', { task: S.tasks[0] })");
    expect(app).toMatch(/details: Details/);
  });
  it('play / pause / stop on a container that holds video, with loop and volume', () => {
    const src = lines(
      'main home:',
      '  children:',
      '    clip:',
      '      video: @intro.mp4',
      '      loop: true',
      '      volume: 50',
      '    go:',
      '      on_tap: play(clip)',
      '    hold:',
      '      on_tap: pause(clip)',
      '    back:',
      '      on_tap: stop(clip)',
    );
    const app = out(src);
    expect(app).toContain("vi.play(vi.ref('home').child('clip'))");
    expect(app).toContain("vi.pause(vi.ref('home').child('clip'))");
    expect(app).toContain("vi.stop(vi.ref('home').child('clip'))");
    expect(app).not.toContain('stopSounds');
    expect(warnings(src)).toEqual([]);
  });
});

export { out, warnings };

describe('removed and internal names', () => {
  it('old names are unknown attributes and are left out', () => {
    const src = 'main a:\n  text_content: "Hi"\n  on_click: go()\n  width: 50\n\ngo():\n  print(1)\n';
    const r = compile(src);
    expect(r.diagnostics.map((d) => [d.code, d.line, d.message])).toEqual([
      ['codegen/unknown-attribute', 2, "Unknown attribute 'text_content'"],
      ['codegen/unknown-attribute', 3, "Unknown attribute 'on_click'"],
      ['codegen/unknown-attribute', 4, "Unknown attribute 'width'"],
    ]);
    expect(r.files['App.tsx']).not.toContain('text_content');
  });

  it('names the compiler writes itself (repeat_by, on_collide, on_swipe_left) are unknown when written by hand', () => {
    const r = compile('main a:\n  repeat_by: 3\n  on_swipe_left: go()\n\ngo():\n  print(1)\n');
    expect(r.diagnostics.map((d) => d.message)).toEqual(["Unknown attribute 'repeat_by'", "Unknown attribute 'on_swipe_left'"]);
  });

  it('new forms the compiler rewrites inside (on_hit, on_swipe, repeat) never warn', () => {
    const src = [
      'tasks = ["a"]',
      'main a:',
      '  on_swipe:',
      '    left: go()',
      '  on_hit:',
      '    a, b: go()',
      '  children:',
      '    b',
      '    row',
      '',
      'b:',
      '  size: 10',
      '',
      'row:',
      '  repeat: task in tasks',
      '  text: task',
      '',
      'go():',
      '  print(1)',
    ].join('\n');
    expect(compile(src).diagnostics).toEqual([]);
  });
});
