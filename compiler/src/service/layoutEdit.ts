/**
 * Layout edits from the phone preview: drag a container to a new place and the code follows.
 *
 * A drag never writes coordinates. It only changes which `children:` list a container is in, and
 * where in that list (an indented block, one name per line, or the older `[a, b]`):
 *
 *   before / after  put it next to `target` (in target's parent's list; may be the same list)
 *   inside          append it to `target`'s own children (a `children:` line is added if needed)
 *
 *   main app:                        main app:
 *     children:                        children:
 *       header                   →       body
 *       body                             header      (header dragged after body)
 *
 * Edits stay in one file. Moving between files, out of copies made by `repeat`, or into a
 * control that can't hold children (text, icon, input…) is refused with a plain message.
 */
import { tokenize } from '../lexer';
import { parse } from '../parser';
import type { Attribute, ContainerDef, Expr, FunctionDef, Loc, Program } from '../ast';

export type DropPlace = 'before' | 'after' | 'inside';

export interface MoveRequest {
  /** The container being moved. */
  child: string;
  /** The container whose `children` list holds it now. */
  from: string;
  /** The container it was dropped on. */
  target: string;
  /** The container whose `children` list holds `target` (for before/after). */
  targetParent?: string;
  where: DropPlace;
}

export type MoveResult = { ok: true; text: string } | { ok: false; error: string };

/** Container-like definitions in a file: plain containers (with nested ones) and containers that take values. */
interface Def {
  name: string;
  attributes: Attribute[];
  loc: Loc;
}

function collectDefs(program: Program): Map<string, Def> {
  const out = new Map<string, Def>();
  const addContainer = (c: ContainerDef) => {
    if (!out.has(c.name)) out.set(c.name, { name: c.name, attributes: c.attributes, loc: c.loc });
    c.children.forEach(addContainer);
  };
  const addFunction = (f: FunctionDef) => {
    const attrs = f.body.flatMap((s) => (s.kind === 'attribute' ? [s.attribute] : []));
    if (attrs.length && !out.has(f.name)) out.set(f.name, { name: f.name, attributes: attrs, loc: f.loc });
    for (const s of f.body) if (s.kind === 'function_def') addFunction(s.fn);
  };
  program.containers.forEach(addContainer);
  program.functions.forEach(addFunction);
  if (program.config) addContainer(program.config);
  return out;
}

/** The name an element of a children list refers to: `header`, `card(x)` → card, inline `row:` → row. */
function elementName(e: Expr): string | null {
  if (e.kind === 'var') return e.name;
  if (e.kind === 'call' && e.callee.kind === 'var') return e.callee.name;
  if (e.kind === 'inline_container') return e.container.name;
  return null;
}

/** Text offsets of each line start, for turning (line, col) into an offset. */
function lineStarts(text: string): number[] {
  const starts = [0];
  for (let i = 0; i < text.length; i++) if (text[i] === '\n') starts.push(i + 1);
  return starts;
}

interface ChildList {
  attr: Attribute | null;
  /** Range of the value to replace (the array, or the single element). */
  start: number;
  end: number;
  items: string[];
  names: Array<string | null>;
  multiline: boolean;
  /** `children:` followed by an indented block (the new form), not a `[...]` list. */
  block: boolean;
  /** Indent of the `children:` line and of its items when the list spans lines. */
  indent: string;
  itemIndent: string;
}

/** Attributes that make a container show one thing (text, a field, an icon…), so it holds no children. */
const LEAF_ATTRS = new Set(['text', 'input', 'search', 'icon', 'button']);

