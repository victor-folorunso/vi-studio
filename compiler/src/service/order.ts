/**
 * Attribute order for the formatter: inside each container, attributes are grouped
 *
 *   what it is → size → look → text → layout → children → events
 *
 * and sorted alphabetically inside a group. Only blocks where every line is an attribute are
 * reordered (so function bodies with statements stay as written), and a block is left alone when it
 * has a blank line between its attributes (the person grouped them by hand), names one attribute
 * twice (the last one wins, so order matters) or holds a comment that ends the block. A comment
 * line moves with the attribute below it.
 */
import { ATTRIBUTES } from '../vocab';

const GROUPS: Array<[number, RegExp]> = [
  [0, /^(button|input|search|link|icon|image|audio|video|repeat|visible)$/],
  [1, /^size$/],
  [3, /^text(_style)?$/],
  [4, /^(arrange|place|space_inside|space_between|space_around)$/],
  [5, /^children$/],
  [6, /^on_\w+$/],
];

/** Group of an attribute; anything else (colour, shape, image, shadow…) is "look". */
export function attributeGroup(name: string): number {
  for (const [g, re] of GROUPS) if (re.test(name)) return g;
  return 2;
}

const KNOWN = new Set(ATTRIBUTES.map((a) => a.name));
/** Blocks whose attributes are settings, not a container's: their order is the person's. */
const SKIP_HEADERS = new Set(['config', 'splash', 'screens']);

const KEY = /^\s*([A-Za-z_]\w*)\s*:/;
const HEADER = /:\s*(<#.*#>\s*|#(?!>).*)?$/;

/** Per line: does it start inside a block comment or a string that began on an earlier line? */
function continuationLines(lines: string[]): boolean[] {
  const out: boolean[] = [];
  let mode: 'code' | 'comment' | '"' | "'" = 'code';
  for (const line of lines) {
    out.push(mode !== 'code');
    for (let i = 0; i < line.length; i++) {
      const c = line[i];
      if (mode === 'comment') {
        if (c === '#' && line[i + 1] === '>') { mode = 'code'; i++; }
      } else if (mode === '"' || mode === "'") {
        if (c === '\\') i++;
        else if (c === mode) mode = 'code';
      } else if (c === '<' && line[i + 1] === '#') { mode = 'comment'; i++; }
      else if (c === '#') break;
      else if (c === '"' || c === "'") mode = c;
    }
  }
  return out;
}

const indentOf = (s: string) => /^ */.exec(s)![0].length;
const blank = (s: string) => s.trim() === '';
const isComment = (s: string) => /^\s*(#|<#)/.test(s);

/** Reorder attributes in every container block of `text` (lines joined with `eol`). */
export function orderAttributes(text: string, eol = '\n'): string {
  const lines = text.split(/\r?\n/);
  const cont = continuationLines(lines);
  const out = sortRange(lines, cont, 0, lines.length);
  return out.join(eol);
}

/** Lines [from, to) of one level; returns them with every block inside sorted. */
function sortRange(lines: string[], cont: boolean[], from: number, to: number): string[] {
  const result: string[] = [];
  let i = from;
  while (i < to) {
    const line = lines[i]!;
    // a header line followed by a deeper block
    if (!cont[i] && !blank(line) && !isComment(line) && HEADER.test(line)) {
      const ind = indentOf(line);
      let end = i + 1;
      while (end < to && (blank(lines[end]!) || cont[end] || indentOf(lines[end]!) > ind)) end++;
      // trailing blank lines belong to the level above
      let last = end;
      while (last > i + 1 && blank(lines[last - 1]!)) last--;
      if (last > i + 1) {
        const inner = sortRange(lines, cont, i + 1, last);
        const name = /^\s*(?:main\s+)?([A-Za-z_]\w*)/.exec(line)?.[1] ?? '';
        // children keep their order (it is the order on screen); action blocks hold statements
        const keep = SKIP_HEADERS.has(name) || name === 'children' || name.startsWith('on_');
        result.push(line, ...(keep ? inner : sortBlock(inner, cont.slice(i + 1, last))));
        for (let k = last; k < end; k++) result.push(lines[k]!);
        i = end;
        continue;
      }
    }
    result.push(line);
    i++;
  }
  return result;
}

/** One block's lines (already sorted inside): reorder its direct items when it is safe. */
function sortBlock(lines: string[], cont: boolean[]): string[] {
  const ind = indentOf(lines[0]!);
  interface Item { key: string; lines: string[] }
  const items: Item[] = [];
  let pending: string[] = [];
  for (let k = 0; k < lines.length; k++) {
    const l = lines[k]!;
    if (blank(l)) {
      // a blank line inside an item's own block is part of it; between attributes it is the person's grouping
      const next = lines.slice(k + 1).find((x) => !blank(x));
      const host = pending.length ? pending : items[items.length - 1]?.lines;
      if (!next || indentOf(next) <= ind || !host) return lines;
      host.push(l);
      continue;
    }
    if (cont[k] || indentOf(l) > ind) {
      const host = pending.length ? pending : items[items.length - 1]?.lines;
      if (!host) return lines;
      host.push(l);
      continue;
    }
    if (indentOf(l) < ind) return lines;
    if (isComment(l)) {
      pending.push(l);
      continue;
    }
    const key = KEY.exec(l)?.[1];
    if (!key || !KNOWN.has(key) || /^\s*[A-Za-z_]\w*\s*:\s*=/.test(l)) return lines;
    items.push({ key, lines: [...pending, l] });
    pending = [];
  }
  if (pending.length || items.length < 2) return lines;
  if (new Set(items.map((x) => x.key)).size !== items.length) return lines;
  const sorted = [...items].sort((a, b) => attributeGroup(a.key) - attributeGroup(b.key) || a.key.localeCompare(b.key));
  return sorted.flatMap((x) => x.lines);
}
