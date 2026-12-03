/**
 * The assistant's tools: the only way it touches anything.
 *
 * House rules (enforced here and in Rust):
 *  - No shell, no network. Every path goes through Studio's project commands, which refuse
 *    anything outside the open project folder (Rust `resolve_inside`, component-wise).
 *  - Reads are capped (lines / hits / characters) so one call can't flood the context.
 *  - Edits are proposals: the person approves each one; then the file is compiled and the new
 *    problems go back to the model (compile-repair loop).
 *  - `.git`, `.vi` (generated) and `node_modules` are off limits.
 */
import { api } from '$lib/tauri';
import { editor } from '$lib/stores/editor.svelte';
import { workspace } from '$lib/stores/workspace.svelte';
import { output } from '$lib/stores/console.svelte';
import { viService } from '$lib/editor/vi-service';
import { headerIn } from '$lib/editor/containers';
import { LESSONS } from '$lib/learn/lessons';
import { vocab, compile } from '@vi/compiler';

export interface ToolSpec {
  type: 'function';
  function: { name: string; description: string; parameters: Record<string, unknown> };
}

const fn = (name: string, description: string, properties: Record<string, unknown>, required: string[] = []): ToolSpec => ({
  type: 'function',
  function: { name, description, parameters: { type: 'object', properties, required } },
});
const str = (description: string) => ({ type: 'string', description });
const int = (description: string) => ({ type: 'integer', description });

export const TOOLS: ToolSpec[] = [
  fn('search_code', 'Search the project for text (like grep). Returns path:line: text, at most 40 hits.', { query: str('Text to find') }, ['query']),
  fn('find_container', 'Show the full code of a container or function by name, and where it is.', { name: str('Container or function name') }, ['name']),
  fn('read_file', 'Read part of a project file with line numbers (at most 200 lines per call).', { path: str('Path relative to the project, e.g. main.vi'), start_line: int('First line (1-based)'), end_line: int('Last line') }, ['path']),
  fn('list_files', 'List project files (optionally only under a folder).', { folder: str('Folder, e.g. screens; empty for all') }),
  fn('read_docs', 'Look up the Vi language docs: a topic (e.g. "repeat", "events", "arrange") or an attribute name.', { topic: str('Topic or attribute name') }, ['topic']),
  fn('get_problems', 'Current compile errors and warnings in the project.', {}),
  fn('get_logs', 'Recent preview / compiler log lines, optionally only lines containing a word.', { filter: str('Only lines containing this'), lines: int('How many (max 80)') }),
  fn('edit_file', 'Propose replacing exact text in a file. old_text must match the file exactly (copy it from read_file without line numbers) and be unique. The person approves it first.', { path: str('File'), old_text: str('Exact text to replace'), new_text: str('Replacement') }, ['path', 'old_text', 'new_text']),
  fn('create_file', 'Propose a new file (the person approves it first).', { path: str('New file path, e.g. screens/settings.vi'), content: str('Full file content') }, ['path', 'content']),
];

/** A proposed edit waiting for the person. */
export interface Proposal {
  path: string;
  before: string | null;
  after: string;
  summary: string;
}

export interface ToolHost {
  /** Ask the person to approve an edit. Resolves true when applied. */
  approve(p: Proposal): Promise<boolean>;
}

const BLOCKED = /(^|\/)(\.git|\.vi|node_modules)(\/|$)/;

