import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import * as S from '../../src/service';
import { fixture } from './helpers';

/** Every public query at one position; with VI_SERVICE_DEBUG set, internal exceptions surface. */
function everything(doc: S.ViDocument, pos: S.Position): void {
  S.getCompletions(doc, pos);
  S.getHover(doc, pos);
  S.getSignatureHelp(doc, pos);
  S.getDefinition(doc, pos);
  S.getReferences(doc, pos);
  S.getDocumentHighlights(doc, pos);
  S.prepareRename(doc, pos);
  S.getRenameEdits(doc, pos, 'renamed_x');
}

describe('robustness while typing', () => {
  beforeAll(() => {
    process.env.VI_SERVICE_DEBUG = '1';
  });
  afterAll(() => {
    delete process.env.VI_SERVICE_DEBUG;
  });

  for (const f of ['counter.vi', 'todo.vi', 'tictactoe.vi']) {
    it(`${f}: every line cut short at many points never throws`, () => {
      const lines = fixture(f).replace(/\r\n/g, '\n').split('\n');
      for (let l = 0; l < lines.length; l++) {
        const line = lines[l];
        for (let c = 0; c <= line.length; c += 4) {
          const copy = lines.slice();
          copy[l] = line.slice(0, c);
          const doc = S.createDocument(copy.join('\n'));
          everything(doc, { line: l + 1, col: c + 1 });
        }
      }
    }, 30_000);

    it(`${f}: whole-document services at every position never throw`, () => {
      const src = fixture(f);
      const doc = S.createDocument(src);
      S.getSemanticTokens(doc);
      S.getColors(doc);
      S.getFoldingRanges(doc);
      S.getDocumentSymbols(doc);
      S.format(doc);
      S.getCodeActions(doc, { line: 1, col: 1, endLine: 999, endCol: 1 }, doc.diagnostics);
      const lines = src.split('\n');
      for (let l = 0; l < lines.length; l++) for (let c = 1; c <= lines[l].length + 1; c += 3) everything(doc, { line: l + 1, col: c });
    }, 30_000);
  }

  it('out-of-range positions are harmless', () => {
    const doc = S.createDocument('main a:\n  size: 1, auto\n');
    for (const p of [{ line: 0, col: 0 }, { line: 99, col: 1 }, { line: 1, col: 999 }, { line: -3, col: -1 }]) {
      expect(() => everything(doc, p)).not.toThrow();
    }
  });
});

describe('performance', () => {
  /** A ~2,000-line program built from the fixtures' patterns. */
  function bigSource(): string {
    const out: string[] = ['count = 0', 'items = [{ id: 1, text: "a", done: false }]', ''];
    let n = 0;
    while (out.length < 2000) {
      out.push(
        `helper_${n}(task, step):`,
        `  total = step + count`,
        `  if (task.done and total > 3):`,
        `    count = count + 1`,
        `  for it in items:`,
        `    it.done = not it.done`,
        `  box_${n}:`,
        `    color: blue[600]`,
        ``,
        `box_${n}:`,
        `  size: max, 10`,
        `  color: rgb(10, 20, 30)`,
        `  text: "Count: {count} of {items.count}"`,
        `  on_tap: helper_${n}(items[0], 2)`,
        `  children:`,
        `    inner_${n}:`,
        `      text_style: red`,
        ``,
      );
      n++;
    }
    out.push('main root:', `  children:`, `    box_0`, `    box_1`, '');
    return out.join('\n');
  }

  // timing: retried, since a busy machine (the whole suite in parallel) can stall one run
  it('queries answer in under 10 ms on a 2,000-line file', { retry: 2 }, () => {
    const src = bigSource();
    // warm up the JIT on a different document (Studio runs the service continuously)
    const warm = S.createDocument(src.replace('count = 0', 'count = 1'));
    S.getHover(warm, { line: 5, col: 3 });
    S.getSemanticTokens(warm);
    S.getColors(warm);
    S.getFoldingRanges(warm);
    S.format(warm);
    const t0 = performance.now();
    const doc = S.createDocument(src);
    const tCreate = performance.now() - t0;
    expect(doc.program).not.toBeNull();
    const mid = Math.floor(src.split('\n').length / 2);
    const lines = src.split('\n');
    // find a function body line and a container attribute line near the middle
    let fnLine = mid;
    while (!lines[fnLine - 1].startsWith('  total')) fnLine++;
    let attrLine = mid;
    while (!lines[attrLine - 1].startsWith('  on_tap')) attrLine++;

    const time = (f: () => unknown): number => {
      const s = performance.now();
      f();
      return performance.now() - s;
    };
    // first query builds the symbol table (cached afterwards)
    const tSymbols = time(() => S.getHover(doc, { line: fnLine, col: 4 }));
    const results: Record<string, number> = {
      completionAttr: time(() => S.getCompletions(doc, { line: attrLine, col: 3 })),
      completionValue: time(() => S.getCompletions(doc, { line: attrLine, col: 13 })),
      completionStmt: time(() => S.getCompletions(doc, { line: fnLine, col: 3 })),
      hover: time(() => S.getHover(doc, { line: fnLine, col: 4 })),
      signature: time(() => S.getSignatureHelp(doc, { line: attrLine, col: 24 })),
      definition: time(() => S.getDefinition(doc, { line: fnLine, col: 18 })),
      references: time(() => S.getReferences(doc, { line: 1, col: 2 })),
      highlights: time(() => S.getDocumentHighlights(doc, { line: 1, col: 2 })),
      rename: time(() => S.getRenameEdits(doc, { line: 1, col: 2 }, 'counter')),
      symbols: time(() => S.getDocumentSymbols(doc)),
      semantic: time(() => S.getSemanticTokens(doc)),
      colors: time(() => S.getColors(doc)),
      folding: time(() => S.getFoldingRanges(doc)),
      codeActions: time(() => S.getCodeActions(doc, { line: 1, col: 1, endLine: 5, endCol: 1 }, [])),
    };
    const tFormat = time(() => S.format(doc));
    // broken document: recovery cost
    const brokenLines = lines.slice();
    brokenLines[attrLine - 1] = '  on_cli';
    const tBroken = time(() => S.createDocument(brokenLines.join('\n')));
    const broken = S.createDocument(brokenLines.join('\n'));
    const tBrokenCompletion = time(() => S.getCompletions(broken, { line: attrLine, col: 10 }));

    console.log(
      `perf (${lines.length} lines): createDocument ${tCreate.toFixed(1)} ms, broken createDocument ${tBroken.toFixed(1)} ms, ` +
        `first query ${tSymbols.toFixed(1)} ms, broken completion ${tBrokenCompletion.toFixed(1)} ms, format ${tFormat.toFixed(1)} ms\n` +
        Object.entries(results).map(([k, v]) => `${k} ${v.toFixed(2)} ms`).join(', '),
    );
    // CI machines are slower and shared: a looser bound there still catches a real slowdown.
    const limit = process.env.CI ? 25 : 10;
    for (const [k, v] of Object.entries(results)) expect(v, k).toBeLessThan(limit);
  });
});
