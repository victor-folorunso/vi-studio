/** Folding ranges: indentation blocks, multi-line brackets/strings and multi-line comments. */
import type { ViDocument } from './index';
import { stateOf } from './document';
import { logicalEnd } from './scan';

export type FoldingRange = { startLine: number; endLine: number; kind?: 'comment' | 'region' };

export function foldingRanges(doc: ViDocument): FoldingRange[] {
  const st = stateOf(doc);
  const s = st.scan;
  const n = st.lines.length;
  const byStart = new Map<number, FoldingRange>();
  const put = (r: FoldingRange): void => {
    if (r.endLine <= r.startLine) return;
    const prev = byStart.get(r.startLine);
    if (!prev || prev.endLine < r.endLine) byStart.set(r.startLine, r);
  };

  // logical lines (code only)
  const starts: number[] = [];
  for (let l = 1; l <= n; l++) {
    const inf = s.info[l];
    if (!inf.blank && inf.logicalStart === l && !inf.inString && !inf.inComment) starts.push(l);
  }
  const ends = new Map<number, number>();
  for (const l of starts) ends.set(l, logicalEnd(s, l));

  // indentation blocks: a stack of open headers
  const stack: Array<{ line: number; indent: number; last: number }> = [];
  const close = (indent: number): void => {
    while (stack.length && stack[stack.length - 1].indent >= indent) {
      const top = stack.pop()!;
      put({ startLine: top.line, endLine: top.last });
      if (stack.length) stack[stack.length - 1].last = Math.max(stack[stack.length - 1].last, top.last);
    }
  };
  for (const l of starts) {
    const ind = s.info[l].indent;
    close(ind);
    const end = ends.get(l)!;
    for (const fr of stack) fr.last = Math.max(fr.last, end);
    stack.push({ line: l, indent: ind, last: end });
    // multi-line value
    if (end > l) put({ startLine: l, endLine: end });
  }
  close(-1);

  // multi-line comments
  for (const t of s.tokens) {
    if (t.type === 'comment' && t.endLine > t.line && !byStart.has(t.line)) {
      byStart.set(t.line, { startLine: t.line, endLine: t.endLine, kind: 'comment' });
    }
  }
  return [...byStart.values()].sort((a, b) => a.startLine - b.startLine);
}
