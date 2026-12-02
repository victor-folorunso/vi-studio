// Learn lessons: every "Try it" example runs, and snippets that can't run are detected
// (Studio shows them without a Try it button instead of a broken preview).
import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { compile } from '../src/index';
import { typecheckApp } from './helpers/typecheck';
// @ts-expect-error plain .mjs data module without types
import { TRY_IT } from '../../docs/tools/try-it.mjs';
import { viCore } from '../../runtime/src/core';
import { clearPrinted, printed } from '../../runtime/src/builtins';

const learnDir = join(__dirname, '../../docs/learn');
const examples = Object.entries(TRY_IT as Record<string, Array<{ title: string; code: string }>>)
  .flatMap(([slug, list]) => list.map((e) => ({ slug, ...e })));

const AsyncFunction = Object.getPrototypeOf(async () => {}).constructor;

describe('Learn: Try it examples', () => {
  it('there are examples for most lessons', () => {
    expect(new Set(examples.map((e) => e.slug)).size).toBeGreaterThanOrEqual(22);
  });

  for (const ex of examples) {
    it(`${ex.slug}: ${ex.title}`, async () => {
      const r = compile(ex.code);
      expect(r.diagnostics).toEqual([]);
      expect(r.ok).toBe(true);
      expect(typecheckApp(r.files['App.tsx']!)).toEqual([]);
      if (r.kind === 'console') {
        clearPrinted();
        await new AsyncFunction('vi', r.files['console.js']!)({ ...viCore, wait: async () => {} });
        expect(printed.length).toBeGreaterThan(0);
        expect(printed.join('\n')).not.toMatch(/undefined|NaN|\[object Object\]/);
      }
    });
  }
});

describe('Learn: lesson snippets', () => {
  const lessons = readdirSync(learnDir).filter((f) => f.endsWith('.md'));
  const blocks = lessons.flatMap((f) => {
    const md = readFileSync(join(learnDir, f), 'utf8').replace(/\r\n/g, '\n');
    return [...md.matchAll(/```vi\n([\s\S]*?)```/g)].map((m) => ({ file: f, code: m[1] }));
  });

  // A multi-file project in a lesson: each ```vi block under a "### path.vi" heading is that file.
  const projectOf = (f: string): Record<string, string> => {
    const md = readFileSync(join(learnDir, f), 'utf8').replace(/\r\n/g, '\n');
    const files: Record<string, string> = {};
    for (const m of md.matchAll(/^#{2,4} (\S+\.vi)\n\n```vi\n([\s\S]*?)```/gm)) files[m[1]!] = m[2]!;
    return files;
  };

  it('every lesson after the reference pages has at least one runnable snippet (or a whole project)', () => {
    const runnable = new Set(blocks.filter((b) => compile(b.code, { autoMain: true }).ok).map((b) => b.file));
    for (const f of lessons) {
      const files = projectOf(f);
      if (files['main.vi'] && compile(files['main.vi'], { files }).ok) runnable.add(f);
    }
    // Studio how-tos and the cheat sheets show no app to run.
    const missing = lessons.filter((f) => !runnable.has(f) && !/imports|keywords|quick-reference|studio-|new-project/.test(f));
    expect(missing).toEqual([]);
  });

  it('the example projects in lessons compile with no diagnostics', () => {
    const withProjects = lessons.filter((f) => projectOf(f)['main.vi']);
    expect(withProjects.length).toBeGreaterThanOrEqual(4);
    for (const f of withProjects) {
      const files = projectOf(f);
      expect(compile(files['main.vi']!, { files }).diagnostics, f).toEqual([]);
    }
  });

  it('snippets never crash the compiler', () => {
    for (const b of blocks) {
      const r = compile(b.code, { autoMain: true });
      expect(r.diagnostics.filter((d) => d.code === 'internal')).toEqual([]);
    }
  });
});
