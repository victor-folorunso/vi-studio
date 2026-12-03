/**
 * Markdown → safe HTML for the Learn reader and the Markdown preview.
 * `vi` code blocks are coloured with the Monaco tokenizer; other code stays plain.
 */
import { Marked } from 'marked';
import DOMPurify from 'dompurify';
import { colorizeVi } from '$lib/editor/vi-language';
import { compile } from '@vi/compiler';

/** What a snippet builds: a phone app, a console program, or nothing runnable. */
export function snippetKind(code: string): 'app' | 'console' | null {
  try {
    const r = compile(code, { fileName: 'playground.vi', autoMain: true });
    return r.ok ? r.kind : null;
  } catch {
    return null;
  }
}

/** Can this snippet run on its own (an app or a console program)? Fragments only show Copy. */
export function isRunnable(code: string): boolean {
  try {
    return compile(code, { fileName: 'playground.vi', autoMain: true }).ok;
  } catch {
    return false;
  }
}

const marked = new Marked({ gfm: true, breaks: false });

let blockId = 0;

export interface RenderedMarkdown {
  html: string;
  /** Vi snippets by data-snippet id (for Copy / Try it). */
  snippets: Record<string, string>;
}

function escapeHtml(s: string) {
  const map: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  return s.replace(/[&<>"']/g, (c) => map[c]);
}

/** Interactive demos a lesson can embed with a ```vi-demo block (its text is the demo's name). */
export const DEMOS = new Set(['arrange']);

export async function renderMarkdown(md: string, opts: { viActions?: boolean } = {}): Promise<RenderedMarkdown> {
  const snippets: Record<string, string> = {};
  const viBlocks: Array<{ id: string; code: string; fragment: boolean }> = [];
  const tokens = marked.lexer(md);
  marked.walkTokens(tokens, (t) => {
    const lang = t.type === 'code' ? (t.lang ?? '').trim().toLowerCase().split(/\s+/) : [];
    if (t.type === 'code' && lang[0] === 'vi-demo' && DEMOS.has(t.text.trim())) {
      const tok = t as unknown as { type: string; text: string; block: boolean; pre: boolean };
      const name = tok.text.trim();
      tok.type = 'html';
      tok.block = true;
      tok.pre = false;
      tok.text = `<div class="vi-demo" data-demo="${name}"></div>`;
      return;
    }
    if (t.type === 'code' && lang[0] === 'vi') {
      const id = `vi-snippet-${++blockId}`;
      snippets[id] = t.text;
      // `vi fragment`: one idea, not a whole program (no Try it)
      viBlocks.push({ id, code: t.text, fragment: lang.includes('fragment') });
      const tok = t as unknown as { type: string; text: string; block: boolean; pre: boolean };
      tok.type = 'html';
      tok.block = true;
      tok.pre = false;
      tok.text = `<div class="code-block vi" data-snippet="${id}">@@${id}@@</div>`;
    }
  });
  let html = marked.parser(tokens);
  html = DOMPurify.sanitize(html, { ADD_ATTR: ['data-snippet', 'data-demo'], FORBID_TAGS: ['style', 'script', 'iframe', 'form', 'input'] });
  // Colourise after sanitizing: Monaco's colorize output is markup built from escaped text.
  for (const b of viBlocks) {
    let coloured: string;
    try {
      coloured = await colorizeVi(b.code);
    } catch {
      coloured = escapeHtml(b.code);
    }
    const runnable = opts.viActions && !b.fragment ? isRunnable(b.code) : false;
    const tryIt = runnable
      ? `<button type="button" data-action="try" data-snippet="${b.id}"><i class="ti ti-player-play"></i>Try it</button>`
      : `<span class="fragment" title="Part of a program: it shows one idea and doesn't run on its own. Look for the Try it example at the end of the lesson."><i class="ti ti-puzzle"></i>fragment</span>`;
    const actions = opts.viActions
      ? `<div class="code-actions"><button type="button" data-action="copy" data-snippet="${b.id}"><i class="ti ti-copy"></i>Copy</button>${tryIt}</div>`
      : '';
    html = html.replace(`@@${b.id}@@`, `${actions}<pre class="vi-code"><code>${coloured}</code></pre>`);
  }
  return { html, snippets };
}
