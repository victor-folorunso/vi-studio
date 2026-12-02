import { describe, expect, it } from 'vitest';
import { compile, normalizeImportPath, rewriteImports, scanImports } from '../src/index';
import { syntaxErrors, typecheckApp } from './helpers/typecheck';

const errors = (r: ReturnType<typeof compile>) => r.diagnostics.filter((d) => d.severity === 'error');

describe('import paths', () => {
  it('normalises separators, leading slashes and the extension', () => {
    expect(normalizeImportPath('lib\\\\helpers.vi')).toBe('lib/helpers.vi');
    expect(normalizeImportPath('\\\\lib\\\\x')).toBe('lib/x.vi');
    expect(normalizeImportPath('"./a/../b/c.vi"')).toBe('b/c.vi');
    expect(normalizeImportPath('"https://x.com/a.vi"')).toBeNull();
  });

  it('scans imports from source text, even broken source', () => {
    const src = 'from lib\\\\helpers.vi import *\nimport theme.vi\nfrom widgets import card, badge <# c #>\nmain s:\n  oops oops\n';
    expect(scanImports(src)).toEqual(['lib/helpers.vi', 'theme.vi', 'widgets.vi']);
  });
});

describe('multi-file projects', () => {
  const files = {
    'lib/helpers.vi': 'greeting = "Hi"\n\nshout(text):\n  return text + "!"\n',
    'widgets.vi': 'from lib/helpers.vi import *\n\ncard:\n  width: max\n  height: 20\n  text_content: shout(greeting)\n  color: blue[100]\n\nbadge:\n  width: 10\n  height: 5\n',
  };

  it('merges imported containers, functions and variables (transitively)', () => {
    const r = compile('from widgets.vi import card\n\nmain main_screen:\n  children: [card]\n', { files });
    expect(errors(r)).toEqual([]);
    expect(r.imports).toEqual(['widgets.vi', 'lib/helpers.vi']);
    const out = r.files['App.tsx']!;
    expect(out).toContain('function Card()');
    expect(out).toContain('function shout(text: any)');
    expect(out).toContain("greeting: 'Hi'");
    expect(syntaxErrors(out)).toEqual([]);
    expect(typecheckApp(out)).toEqual([]);
  });

  it('accepts backslash paths, a reader function and cycles', () => {
    const cyc = { 'a.vi': 'from b.vi import *\na_box:\n  width: 10\n', 'b.vi': 'from a.vi import *\nb_box:\n  width: 10\n' };
    const r = compile('from \\\\a.vi import *\nmain s:\n  children: [a_box, b_box]\n', { files: (p) => cyc[p as keyof typeof cyc] });
    expect(errors(r)).toEqual([]);
  });

  it('reports a missing file at the import line', () => {
    const r = compile('x = 1\nfrom nowhere.vi import *\nmain s:\n  width: 1\n', { files });
    expect(errors(r)).toEqual([expect.objectContaining({ code: 'link/missing-file', line: 2, file: 'main.vi' })]);
    expect(r.ok).toBe(false);
  });

  it('reports a missing named item', () => {
    const r = compile('from widgets.vi import card, sticker\nmain s:\n  children: [card]\n', { files });
    expect(errors(r)).toEqual([expect.objectContaining({ code: 'link/missing-item', message: "'sticker' is not defined in widgets.vi" })]);
  });

  it('reports a name defined in two files', () => {
    const r = compile('from widgets.vi import *\ncard:\n  width: 1\nmain s:\n  children: [card]\n', { files });
    expect(errors(r)).toContainEqual(expect.objectContaining({ code: 'link/duplicate-name' }));
  });

  it('points errors inside an imported file at that file', () => {
    const bad = { 'parts.vi': 'part:\n  width: 10\n  on_click: missing_fn()\n' };
    const r = compile('from parts.vi import *\nmain s:\n  children: [part]\n', { files: bad });
    expect(errors(r)).toEqual([expect.objectContaining({ code: 'codegen/unknown-function', file: 'parts.vi', line: 3 })]);
    const broken = compile('import parts.vi\nmain s:\n  width: 1\n', { files: { 'parts.vi': 'part:\n  width: (\n' } });
    expect(errors(broken).map((d) => d.file)).toEqual(['parts.vi', 'main.vi']);
  });

  it('warns about URL imports', () => {
    const r = compile('from "https://example.com/x.vi" import *\nmain s:\n  width: 1\n');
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
    const r = compile('main setup():\n  print("hi")\nmain s:\n  width: 1\n');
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
    const r = compile('title:\n  text_content: "Hi"\n\nscreen:\n  children: [title]\n', { autoMain: true });
    expect(errors(r)).toEqual([]);
    expect(r.files['App.tsx']).toContain('main={Screen}');
  });

  it('runs the last parameterless function as a console program', () => {
    const r = compile('double(x):\n  return x * 2\n\nshow():\n  print(double(21))\n', { autoMain: true });
    expect(r.kind).toBe('console');
    expect(r.files['App.tsx']).toContain('run={show}');
  });

  it('is off by default', () => {
    expect(compile('screen:\n  width: 1\n').ok).toBe(false);
  });
});