export function moveContainer(source: string, req: MoveRequest): MoveResult {
  let program: Program;
  try {
    program = parse(tokenize(source));
  } catch {
    return { ok: false, error: 'Fix the errors in this file first, then try again.' };
  }
  const defs = collectDefs(program);
  const starts = lineStarts(source);
  const off = (line: number, col: number) => (starts[line - 1] ?? source.length) + col - 1;
  const lineText = (line: number) => source.slice(starts[line - 1] ?? 0, (starts[line] ?? source.length + 1) - 1).replace(/\r$/, '');
  const indentOfLine = (line: number) => /^\s*/.exec(lineText(line))![0];

  const listOf = (owner: Def): ChildList | null | 'not-a-list' => {
    const attr = [...owner.attributes].reverse().find((a) => a.name === 'children');
    if (!attr) return null;
    const v = attr.value;
    const elements = v.kind === 'array' && !v.isRange ? v.elements : v.kind === 'var' || v.kind === 'call' ? [v] : null;
    if (!elements) return 'not-a-list';
    const indent = indentOfLine(attr.loc.line);
    const first = elements[0];
    const block = v.kind === 'array' && v.loc.line > attr.loc.line;
    // a block is replaced from the end of the `children:` line, so its items can be rewritten one per line
    const start = block ? off(attr.loc.line, lineText(attr.loc.line).length + 1) : off(v.loc.line, v.loc.col);
    const end = off(v.loc.endLine, v.loc.endCol);
    const multiline = v.loc.endLine > v.loc.line;
    const itemIndent = block ? indentOfLine(v.loc.line) : multiline && first && first.loc.line > v.loc.line ? indentOfLine(first.loc.line) : indent + '  ';
    return {
      attr,
      start,
      end,
      block,
      items: elements.map((e) => source.slice(off(e.loc.line, e.loc.col), off(e.loc.endLine, e.loc.endCol))),
      names: elements.map(elementName),
      multiline,
      indent,
      itemIndent,
    };
  };
  const nl = source.includes('\r\n') ? '\r\n' : '\n';
  const render = (l: ChildList, items: string[]) =>
    l.block
      ? items.length ? items.map((t) => `${nl}${l.itemIndent}${t}`).join('') : ' []'
      : l.multiline && items.length
      ? `[\n${items.map((t) => l.itemIndent + t).join(',\n')}\n${l.indent}]`
      : `[${items.join(', ')}]`;

  const fromDef = defs.get(req.from);
  if (!fromDef) return { ok: false, error: `'${req.from}' isn't defined in this file.` };
  const fromList = listOf(fromDef);
  if (!fromList || fromList === 'not-a-list') return { ok: false, error: `'${req.from}' doesn't list its children by name, so it can't be rearranged by dragging.` };
  const at = fromList.names.indexOf(req.child);
  if (at < 0) return { ok: false, error: `'${req.child}' isn't in the children of '${req.from}'.` };
  const moving = fromList.items[at];

  // Where it goes.
  let destName: string;
  let destIndex: number | 'end';
  if (req.where === 'inside') {
    destName = req.target;
    destIndex = 'end';
  } else {
    destName = req.targetParent ?? req.from;
    const destDef = defs.get(destName);
    const l = destDef ? listOf(destDef) : null;
    if (!l || l === 'not-a-list') return { ok: false, error: `Can't drop next to '${req.target}' here.` };
    const ti = l.names.indexOf(req.target);
    if (ti < 0) return { ok: false, error: `'${req.target}' isn't in the children of '${destName}'.` };
    destIndex = req.where === 'before' ? ti : ti + 1;
  }
  if (destName === req.child) return { ok: false, error: `A container can't go inside itself.` };
  const destDef = defs.get(destName);
  if (!destDef) return { ok: false, error: `'${destName}' isn't defined in this file. Moving between files isn't supported yet.` };
  if (req.where === 'inside') {
    const leaf = destDef.attributes.find((a) => LEAF_ATTRS.has(a.name))?.name;
    if (leaf) return { ok: false, error: `'${destName}' shows ${leaf === 'text' ? 'text' : `an ${leaf}`.replace('an button', 'a button').replace('an search', 'a search field')}, so it can't hold other containers.` };
    if (destName === req.from) destIndex = 'end';
  }

  type Edit = { start: number; end: number; text: string };
  const edits: Edit[] = [];

  if (destName === req.from) {
    // Reorder inside the same list.
    const items = [...fromList.items];
    items.splice(at, 1);
    let i = destIndex === 'end' ? items.length : destIndex;
    if (destIndex !== 'end' && destIndex > at) i--;
    if (i === at) return { ok: true, text: source };
    items.splice(i, 0, moving);
    edits.push({ start: fromList.start, end: fromList.end, text: render(fromList, items) });
  } else {
    const rest = fromList.items.filter((_, i) => i !== at);
    edits.push({ start: fromList.start, end: fromList.end, text: render(fromList, rest) });
    const destList = listOf(destDef);
    if (destList === 'not-a-list') return { ok: false, error: `'${destName}' doesn't list its children by name.` };
    if (destList) {
      if (destList.names.includes(req.child)) return { ok: false, error: `'${destName}' already shows '${req.child}'.` };
      const items = [...destList.items];
      items.splice(destIndex === 'end' ? items.length : destIndex, 0, moving);
      edits.push({ start: destList.start, end: destList.end, text: render(destList, items) });
    } else {
      // No children yet: add a line after the container's last attribute.
      const last = destDef.attributes[destDef.attributes.length - 1];
      if (!last) return { ok: false, error: `'${destName}' has no attributes to place children after.` };
      const indent = indentOfLine(last.loc.line);
      const eol = off(last.loc.endLine, lineText(last.loc.endLine).length + 1);
      edits.push({ start: eol, end: eol, text: `${nl}${indent}children:${nl}${indent}  ${moving}` });
    }
  }

  edits.sort((a, b) => b.start - a.start);
  let text = source;
  for (const e of edits) text = text.slice(0, e.start) + e.text + text.slice(e.end);
  return { ok: true, text };
}