function cleanPath(p: unknown): string {
  const s = String(p ?? '').trim().replace(/\\/g, '/').replace(/^\.\//, '').replace(/^\/+/, '');
  if (!s || s.split('/').includes('..') || /^[a-z]:/i.test(s)) throw new Error(`Path not allowed: ${p}`);
  if (BLOCKED.test(s)) throw new Error(`${s} is off limits (generated or version-control files).`);
  return s;
}

async function textOf(path: string): Promise<string> {
  return editor.textOf(path) ?? viService.files.get(path) ?? (await api.fsRead(path));
}

const cap = (s: string, n = 12000) => (s.length > n ? s.slice(0, n) + `\n… (${s.length - n} more characters cut; read a smaller range)` : s);

function numbered(lines: string[], from: number): string {
  const w = String(from + lines.length).length;
  return lines.map((l, i) => `${String(from + i).padStart(w)}| ${l}`).join('\n');
}

/** Container/function block: header line plus everything indented below it. */
function block(text: string, line: number): { from: number; lines: string[] } {
  const all = text.split(/\r?\n/);
  const ind = (s: string) => s.length - s.trimStart().length;
  const top = ind(all[line - 1]);
  let end = line;
  while (end < all.length && (!all[end].trim() || ind(all[end]) > top)) end++;
  while (end > line && !all[end - 1].trim()) end--;
  return { from: line, lines: all.slice(line - 1, end) };
}

function docsFor(topic: string): string {
  const t = topic.trim().toLowerCase().replace(/\s+/g, '_');
  const attr = [...vocab.ATTRIBUTES, ...vocab.CONFIG_KEYS].find((a) => a.name === t);
  const words = topic.toLowerCase().split(/[^a-z0-9_]+/).filter((w) => w.length > 2);
  const scored = LESSONS.map((l) => {
    const hay = (l.title + ' ' + l.summary + ' ' + l.markdown).toLowerCase();
    let s = 0;
    for (const w of words) {
      if (l.id.includes(w) || l.title.toLowerCase().includes(w)) s += 20;
      s += Math.min(10, hay.split(w).length - 1);
    }
    return { l, s };
  })
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s);
  const parts: string[] = [];
  if (attr) parts.push(`Attribute \`${attr.name}\`: ${attr.detail}. ${attr.doc}`);
  if (scored[0]) parts.push(`# Lesson: ${scored[0].l.title}\n${cap(scored[0].l.markdown, 7000)}`);
  if (scored.length > 1) parts.push(`Other lessons: ${scored.slice(1, 5).map((x) => x.l.id).join(', ')}`);
  return parts.join('\n\n') || `Nothing found for "${topic}". Lessons: ${LESSONS.map((l) => l.id).join(', ')}`;
}

function problems(): string {
  const out: string[] = [];
  for (const [path, list] of Object.entries(editor.diagnostics)) {
    for (const d of list) if (d.severity !== 'info') out.push(`${d.file ?? path}:${d.line}:${d.col} ${d.severity}: ${d.message}`);
  }
  return out.length ? [...new Set(out)].slice(0, 40).join('\n') : 'No problems.';
}

/** Problems in one file's text (after an edit), compared with before. */
function compileCheck(path: string, text: string): string {
  if (!path.endsWith('.vi')) return '';
  try {
    const r = compile(text, { fileName: path, files: (p: string) => (p === path ? text : (editor.textOf(p) ?? viService.files.get(p) ?? null)), listFiles: () => [...viService.files.keys()] });
    const errs = r.diagnostics.filter((d) => d.severity === 'error' && (!d.file || d.file === path));
    return errs.length ? `\nIt now has ${errs.length} error(s) — fix them:\n${errs.slice(0, 12).map((d) => `${path}:${d.line}:${d.col} ${d.message}`).join('\n')}` : '\nIt compiles with no errors.';
  } catch (e) {
    return `\nThe compiler crashed on it: ${e}`;
  }
}

async function applyEdit(path: string, before: string | null, after: string): Promise<void> {
  if (editor.textOf(path) !== null) {
    await editor.replaceText(path, after);
  } else {
    if (before === null) {
      const dir = path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : '';
      if (dir) await api.fsCreate(dir, true).catch(() => {});
    }
    await api.fsWrite(path, after);
    await editor.openFile(path, { pinned: true });
  }
}

/** Short line shown in the chat for a tool call. */
export function describeCall(name: string, a: Record<string, unknown>): string {
  switch (name) {
    case 'search_code': return `Searched for “${a.query}”`;
    case 'find_container': return `Looked at ${a.name}`;
    case 'read_file': return `Read ${a.path}${a.start_line ? ` lines ${a.start_line}–${a.end_line ?? '…'}` : ''}`;
    case 'list_files': return `Listed files${a.folder ? ` in ${a.folder}` : ''}`;
    case 'read_docs': return `Read the docs on ${a.topic}`;
    case 'get_problems': return 'Checked problems';
    case 'get_logs': return `Read logs${a.filter ? ` (“${a.filter}”)` : ''}`;
    case 'edit_file': return `Edit ${a.path}`;
    case 'create_file': return `Create ${a.path}`;
    default: return name;
  }
}

