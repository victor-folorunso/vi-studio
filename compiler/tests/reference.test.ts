// docs/language/reference.md is written from the vocabulary; this keeps them the same.
// To rewrite it after changing compiler/src/vocab.ts:  VI_WRITE_DOCS=1 npx vitest run tests/reference.test.ts
import { describe, expect, it } from 'vitest';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { referenceMarkdown } from '../src/service/reference';

const path = join(__dirname, '../../docs/language/reference.md');

describe('docs/language/reference.md', () => {
  it('is written from the vocabulary', () => {
    const want = referenceMarkdown();
    if (process.env.VI_WRITE_DOCS) writeFileSync(path, want);
    expect(readFileSync(path, 'utf8').replace(/\r\n/g, '\n')).toBe(want);
  });

  it('lists every attribute and no old or internal name', () => {
    const md = referenceMarkdown();
    expect(md).not.toContain('## Old names');
    for (const a of ['size', 'arrange', 'place', 'text_style', 'space_inside', 'repeat', 'on_tap', 'on_hit', 'button']) expect(md).toContain('`' + a + '`');
    for (const a of ['text_content', 'align_children', 'on_click', 'repeat_by', 'width']) expect(md).not.toContain('`' + a + '`');
  });
});