describe('library files', () => {
  it('a file other files import needs no main', () => {
    const lib = 'card:\n  width: max\n';
    expect(compile(lib, { fileName: 'widgets.vi' }).diagnostics.some((d) => d.code === 'codegen/missing-main')).toBe(true);
    const r = compile(lib, { fileName: 'widgets.vi', library: true });
    expect(r.diagnostics).toEqual([]);
    expect(r.ok).toBe(true);
    expect(r.kind).toBeNull();
  });

  it('named imports still bring helpers for codegen, but the file cannot use them', () => {
    const files = { 'w.vi': 'card:\n  text_content: label()\n\nlabel():\n  return "hi"\n' };
    const ok = compile('from w.vi import card\nmain s:\n  children: [card]\n', { files });
    expect(ok.diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
    const bad = compile('from w.vi import card\nmain s:\n  children: [card]\n  text_content: label()\n', { files });
    expect(bad.diagnostics.map((d) => d.code)).toContain('link/not-imported');
  });
});

describe('rewriting imports after a move', () => {
  it('points import lines at the new paths and keeps each line\'s style', () => {
    const src = 'from lib\\cards.vi import card\nfrom lib/cards import badge\nimport "lib/theme.vi"\nfrom other.vi import *\n\nmain s:\n  children: [card]\n';
    const moves = new Map([['lib/cards.vi', 'ui/cards.vi'], ['lib/theme.vi', 'ui/theme.vi']]);
    expect(rewriteImports(src, moves)).toBe('from ui\\cards.vi import card\nfrom ui/cards import badge\nimport "ui/theme.vi"\nfrom other.vi import *\n\nmain s:\n  children: [card]\n');
    expect(rewriteImports('from other.vi import *\n', moves)).toBeNull();
  });
});

describe('config in its own file', () => {
  const CONFIG = 'config:\n  app_name: "Shop"\n  version: "2.0.0"\n  splash:\n    color: white\n    duration: 1\n';
  const MAIN = 'import config.vi\n\nmain app:\n  text_content: config.app_name\n';

  it('a config: in an imported file becomes the app config', () => {
    const r = compile(MAIN, { files: { 'config.vi': CONFIG } });
    expect(r.diagnostics).toEqual([]);
    expect(r.program && r.ok).toBeTruthy();
    expect(r.files['App.tsx']).toContain("app_name: 'Shop'");
    expect(r.files['App.tsx']).toMatch(/splash: \{\s+color: 'white'/);
  });

  it("merges with the main file's config: the main file wins, with a warning per key set twice", () => {
    const r = compile('import config.vi\n\nconfig:\n  app_name: "Shop Dev"\n  splash:\n    color: black\n\nmain app:\n  width: max\n', { files: { 'config.vi': CONFIG } });
    expect(errors(r)).toEqual([]);
    const app = r.files['App.tsx']!;
    expect(app).toContain("app_name: 'Shop Dev'");
    expect(app).toContain("version: '2.0.0'");
    expect(app).toMatch(/splash: \{\s+color: 'black',\s+duration: 1,\s+\}/);
    expect(r.diagnostics.map((d) => [d.code, d.line, d.message])).toEqual([
      ['link/config-override', 4, "'app_name' is also set in config.vi; the value here is used"],
      ['link/config-override', 6, "'color' is also set in config.vi; the value here is used"],
    ]);
  });

  it('two imported files with a config: is warned about, the first one wins', () => {
    const r = compile('import config.vi\nimport extra.vi\n\nmain app:\n  width: max\n', {
      files: { 'config.vi': CONFIG, 'extra.vi': 'config:\n  app_name: "Other"\n  icon: \\assets\\icon.png\n' },
    });
    expect(errors(r)).toEqual([]);
    expect(r.diagnostics).toEqual([
      expect.objectContaining({ code: 'link/config-twice', file: 'extra.vi', line: 1, message: expect.stringContaining('extra.vi and config.vi both have a config: block') }),
    ]);
    expect(r.files['App.tsx']).toContain("app_name: 'Shop'");
    expect(r.files['App.tsx']).toContain("icon: require('./assets/icon.png')");
  });

  it('a file with only config: compiles as a library (no "nothing to run")', () => {
    const r = compile(CONFIG, { fileName: 'config.vi', library: true });
    expect(r.diagnostics).toEqual([]);
  });
});

describe('timers: every() and stop()', () => {
  const SRC = 'y = 0\nloop = 0\n\nstep():\n  y = y + 1\n  if (y > 10):\n    stop(loop)\n\nstart():\n  loop = every(0.03, step())\n\nmain app:\n  on_click: start()\n  text_content: "{y}"\n';

  it('compiles to vi.every with the action as a handler, and stops old timers when the app reloads', () => {
    const r = compile(SRC);
    expect(r.diagnostics).toEqual([]);
    const app = r.files['App.tsx']!;
    expect(app).toContain('S.loop = vi.every(0.03, () => step());');
    expect(app).toContain('vi.stop(S.loop);');
    expect(app).toMatch(/from '\.\/vi\/runtime';\n\nvi\.stopTimers\(\);\n/);
    expect(syntaxErrors(app)).toEqual([]);
    expect(typecheckApp(app)).toEqual([]);
  });

  it('accepts a list of actions and a bare function name; apps without every() do not stop timers', () => {
    const r = compile('n = 0\na():\n  n = n + 1\nb():\n  n = n - 1\nmain app:\n  on_click: every(1, [a(), b()])\n  on_long_press: every(2, a)\n');
    expect(r.diagnostics).toEqual([]);
    expect(r.files['App.tsx']).toContain('vi.every(1, () => { a(); b(); })');
    expect(r.files['App.tsx']).toContain('vi.every(2, () => a())');
    expect(compile('main app:\n  width: 1\n').files['App.tsx']).not.toContain('stopTimers');
  });
});
