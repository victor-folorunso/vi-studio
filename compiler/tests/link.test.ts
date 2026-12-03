import { describe, expect, it } from 'vitest';
import { compile } from '../src/index';
import { syntaxErrors, typecheckApp } from './helpers/typecheck';

const errors = (r: ReturnType<typeof compile>) => r.diagnostics.filter((d) => d.severity === 'error');

describe('multi-file projects', () => {
  const files: Record<string, string> = {
    'src/lib/helpers.vi': 'greeting = "Hi"\n\nshout(text):\n  return text + "!"\n',
    'src/widgets.vi': 'card:\n  size: max, 20\n  text: shout(greeting)\n  color: blue[100]\n\nbadge:\n  size: 10, 5\n',
  };
  const project = (main: string, more: Record<string, string> = {}) => {
    const all = { ...files, ...more, 'src/main.vi': main };
    return compile(main, { fileName: 'src/main.vi', files: all, listFiles: () => Object.keys(all) });
  };

  it('every file of the project sees every name, with no imports', () => {
    const r = project('main main_screen:\n  children:\n    card\n');
    expect(errors(r)).toEqual([]);
    expect(r.imports).toEqual(['src/lib/helpers.vi', 'src/widgets.vi']);
    const out = r.files['App.tsx']!;
    expect(out).toContain('function Card()');
    expect(out).toContain('function shout(text: any)');
    expect(out).toContain("greeting: 'Hi'");
    expect(syntaxErrors(out)).toEqual([]);
    expect(typecheckApp(out)).toEqual([]);
  });

  it('an import of a project file is an error that says to remove it', () => {
    const r = project('from widgets.vi import card\nmain s:\n  children:\n    card\n');
    expect(errors(r)).toEqual([expect.objectContaining({ code: 'link/local-import', line: 1, file: 'src/main.vi' })]);
    expect(errors(r)[0]!.message).toContain('need no import');
  });

  it('reports a name defined in two files, in both files', () => {
    const r = project('card:\n  size: 1, auto\nmain s:\n  children:\n    card\n');
    const dup = errors(r).filter((d) => d.code === 'link/duplicate-name');
    expect(dup.map((d) => d.file).sort()).toEqual(['src/main.vi', 'src/widgets.vi']);
  });

  it('points errors inside another file at that file', () => {
    const r = project('main s:\n  children:\n    part\n', { 'src/parts.vi': 'part:\n  size: 10, auto\n  on_tap: missing_fn()\n' });
    expect(errors(r)).toEqual([expect.objectContaining({ code: 'codegen/unknown-function', file: 'src/parts.vi', line: 3 })]);
  });

  it('warns about URL imports', () => {
    const r = compile('from "https://example.com/x.vi" import *\nmain s:\n  size: 1, auto\n');
    expect(r.diagnostics).toEqual([expect.objectContaining({ code: 'link/url-import', severity: 'warning' })]);
  });
});

describe('console programs (main function)', () => {
  const src = 'total = 0\n\nmain sum_up():\n  for n in range(1, 4):\n    total = total + n\n  print("Sum is", total)\n';

  it('compiles to a ViConsole app and a plain-JS console script', () => {
    const r = compile(src);
    expect(errors(r)).toEqual([]);
    expect(r.kind).toBe('console');
    const app = r.files['App.tsx']!;
    expect(app).toContain('import { vi, Box, ViConsole, type Ctx, type Ref }');
    expect(app).toContain('return <ViConsole run={sum_up} config={CONFIG} />;');
    expect(app).toContain("vi.print('Sum is', S.total);");
    expect(typecheckApp(app)).toEqual([]);
    const js = r.files['console.js']!;
    expect(js).not.toContain(': any');
    expect(js).toContain('return sum_up();');
  });

  it('runs: the console script prints through vi.print', async () => {
    const js = compile(src).files['console.js']!;
    const lines: string[] = [];
    const vi = {
      state: (s: object) => s, config: (c: object) => c, range: (a: number, b: number) => Array.from({ length: b - a }, (_, i) => a + i),
      print: (...v: unknown[]) => lines.push(v.join(' ')),
    };
    const AsyncFunction = Object.getPrototypeOf(async () => {}).constructor;
    await new AsyncFunction('vi', js)(vi);
    expect(lines).toEqual(['Sum is 6']);
  });

  it('a main function next to a main container runs at start', () => {
    const r = compile('main setup():\n  print("hi")\nmain s:\n  size: 1, auto\n');
    expect(r.kind).toBe('app');
    expect(r.files['App.tsx']).toContain('config={CONFIG} start={setup} />');
  });

  it('rejects parameters on the main function and a second main function', () => {
    expect(errors(compile('main go(x):\n  print(x)\n'))).toEqual([expect.objectContaining({ code: 'codegen/main-function' })]);
    expect(errors(compile('main a():\n  print(1)\nmain b():\n  print(2)\n'))).toEqual([expect.objectContaining({ code: 'parse/duplicate-main' })]);
  });

  it('says what to do when nothing can run', () => {
    expect(errors(compile('x = 1\n'))).toEqual([expect.objectContaining({ code: 'codegen/missing-main', message: expect.stringContaining('main start():') })]);
  });
});

