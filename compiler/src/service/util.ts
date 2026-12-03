/** Small shared helpers: ranges, edit distance, identifier checks, doc links. */
import type { Loc } from '../ast';
import { VI_KEYWORDS } from '../token';

export function loc(line: number, col: number, endLine: number, endCol: number): Loc {
  return { line, col, endLine, endCol };
}

export function containsPos(l: Loc, line: number, col: number, inclusiveEnd = true): boolean {
  if (line < l.line || line > l.endLine) return false;
  if (line === l.line && col < l.col) return false;
  if (line === l.endLine && (inclusiveEnd ? col > l.endCol : col >= l.endCol)) return false;
  return true;
}

export function cmpPos(al: number, ac: number, bl: number, bc: number): number {
  return al - bl || ac - bc;
}

export function sameLoc(a: Loc, b: Loc): boolean {
  return a.line === b.line && a.col === b.col && a.endLine === b.endLine && a.endCol === b.endCol;
}

/** Ranges overlap or touch. */
export function overlaps(a: Loc, b: Loc): boolean {
  return cmpPos(a.line, a.col, b.endLine, b.endCol) <= 0 && cmpPos(b.line, b.col, a.endLine, a.endCol) <= 0;
}

export function editDistance(a: string, b: string): number {
  if (a === b) return 0;
  const m = a.length;
  const n = b.length;
  let prev = new Array<number>(n + 1);
  let cur = new Array<number>(n + 1);
  for (let j = 0; j <= n; j++) prev[j] = j;
  for (let i = 1; i <= m; i++) {
    cur[0] = i;
    for (let j = 1; j <= n; j++) {
      const cost = a.charCodeAt(i - 1) === b.charCodeAt(j - 1) ? 0 : 1;
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
    }
    [prev, cur] = [cur, prev];
  }
  return prev[n];
}

/** The closest candidates by edit distance (at most `max`, only reasonably close ones). */
export function closest(word: string, candidates: Iterable<string>, max = 3): string[] {
  const scored: Array<[string, number]> = [];
  const limit = Math.max(2, Math.ceil(word.length * 0.5));
  for (const c of candidates) {
    if (c === word) continue;
    const d = editDistance(word, c);
    if (d <= limit) scored.push([c, d]);
  }
  scored.sort((x, y) => x[1] - y[1] || x[0].localeCompare(y[0]));
  return scored.slice(0, max).map((s) => s[0]);
}

const IDENT_RE = /^[A-Za-z_][A-Za-z0-9_]*$/;
export function isIdentifier(s: string): boolean {
  return IDENT_RE.test(s);
}
export function isKeyword(s: string): boolean {
  return VI_KEYWORDS.has(s);
}

/** `[Learn more](vi-learn:<id>)`, with ids from docs/learn/index.json. */
export function learn(id: string | undefined): string {
  if (!id) return '';
  return `\n\n[Learn more](vi-learn:${id})`;
}

const LESSON_OF_ATTR: Record<string, string> = {};
const lessonFor = (lesson: string, names: string[]) => names.forEach((n) => (LESSON_OF_ATTR[n] = lesson));
lessonFor('size-and-space', ['size', 'space_inside', 'space_between', 'space_around']);
lessonFor('arrange-and-place', ['arrange', 'place']);
lessonFor('text', ['text', 'text_style']);
lessonFor('colour-shape-images', ['color', 'shape', 'image', 'shadow', 'see_through', 'outline', 'flip', 'tilt', 'animate', 'visible']);
lessonFor('kinds', ['button', 'input', 'search', 'icon', 'link']);
lessonFor('sound-and-video', ['audio', 'video']);
lessonFor('repeat', ['repeat']);
lessonFor('containers', ['children']);

/** Lesson (docs/learn/index.json id) for an attribute name. */
export function attrLesson(name: string): string {
  if (LESSON_OF_ATTR[name]) return LESSON_OF_ATTR[name]!;
  if (name.startsWith('on_')) return 'events';
  return 'containers';
}

export const BUILTIN_LESSON: Record<string, string> = {
  print: 'console-programs',
  visit: 'functions',
  play: 'sound-and-video',
  pause: 'sound-and-video',
  wait: 'timers',
  every: 'timers',
  stop: 'timers',
  random: 'functions',
  range: 'functions',
  go_to: 'screens',
  go_back: 'screens',
  rgb: 'colour-shape-images',
};

export const KEYWORD_LESSON: Record<string, string> = {
  main: 'first-app',
  if: 'control-flow',
  else: 'control-flow',
  for: 'control-flow',
  in: 'control-flow',
  while: 'control-flow',
  return: 'functions',
  and: 'control-flow',
  or: 'control-flow',
  not: 'control-flow',
  true: 'data',
  false: 'data',
  to: 'data',
  from: 'files',
  import: 'files',
  config: 'config',
  phone: 'screens',
  tablet: 'screens',
  desktop: 'screens',
};

/** Every lesson id a Learn more link can point to (checked against docs/learn/index.json by the tests). */
export function learnLinkTargets(): string[] {
  return [...new Set([...Object.values(LESSON_OF_ATTR), ...Object.values(BUILTIN_LESSON), ...Object.values(KEYWORD_LESSON), 'events', 'containers', 'arrange-and-place', 'text'])];
}

/** Pad a rank into a sortText prefix. */
export function rank(n: number, label: string): string {
  return String(n).padStart(2, '0') + '_' + label;
}