export async function runTool(name: string, a: Record<string, unknown>, host: ToolHost): Promise<string> {
  switch (name) {
    case 'search_code': {
      const q = String(a.query ?? '').trim();
      if (!q) return 'Give a query.';
      const hits = (await api.fsSearch(q, false, false)).filter((h) => !BLOCKED.test(h.path));
      if (!hits.length) return `No matches for "${q}".`;
      const shown = hits.slice(0, 40).map((h) => `${h.path}:${h.line}: ${h.text.trim().slice(0, 160)}`);
      return shown.join('\n') + (hits.length > 40 ? `\n… ${hits.length - 40} more; search for something more specific.` : '');
    }
    case 'find_container': {
      const n = String(a.name ?? '').trim();
      const f = editor.fileDefining(n);
      const files = f ? [f] : await Promise.all([...viService.files.keys()].map(async (p) => ({ path: p, text: await textOf(p) })));
      for (const file of files) {
        const line = headerIn(file.text, n);
        if (!line) continue;
        const b = block(file.text, line);
        return `${file.path} lines ${b.from}–${b.from + b.lines.length - 1}:\n${cap(numbered(b.lines.slice(0, 200), b.from))}`;
      }
      return `No container or function named "${n}". Try search_code.`;
    }
    case 'read_file': {
      const path = cleanPath(a.path);
      const lines = (await textOf(path)).split(/\r?\n/);
      const from = Math.max(1, Number(a.start_line) || 1);
      const to = Math.min(lines.length, Number(a.end_line) || from + 199, from + 199);
      const more = to < lines.length ? `\n(${lines.length} lines in all; ask for more with start_line=${to + 1})` : '';
      return `${path} lines ${from}–${to}:\n${cap(numbered(lines.slice(from - 1, to), from))}${more}`;
    }
    case 'list_files': {
      const folder = a.folder ? cleanPath(a.folder) : '';
      const all = (await workspace.allFiles()).filter((p) => !BLOCKED.test(p) && (!folder || p.startsWith(folder + '/')));
      return all.length ? all.slice(0, 300).join('\n') + (all.length > 300 ? `\n… ${all.length - 300} more` : '') : 'No files.';
    }
    case 'read_docs':
      return docsFor(String(a.topic ?? ''));
    case 'get_problems':
      return problems();
    case 'get_logs': {
      const n = Math.min(80, Number(a.lines) || 40);
      const f = String(a.filter ?? '').toLowerCase();
      const lines = [...output.lines.compiler, ...output.lines.preview].map((l) => l.line).filter((l) => l.trim() && (!f || l.toLowerCase().includes(f)));
      return lines.length ? lines.slice(-n).join('\n') : 'No log lines.';
    }
    case 'edit_file': {
      const path = cleanPath(a.path);
      const before = await textOf(path);
      const oldT = String(a.old_text ?? '');
      const newT = String(a.new_text ?? '');
      const norm = before.replace(/\r\n/g, '\n');
      const count = oldT ? norm.split(oldT).length - 1 : 0;
      if (count === 0) return 'old_text was not found in the file. Read the file again and copy the exact text (without line numbers).';
      if (count > 1) return `old_text appears ${count} times; include more surrounding lines so it is unique.`;
      const after = norm.replace(oldT, () => newT);
      const ok = await host.approve({ path, before: norm, after, summary: `Edit ${path}` });
      if (!ok) return 'The person rejected this edit. Ask what they want instead, or try another way.';
      await applyEdit(path, norm, after);
      return `Applied.${compileCheck(path, after)}`;
    }
    case 'create_file': {
      const path = cleanPath(a.path);
      const exists = await api.fsRead(path).then(() => true, () => false);
      if (exists) return `${path} already exists; use edit_file.`;
      const content = String(a.content ?? '');
      const ok = await host.approve({ path, before: null, after: content, summary: `Create ${path}` });
      if (!ok) return 'The person rejected creating this file.';
      await applyEdit(path, null, content);
      return `Created.${compileCheck(path, content)}`;
    }
    default:
      return `Unknown tool ${name}. Use one of: ${TOOLS.map((t) => t.function.name).join(', ')}.`;
  }
}
