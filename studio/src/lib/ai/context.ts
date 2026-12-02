/**
 * The context "negotiation layer": what the model sees on every call.
 *
 *   [stable prefix — cached by llama-server between calls, so it is cheap after the first]
 *     rules + Vi cheat sheet (quick reference, a worked example, every attribute)
 *     project notes (VI.md / AGENTS.md in the project, if present)
 *   [per turn]
 *     repo map: files → their containers and functions, ranked by relevance, within a budget
 *     what the person is looking at (active file, selection, problems count)
 *     the conversation (older tool output shrinks to one-line stubs; old turns get compacted)
 *
 * The model asks for more (search, read ranges, docs, logs) with tools instead of getting
 * whole files up front, so projects of hundreds of thousands of lines fit in a 32k–64k window.
 * Compaction is invisible: the chat the person sees is kept separately and never shrinks.
 */
import { vocab } from '@vi/compiler';
import { LESSONS, lessonById } from '$lib/learn/lessons';
import { editor } from '$lib/stores/editor.svelte';
import { viService } from '$lib/editor/vi-service';

export interface ToolCall {
  id: string;
  type: 'function';
  function: { name: string; arguments: string };
}

export interface ChatMsg {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string;
  tool_calls?: ToolCall[];
  tool_call_id?: string;
  /** Set once a tool result was shrunk to a stub. */
  stubbed?: boolean;
}

/** Rough token count (code and English average ~3.3 characters per token for Qwen). */
export const tokens = (s: string) => Math.ceil(s.length / 3.3);
export const msgTokens = (m: ChatMsg) => tokens(m.content) + (m.tool_calls ? tokens(JSON.stringify(m.tool_calls)) : 0) + 6;

const RULES = `You are the coding assistant inside Vi Studio, an IDE for Vi: a small declarative UI language that compiles to React Native (Expo). Vi is new, so you have NOT seen it in training. Never guess syntax from other languages: follow the cheat sheet below, and call read_docs when unsure.

How to work:
- Look before you answer: use find_container, search_code, read_file and get_problems to see the real code. Read only what you need (ranges, not whole big files).
- To change code, call edit_file (exact old_text copied from read_file, without the line-number prefix) or create_file. The person approves each change. After an edit you get the compile result; fix any errors you caused (at most 3 tries, then explain).
- Keep edits small and in the project's style: 2-space indents, lowercase_names, containers composed with children: [...].
- You cannot run commands, use the internet, or touch files outside the project. Don't offer to.
- Answer briefly in plain words. Show Vi code in \`\`\`vi blocks. Don't repeat whole files back.`;

function cheatSheet(): string {
  const qr = lessonById('quick-reference')?.markdown ?? '';
  const todo = lessonById('example-todo')?.markdown ?? '';
  const attrs = vocab.ATTRIBUTES.filter((a) => !a.unsupported)
    .map((a) => `${a.name}: ${a.detail}${a.forType ? ` (type: ${a.forType})` : ''}`)
    .join('\n');
  const cfg = vocab.CONFIG_KEYS.map((a) => `${a.name}: ${a.detail}`).join('\n');
  return `# Vi cheat sheet

${qr}

Key facts:
- A file holds top-level containers (\`name:\` + indented attributes), functions (\`name(args):\` with statements), variables (\`x = 0\`) and one optional \`config:\` block. The screen shown first is \`main name:\`.
- Containers take values: \`card(item):\` then use \`children: [card(a), card(b)]\`.
- Sizes are percentages of the parent (no units); \`max\` fills, \`auto\` fits content. Colours: \`red\`, \`blue[600]\`, \`rgb(1,2,3)\`, \`"#FF0000"\`.
- Asset paths have no quotes: \`\\\\assets\\\\logo.png\`. Comments: \`# line\` and \`<# block #>\`.
- Change the screen by assigning to variables in event handlers (\`on_click: count = count + 1\`); the display updates by itself.
- Imports: \`import header from screens\\\\header.vi\` style (see read_docs imports).

${todo}

## Every attribute
${attrs}

## config: keys
${cfg}

Lessons you can open with read_docs: ${LESSONS.map((l) => l.id).join(', ')}`;
}

let prefixCache: { notes: string; text: string } | null = null;

/** System prompt: stable across a session (so llama-server's prompt cache reuses it). */
export function systemPrompt(projectNotes: string): string {
  if (prefixCache?.notes === projectNotes) return prefixCache.text;
  const notes = projectNotes.trim() ? `\n\n# Project notes (from the project's VI.md / AGENTS.md)\n${projectNotes.trim().slice(0, 6000)}` : '';
  const text = `${RULES}\n\n${cheatSheet()}${notes}`;
  prefixCache = { notes: projectNotes, text };
  return text;
}

