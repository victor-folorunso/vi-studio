/**
 * Nest single-use containers ("Move in"): a top-level container that exactly one other top-level
 * container lists in its `children` (and that nothing else mentions) moves inside that
 * parent's block: in place of its name when the children are written one per line, else at
 * the end of the parent's block. It becomes private to the parent, the file gets shorter at the top
 * level and the parent can be folded as one unit. Applied recursively: a container used
 * only by a nested one ends up nested under it.
 *
 * Conservative: the main container, config, go_to targets, parameterised containers,
 * shared bodies (`a, b:`) and anything whose name appears anywhere else (another
 * attribute, a function, a string) stay where they are. Needs a file that parses.
 */
import type { ContainerDef, Expr, Program } from '../ast';
import type { TextEdit, ViDocument } from './index';
import { stateOf, type DocState } from './document';
import { loc } from './util';

interface Block {
  def: ContainerDef;
  /** First line (including comment lines directly above), 1-based. */
  start: number;
  /** Last non-blank line of the block. */
  end: number;
}

/** Names listed directly in a `children:` value. */
function childNames(v: Expr | undefined): string[] {
  if (!v) return [];
  if (v.kind === 'var') return [v.name];
  if (v.kind === 'array') return v.elements.flatMap((e) => (e.kind === 'var' ? [e.name] : []));
  return [];
}

function topBlocks(st: DocState, program: Program): Map<string, Block> {
  const { lines, scan } = st;
  const n = lines.length;
  const isTopCode = (l: number) => {
    const inf = scan.info[l];
    return !!inf && !inf.blank && inf.indent === 0 && !inf.inString && !inf.inComment && !inf.inBracket;
  };
  const out = new Map<string, Block>();
  for (const def of program.containers) {
    const first = def.nameLoc.line;
    if (!isTopCode(first)) continue;
    let end = first;
    for (let l = first + 1; l <= n; l++) {
      const inf = scan.info[l];
      if (isTopCode(l)) break;
      // a top-level comment starts the next item's doc
      if (inf.indent === 0 && !inf.inString && !inf.inComment && !inf.inBracket && lines[l - 1].trim() !== '') break;
      if (lines[l - 1].trim() !== '') end = l;
    }
    let start = first;
    while (start > 1) {
      const prev = scan.info[start - 1];
      const text = lines[start - 2];
      if (text.trim() === '' || prev.indent !== 0) break;
      if (!(prev.blank || prev.inComment)) break;
      start--;
    }
    out.set(def.name, { def, start, end });
  }
  return out;
}

/** How often each name appears in code (identifiers) or inside strings. */
function mentions(st: DocState): (name: string) => number {
  const ident = new Map<string, number>();
  const strings: string[] = [];
  for (const t of st.scan.tokens) {
    if (t.type === 'ident') ident.set(t.text, (ident.get(t.text) ?? 0) + 1);
    else if (t.type === 'string' || t.type === 'path') strings.push(t.text);
  }
  return (name) => {
    const re = new RegExp(`\\b${name}\\b`);
    return (ident.get(name) ?? 0) + strings.filter((s) => re.test(s)).length;
  };
}

/** child → parent for every container that can be nested. */
export function nestPlan(st: DocState): Map<string, string> {
  const plan = new Map<string, string>();
  if (!st.parsed) return plan;
  const program = st.program;
  const blocks = topBlocks(st, program);
  const count = mentions(st);
  const sharedLoc = new Map<string, number>();
  for (const c of program.containers) {
    const key = `${c.loc.line}:${c.loc.col}`;
    sharedLoc.set(key, (sharedLoc.get(key) ?? 0) + 1);
  }
  const fnNames = new Set(program.functions.map((f) => f.name));
  const users = new Map<string, string[]>();
  for (const c of program.containers) {
    const kids = c.attributes.filter((a) => a.name === 'children').flatMap((a) => childNames(a.value));
    for (const k of new Set(kids)) users.set(k, [...(users.get(k) ?? []), c.name]);
  }
  for (const c of program.containers) {
    const b = blocks.get(c.name);
    if (!b) continue;
    if (c.name === program.main || c.name === 'config' || fnNames.has(c.name)) continue;
    if ((sharedLoc.get(`${c.loc.line}:${c.loc.col}`) ?? 0) > 1) continue;
    const u = users.get(c.name) ?? [];
    if (u.length !== 1 || u[0] === c.name) continue;
    const parent = program.containers.find((p) => p.name === u[0]);
    if (!parent || !blocks.has(parent.name)) continue;
    if (parent.children.some((k) => k.name === c.name)) continue; // a local with that name already
    // declaration + the one children entry; anything else keeps it global
    if (count(c.name) !== 2) continue;
    plan.set(c.name, parent.name);
  }
  // No cycles (a → b → a): drop any container whose parent chain comes back to it.
  for (const name of [...plan.keys()]) {
    const seen = new Set<string>([name]);
    for (let p = plan.get(name); p; p = plan.get(p)) {
      if (seen.has(p)) {
        plan.delete(name);
        break;
      }
      seen.add(p);
    }
  }
  return plan;
}