describe('autoMain (Learn snippets)', () => {
  it('starts from the root container', () => {
    const r = compile('title:\n  text: "Hi"\n\nscreen:\n  children:\n    title\n', { autoMain: true });
    expect(errors(r)).toEqual([]);
    expect(r.files['App.tsx']).toContain('main={Screen}');
  });

  it('runs the last parameterless function as a console program', () => {
    const r = compile('double(x):\n  return x * 2\n\nshow():\n  print(double(21))\n', { autoMain: true });
    expect(r.kind).toBe('console');
    expect(r.files['App.tsx']).toContain('run={show}');
  });

  it('is off by default', () => {
    expect(compile('screen:\n  size: 1, auto\n').ok).toBe(false);
  });
});

describe('library files', () => {
  it('a project file other than the entry needs no main', () => {
    const lib = 'card:\n  size: max, auto\n';
    expect(compile(lib, { fileName: 'src/widgets.vi' }).diagnostics.some((d) => d.code === 'codegen/missing-main')).toBe(true);
    const r = compile(lib, { fileName: 'src/widgets.vi', library: true });
    expect(r.diagnostics).toEqual([]);
    expect(r.ok).toBe(true);
    expect(r.kind).toBeNull();
  });
});

describe('config in its own file', () => {
  const CONFIG = 'config:\n  name: "Shop"\n  version: "2.0.0"\n  splash:\n    color: white\n    time: 1 second\n';
  const project = (main: string, more: Record<string, string> = { 'src/config.vi': CONFIG }) => {
    const all = { ...more, 'src/main.vi': main };
    return compile(main, { fileName: 'src/main.vi', files: all, listFiles: () => Object.keys(all) });
  };

  it('a config: in src/config.vi becomes the app config', () => {
    const r = project('main app:\n  text: config.name\n');
    expect(r.diagnostics).toEqual([]);
    expect(r.program && r.ok).toBeTruthy();
    expect(r.files['App.tsx']).toContain("name: 'Shop'");
    expect(r.files['App.tsx']).toMatch(/splash: \{\s+color: 'white'/);
  });

  it("merges with the main file's config: the main file wins, with a warning per key set twice", () => {
    const r = project('config:\n  name: "Shop Dev"\n  splash:\n    color: black\n\nmain app:\n  size: max, auto\n');
    expect(errors(r)).toEqual([]);
    const app = r.files['App.tsx']!;
    expect(app).toContain("name: 'Shop Dev'");
    expect(app).toContain("version: '2.0.0'");
    expect(app).toMatch(/splash: \{\s+color: 'black',\s+time: 1,\s+\}/);
    expect(r.diagnostics.map((d) => [d.code, d.line, d.message])).toEqual([
      ['link/config-override', 2, "'name' is also set in src/config.vi; the value here is used"],
      ['link/config-override', 4, "'color' is also set in src/config.vi; the value here is used"],
    ]);
  });

  it('two other files with a config: is warned about, the first one wins', () => {
    const r = project('main app:\n  size: max, auto\n', { 'src/config.vi': CONFIG, 'src/extra.vi': 'config:\n  name: "Other"\n  icon: @icon.png\n' });
    expect(errors(r)).toEqual([]);
    expect(r.diagnostics).toEqual([
      expect.objectContaining({ code: 'link/config-twice', file: 'src/extra.vi', line: 1, message: expect.stringContaining('src/extra.vi and src/config.vi both have a config: block') }),
    ]);
    expect(r.files['App.tsx']).toContain("name: 'Shop'");
    expect(r.files['App.tsx']).toContain("icon: require('./assets/icon.png')");
  });

  it('a file with only config: compiles as a library (no "nothing to run")', () => {
    const r = compile(CONFIG, { fileName: 'src/config.vi', library: true });
    expect(r.diagnostics).toEqual([]);
  });
});

describe('timers: every() and stop()', () => {
  const SRC = 'y = 0\nloop = 0\n\nstep():\n  y = y + 1\n  if (y > 10):\n    stop(loop)\n\nstart():\n  loop = every(0.03 seconds, step())\n\nmain app:\n  on_tap: start()\n  text: "{y}"\n';

  it('compiles to vi.every with the action as a handler, and stops old timers when the app reloads', () => {
    const r = compile(SRC);
    expect(r.diagnostics.filter((d) => d.code !== 'codegen/renamed')).toEqual([]);
    const app = r.files['App.tsx']!;
    expect(app).toContain('S.loop = vi.every(0.03, () => step());');
    expect(app).toContain('vi.stop(S.loop);');
    expect(app).toMatch(/from '\.\/vi\/runtime';\n\nvi\.stopTimers\(\);\n/);
    expect(syntaxErrors(app)).toEqual([]);
    expect(typecheckApp(app)).toEqual([]);
  });

  it('accepts a list of actions and a bare function name; apps without every() do not stop timers', () => {
    const r = compile('n = 0\na():\n  n = n + 1\nb():\n  n = n - 1\nmain app:\n  on_tap: every(1 second, [a(), b()])\n  on_hold: every(2 seconds, a)\n');
    expect(r.diagnostics.filter((d) => d.code !== 'codegen/renamed')).toEqual([]);
    expect(r.files['App.tsx']).toContain('vi.every(1, () => { a(); b(); })');
    expect(r.files['App.tsx']).toContain('vi.every(2, () => a())');
    expect(compile('main app:\n  size: 1, auto\n').files['App.tsx']).not.toContain('stopTimers');
  });
});