const HEAD = /^(main\s+)?([A-Za-z_]\w*)\s*(\([^()]*\))?\s*:\s*(#.*)?$/;

/** One line per file: its top-level names, e.g. `screens/home.vi: main home, header, card(item), load()`. */
function fileSummary(text: string): string {
  const names: string[] = [];
  for (const line of text.split(/\r?\n/)) {
    if (!line || /^\s/.test(line)) continue;
    const m = HEAD.exec(line);
    if (m && m[2] !== 'config') names.push(`${m[1] ? 'main ' : ''}${m[2]}${m[3] ?? ''}`);
    else if (/^import\s/.test(line)) names.push(line.trim());
  }
  return names.join(', ');
}

/** Files and their containers, most relevant first, within `budget` tokens. */
export function repoMap(query: string, budget: number): string {
  const active = editor.activePath;
  const words = new Set(query.toLowerCase().split(/[^a-z0-9_]+/).filter((w) => w.length > 2));
  const files = [...viService.files.keys()].filter((p) => p.endsWith('.vi'));
  const rows = files.map((p) => {
    const text = editor.textOf(p) ?? viService.files.get(p) ?? '';
    const sum = fileSummary(text);
    let score = 0;
    if (p === active) score += 1000;
    if (p === editor.previewEntry) score += 200;
    if (editor.textOf(p) !== null) score += 100;
    const hay = (p + ' ' + sum).toLowerCase();
    for (const w of words) if (hay.includes(w)) score += 50;
    score -= p.split('/').length;
    return { p, line: `${p} (${text.split('\n').length} lines): ${sum || '—'}`, score };
  });
  rows.sort((a, b) => b.score - a.score || a.p.localeCompare(b.p));
  const out: string[] = [];
  let used = 0;
  for (const r of rows) {
    const line = r.line.length > 400 ? r.line.slice(0, 400) + '…' : r.line;
    const t = tokens(line);
    if (used + t > budget) {
      out.push(`… and ${rows.length - out.length} more files (use list_files / search_code).`);
      break;
    }
    out.push(line);
    used += t;
  }
  return out.join('\n') || '(no .vi files yet)';
}

/** What the person is looking at right now. */
export function situation(selection: string | null): string {
  const parts: string[] = [];
  const a = editor.activePath;
  if (a) parts.push(`Open file: ${a}`);
  const errors = Object.values(editor.diagnostics).flat().filter((d) => d.severity === 'error').length;
  parts.push(errors ? `Project has ${errors} compile error(s) (get_problems shows them).` : 'Project compiles without errors.');
  if (selection) parts.push(`Selected code:\n${selection.slice(0, 6000)}`);
  return parts.join('\n');
}

/**
 * Keep the conversation inside the window. Returns how many tokens it now takes.
 * Over `stubAt` of the budget: old tool results become one-line stubs (oldest first, never the
 * last turn's). Compaction (over `compactAt`) is done by the caller, because it needs the model.
 */
export function shrink(msgs: ChatMsg[], budget: number, stubAt = 0.6): number {
  let total = msgs.reduce((s, m) => s + msgTokens(m), 0);
  if (total <= budget * stubAt) return total;
  const lastUser = msgs.map((m) => m.role).lastIndexOf('user');
  for (let i = 0; i < lastUser && total > budget * stubAt * 0.8; i++) {
    const m = msgs[i];
    if (m.role !== 'tool' || m.stubbed) continue;
    const before = msgTokens(m);
    const first = m.content.split('\n')[0].slice(0, 120);
    m.content = `[earlier tool result, ${before} tokens, removed to save room: ${first}…] Call the tool again if you need it.`;
    m.stubbed = true;
    total -= before - msgTokens(m);
  }
  return total;
}

export const COMPACT_PROMPT = `Summarise our conversation so far for yourself, so you can continue the work without it. Use these headings and be concrete (file names, container names, decisions):
## Goal
## What was done (files changed and how)
## Decisions and the person's preferences
## Open questions / next steps
Do not call tools. Under 400 words.`;

/** Replace everything before the latest user message with a summary message. */
export function applyCompaction(msgs: ChatMsg[], summary: string): ChatMsg[] {
  const lastUser = msgs.map((m) => m.role).lastIndexOf('user');
  const keep = lastUser >= 0 ? msgs.slice(lastUser) : [];
  return [{ role: 'user', content: `(Summary of our earlier conversation — the details were removed to save room.)\n${summary.trim()}` }, { role: 'assistant', content: 'Understood. Continuing from that summary.' }, ...keep];
}
