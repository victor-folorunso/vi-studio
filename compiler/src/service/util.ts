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

/** `[Learn more](vi-learn:<id>)` */
export function learn(id: string | undefined): string {
  return id ? `\n\n[Learn more](vi-learn:${id})` : '';
}

/** Lesson (docs/learn/index.json id) for an attribute name. */
export function attrLesson(name: string): string {
  if (name === 'repeat_by' || name === 'item') return 'repeat-by';
  if (name === 'children') return 'attr-children';
  if (name.startsWith('on_') || name === 'event_listeners') return 'attr-events';
  if (name.startsWith('text_') || name === 'audio_content' || name === 'video_content') return 'attr-text';
  if (name.startsWith('align_') || name.includes('padding') || name === 'margin') return 'attr-alignment';
  if (['color', 'background_image', 'background_image_blur'].includes(name)) return 'attr-appearance';
  if (['visibility', 'width', 'height', 'shape', 'position'].includes(name)) return 'attr-layout';
  if (['scrollable', 'type', 'placeholder', 'icon', 'id'].includes(name)) return 'attr-behavior';
  return 'attr-basics';
}

export const BUILTIN_LESSON: Record<string, string> = {
  visit: 'functions',
  play: 'functions',
  wait_sec: 'updating-the-display',
  random: 'functions',
  range: 'functions',
  length: 'functions',
  go_to: 'functions',
  go_back: 'functions',
  rgb: 'attr-appearance',
};

export const KEYWORD_LESSON: Record<string, string> = {
  main: 'main-container',
  if: 'control-flow',
  else: 'control-flow',
  for: 'control-flow',
  in: 'control-flow',
  while: 'control-flow',
  return: 'functions',
  and: 'booleans',
  or: 'booleans',
  not: 'booleans',
  true: 'booleans',
  false: 'booleans',
  to: 'data',
  from: 'imports',
  import: 'imports',
  config: 'config',
};

/** Pad a rank into a sortText prefix. */
export function rank(n: number, label: string): string {
  return String(n).padStart(2, '0') + '_' + label;
}