/** Line i of `lines` sits directly under a `children:` line (one child per line). */
function underChildren(lines: string[], i: number): boolean {
  const ind = lines[i]!.length - lines[i]!.trimStart().length;
  for (let j = i - 1; j >= 0; j--) {
    const t = lines[j]!;
    if (!t.trim()) continue;
    const ti = t.length - t.trimStart().length;
    if (ti >= ind) continue;
    return /^\s*children\s*:\s*((<#.*#>|#.*)\s*)?$/.test(t);
  }
  return false;
}

/** The whole-file rewrite, or null when nothing would change. */
export function nestedText(doc: ViDocument): string | null {
  const st = stateOf(doc);
  const plan = nestPlan(st);
  if (plan.size === 0) return null;
  const blocks = topBlocks(st, st.program);
  const eol = st.eol;
  const kidsOf = new Map<string, string[]>();
  for (const [child, parent] of plan) kidsOf.set(parent, [...(kidsOf.get(parent) ?? []), child]);
  // keep source order among siblings
  const order = new Map(st.program.containers.map((c, i) => [c.name, i]));
  for (const list of kidsOf.values()) list.sort((a, b) => order.get(a)! - order.get(b)!);

  const indent = (text: string, depth: number) => (text.trim() === '' ? '' : ' '.repeat(2 * depth) + text);
  const render = (name: string, depth: number): string[] => {
    const b = blocks.get(name)!;
    const out: string[] = [];
    for (let l = b.start; l <= b.end; l++) {
      const text = st.lines[l - 1];
      // lines inside a multi-line string keep their exact text
      out.push(st.scan.info[l].inString ? text : indent(text, depth));
    }
    for (const k of kidsOf.get(name) ?? []) {
      // children written as a block (one per line): the child's block takes the place of its name
      const at = out.findIndex((line, i) => line.trim() === k && underChildren(out, i));
      if (at >= 0) {
        const depthAt = (out[at]!.length - out[at]!.trimStart().length) / 2;
        const kid = render(k, depthAt);
        // the child's own comment lines above its header come along
        out.splice(at, 1, ...kid);
        continue;
      }
      out.push('');
      out.push(...render(k, depth + 1));
    }
    return out;
  };

  const moved = new Set(plan.keys());
  const n = st.lines.length;
  const out: string[] = [];
  let l = 1;
  const byStart = new Map([...blocks.values()].map((b) => [b.start, b]));
  while (l <= n) {
    const b = byStart.get(l);
    if (b) {
      if (moved.has(b.def.name)) {
        // drop the block and the blank lines after it
        l = b.end + 1;
        while (l <= n && st.lines[l - 1].trim() === '' && !st.scan.info[l].inString) l++;
        continue;
      }
      out.push(...render(b.def.name, 0));
      l = b.end + 1;
      continue;
    }
    out.push(st.lines[l - 1]);
    l++;
  }
  while (out.length > 1 && out[out.length - 1] === '' && out[out.length - 2] === '') out.pop();
  const text = out.join(eol);
  return text === doc.source ? null : text;
}

/** Apply non-overlapping edits to a text (lines split on \n; CR stays with its line). */
export function applyTextEdits(source: string, edits: TextEdit[]): string {
  const lines = source.split('\n');
  const starts: number[] = [];
  let o = 0;
  for (const line of lines) {
    starts.push(o);
    o += line.length + 1;
  }
  const off = (line: number, col: number) => (starts[line - 1] ?? source.length) + col - 1;
  const sorted = edits
    .map((e) => ({ s: off(e.range.line, e.range.col), e: off(e.range.endLine, e.range.endCol), t: e.newText }))
    .sort((a, b) => b.s - a.s);
  let out = source;
  for (const e of sorted) out = out.slice(0, e.s) + e.t + out.slice(e.e);
  return out;
}

export function nestEdits(doc: ViDocument): TextEdit[] {
  const text = nestedText(doc);
  if (text === null) return [];
  const st = stateOf(doc);
  const n = st.lines.length;
  return [{ range: loc(1, 1, n, (st.lines[n - 1] ?? '').length + 1), newText: text }];
}
