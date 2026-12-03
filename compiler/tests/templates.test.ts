// The project templates (templates/<id>/, what New Project writes) and the examples built from them.
import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { compile } from '../src/index';
import { typecheckApp } from './helpers/typecheck';
// @ts-expect-error plain .mjs module without types
import { buildExamples } from '../../docs/tools/build-examples.mjs';

const root = join(__dirname, '../../templates');
const ids = readdirSync(root).filter((d) => statSync(join(root, d)).isDirectory());

function project(id: string): Record<string, string> {
  const dir = join(root, id);
  const files: Record<string, string> = {};
  const walk = (d: string) => {
    for (const f of readdirSync(d)) {
      const p = join(d, f);
      if (statSync(p).isDirectory()) walk(p);
      else if (/\.(vi|jsx?|tsx?)$/.test(f)) files[relative(dir, p).replace(/\\/g, '/')] = readFileSync(p, 'utf8').split('{{app_name}}').join('Test App');
    }
  };
  walk(dir);
  return files;
}

describe('project templates', () => {
  it('has the six templates', () => {
    expect(ids.sort()).toEqual(expect.arrayContaining(['blank', 'comet', 'counter', 'tictactoe', 'todo', 'tripbuddy']));
  });

  for (const id of ids) {
    describe(id, () => {
      const files = project(id);

      const listFiles = () => Object.keys(files);

      it('src/main.vi compiles with no diagnostics at all, and type-checks', () => {
        const r = compile(files['src/main.vi']!, { fileName: 'src/main.vi', files, listFiles });
        expect(r.diagnostics).toEqual([]);
        expect(r.kind).toBe('app');
        const js = Object.fromEntries(Object.entries(files).filter(([p]) => !p.endsWith('.vi')));
        expect(typecheckApp(r.files['App.tsx']!, js)).toEqual([]);
        expect(r.files['App.tsx']).toContain('Test App');
      });

      it('keeps its settings in src/config.vi, needs no imports and splits the app into files', () => {
        const raw = readFileSync(join(root, id, 'src', 'config.vi'), 'utf8');
        expect(raw).toContain('name: "{{app_name}}"');
        for (const [path, src] of Object.entries(files)) {
          expect(path.startsWith('src/'), path).toBe(true);
          if (path.endsWith('.vi')) expect(src, path).not.toMatch(/^(from \S+ )?import /m);
        }
        expect(Object.keys(files).length).toBeGreaterThanOrEqual(2);
      });

      it('every other file is a clean library', () => {
        for (const [path, src] of Object.entries(files)) {
          if (path === 'src/main.vi' || !path.endsWith('.vi')) continue;
          const r = compile(src, { fileName: path, files, listFiles, library: true });
          expect(r.diagnostics.filter((d) => !d.file || d.file === path), path).toEqual([]);
        }
      });
    });
  }
});

describe('docs/language/examples.md', () => {
  const path = join(__dirname, '../../docs/language/examples.md');
  const md = readFileSync(path, 'utf8').replace(/\r\n/g, '\n');

  it('shows exactly the template files (run node docs/tools/build-examples.mjs after changing a template)', () => {
    expect(md).toBe(buildExamples(md));
  });

  it('Example 1 is a complete one-file app', () => {
    const first = md.match(/```vi\n([\s\S]*?)```/)![1]!;
    const r = compile(first);
    expect(r.diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
  });
});