/** Spacing steps the layout bar snaps to: no 0.0001s, ever. */
export const SPACING_STEPS = [0, 2, 4, 8, 12, 16, 20, 24, 32, 40, 48, 64];

/** Nearest spacing step (for values typed by hand, so the steppers move from a clean number). */
export function snapSpacing(n: number): number {
  return SPACING_STEPS.reduce((best, s) => (Math.abs(s - n) < Math.abs(best - n) ? s : best), 0);
}

/** The container's attributes as source text (last line wins), e.g. { space_around: '8', arrange: 'center' }. */
export function containerAttributes(source: string, name: string): Record<string, string> | null {
  let program: Program;
  try {
    program = parse(tokenize(source));
  } catch {
    return null;
  }
  const def = collectDefs(program).get(name);
  if (!def) return null;
  const starts = lineStarts(source);
  const off = (line: number, col: number) => (starts[line - 1] ?? source.length) + col - 1;
  const out: Record<string, string> = {};
  for (const a of def.attributes) out[a.name] = source.slice(off(a.value.loc.line, a.value.loc.col), off(a.value.loc.endLine, a.value.loc.endCol));
  return out;
}

/**
 * Set (or with `null`, remove) one attribute of a container: replaces the value on its line, or
 * adds `name: value` after the container's last attribute.
 */
export function setAttribute(source: string, container: string, attr: string, value: string | null): MoveResult {
  let program: Program;
  try {
    program = parse(tokenize(source));
  } catch {
    return { ok: false, error: 'Fix the errors in this file first, then try again.' };
  }
  const def = collectDefs(program).get(container);
  if (!def) return { ok: false, error: `'${container}' isn't defined in this file.` };
  const starts = lineStarts(source);
  const off = (line: number, col: number) => (starts[line - 1] ?? source.length) + col - 1;
  const lineEnd = (line: number) => (starts[line] ?? source.length + 1) - 1;
  const nl = source.includes('\r\n') ? '\r\n' : '\n';
  const existing = [...def.attributes].reverse().find((a) => a.name === attr);
  if (existing) {
    if (value === null) {
      // drop the whole line (with its line break)
      const s = starts[existing.loc.line - 1] ?? 0;
      const e = Math.min(source.length, (starts[existing.loc.line] ?? source.length));
      return { ok: true, text: source.slice(0, s) + source.slice(e) };
    }
    const s = off(existing.value.loc.line, existing.value.loc.col);
    const e = off(existing.value.loc.endLine, existing.value.loc.endCol);
    return { ok: true, text: source.slice(0, s) + value + source.slice(e) };
  }
  if (value === null) return { ok: true, text: source };
  // Insert before `children:` when present (attributes first, children last reads best), else after the last attribute.
  const kids = def.attributes.find((a) => a.name === 'children');
  const last = def.attributes[def.attributes.length - 1];
  if (kids) {
    const s = starts[kids.loc.line - 1] ?? 0;
    const indent = /^\s*/.exec(source.slice(s, lineEnd(kids.loc.line)))![0];
    return { ok: true, text: source.slice(0, s) + `${indent}${attr}: ${value}${nl}` + source.slice(s) };
  }
  const anchorLine = last ? last.value.loc.endLine : def.loc.line;
  const anchorText = source.slice(starts[(last ? last.loc.line : def.loc.line) - 1] ?? 0, lineEnd(last ? last.loc.line : def.loc.line)).replace(/\r$/, '');
  const indent = last ? /^\s*/.exec(anchorText)![0] : /^\s*/.exec(anchorText)![0] + '  ';
  const at = lineEnd(anchorLine) - (source[lineEnd(anchorLine) - 1] === '\r' ? 1 : 0);
  return { ok: true, text: source.slice(0, at) + `${nl}${indent}${attr}: ${value}` + source.slice(at) };
}

/** Which container definitions this file has (for finding the file to edit). */
export function definesContainer(source: string, name: string): boolean {
  try {
    return collectDefs(parse(tokenize(source))).has(name);
  } catch {
    return false;
  }
}
