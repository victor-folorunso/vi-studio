// The docs and the Learn lessons: every example works.
//  - Every ```vi block in docs/language/*.md and docs/learn/*.md is a whole program that compiles with
//    no diagnostics at all, type-checks, and (for console programs) runs. Studio gives each a Try it
//    button. Blocks tagged ```vi fragment show one idea and only must not crash the compiler.
//  - The example projects (### src/….vi headings) compile as projects.
import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { compile } from '../src/index';
import { typecheckApp } from './helpers/typecheck';
import { viCore } from '../../runtime/src/core';
import { clearPrinted, printed } from '../../runtime/src/builtins';

const docsDir = join(__dirname, '../../docs');
const learnDir = join(docsDir, 'learn');
const AsyncFunction = Object.getPrototypeOf(async () => {}).constructor;

const read = (p: string) => readFileSync(p, 'utf8').replace(/\r\n/g, '\n');

/** ```vi blocks, with their tag (`vi` or `vi fragment`). Project files under `### path.vi` are left out. */
function blocks(md: string): Array<{ code: string; fragment: boolean; line: number }> {
  const out: Array<{ code: string; fragment: boolean; line: number }> = [];
  for (const m of md.matchAll(/(^#{2,4} (\S+\.vi)\n\n)?```vi( fragment)?\n([\s\S]*?)```/gm)) {
    if (m[2]) continue;
    out.push({ code: m[4]!, fragment: !!m[3], line: md.slice(0, m.index).split('\n').length });
  }
  return out;
}

/** A multi-file project in a page: each ```vi block under a "### src/path.vi" heading is that file. */
function projectOf(md: string): Record<string, string> {
  const files: Record<string, string> = {};
  for (const m of md.matchAll(/^#{2,4} (\S+\.vi)\n\n```vi\n([\s\S]*?)```/gm)) files[m[1]!] = m[2]!;
  return files;
}

const pages = [
  ...readdirSync(join(docsDir, 'language')).filter((f) => f.endsWith('.md')).map((f) => join(docsDir, 'language', f)),
  ...readdirSync(learnDir).filter((f) => f.endsWith('.md')).map((f) => join(learnDir, f)),
];
const short = (p: string) => p.slice(docsDir.length + 1).replace(/\\/g, '/');

describe('every example in the docs and lessons works', () => {
  for (const page of pages) {
    const list = blocks(read(page));
    if (!list.length) continue;
    it(short(page), async () => {
      for (const b of list) {
        const where = `${short(page)}:${b.line}`;
        if (b.fragment) {
          expect(() => compile(b.code, { autoMain: true, fileName: 'playground.vi' }), where).not.toThrow();
          continue;
        }
        const r = compile(b.code, { autoMain: true, fileName: 'playground.vi' });
        expect(r.diagnostics.map((d) => `${d.line}: ${d.message}`), where).toEqual([]);
        expect(typecheckApp(r.files['App.tsx']!), where).toEqual([]);
        if (r.kind === 'console') {
          clearPrinted();
          await new AsyncFunction('vi', r.files['console.js']!)({ ...viCore, wait: async () => {} });
          expect(printed.length, where).toBeGreaterThan(0);
          expect(printed.join('\n'), where).not.toMatch(/undefined|NaN|\[object Object\]/);
        }
      }
    }, 60_000);
  }
});

describe('Learn lessons', () => {
  const lessons = readdirSync(learnDir).filter((f) => f.endsWith('.md'));

  it('every language lesson has an example to try (or a whole project)', () => {
    const missing = lessons.filter((f) => {
      const md = read(join(learnDir, f));
      return !blocks(md).some((b) => !b.fragment) && !projectOf(md)['src/main.vi'];
    });
    // Studio how-tos and the reference pages show no app to run.
    expect(missing.filter((f) => !/studio-|new-project|cheat-sheet|reference|files|good-habits/.test(f))).toEqual([]);
  });

  it('the example projects compile with no diagnostics', () => {
    const withProjects = lessons.filter((f) => projectOf(read(join(learnDir, f)))['src/main.vi']);
    expect(withProjects.length).toBeGreaterThanOrEqual(4);
    for (const f of withProjects) {
      const files = projectOf(read(join(learnDir, f)));
      const r = compile(files['src/main.vi']!, { fileName: 'src/main.vi', files, listFiles: () => Object.keys(files) });
      expect(r.diagnostics, f).toEqual([]);
    }
  });

  it('the arrange lesson has the interactive demo', () => {
    const f = lessons.find((x) => x.includes('arrange-and-place'))!;
    expect(read(join(learnDir, f))).toContain('```vi-demo\narrange\n```');
  });
});

describe('Learn more links in hovers and completions', () => {
  it('point at lessons that exist', async () => {
    const { learnLinkTargets, attrLesson } = await import('../src/service/util');
    const { ATTRIBUTES } = await import('../src/vocab');
    const ids = new Set((JSON.parse(read(join(learnDir, 'index.json'))) as { lessons: Array<{ id: string }> }).lessons.map((l) => l.id));
    const used = [...learnLinkTargets(), ...ATTRIBUTES.map((a) => attrLesson(a.name))];
    expect(ids.size).toBeGreaterThan(30);
    expect(used.filter((id) => !ids.has(id))).toEqual([]);
  });

  it('every learn(...) id written in the service is a lesson', () => {
    const src = readdirSync(join(__dirname, '../src/service')).filter((f) => f.endsWith('.ts')).map((f) => read(join(__dirname, '../src/service', f))).join('\n');
    const ids = new Set((JSON.parse(read(join(learnDir, 'index.json'))) as { lessons: Array<{ id: string }> }).lessons.map((l) => l.id));
    return import('../src/service/util').then(({ learn }) => {
      const bad = [...src.matchAll(/learn\('([\w-]+)'\)/g)].map((m) => m[1]!).filter((id) => !ids.has(learn(id).match(/vi-learn:([\w-]+)/)![1]!));
      expect(bad).toEqual([]);
    });
  });
});
