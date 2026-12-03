/**
 * Tolerant scanner: a lexer that never throws, used for everything that must
 * work on broken code (cursor context, semantic fallback, colours, folding,
 * formatting). It follows the real lexer's rules (comments, multi-line strings,
 * paths, keywords) but recovers from unclosed brackets, strings and comments:
 *  - an unclosed string ends at the end of its line (unless the next line is
 *    indented deeper, like the real lexer's multi-line strings),
 *  - an unclosed comment ends at the end of its line,
 *  - an unclosed bracket is dropped when a later line is indented no deeper
 *    than the line that opened it and doesn't start with a closing bracket.
 */
import { VI_KEYWORDS } from '../token';

export type STokType = 'ident' | 'keyword' | 'number' | 'string' | 'path' | 'op' | 'comment';

export interface SToken {
  type: STokType;
  /** Identifier/keyword/operator text, number text, path text, or a string's raw source between the quotes. */
  text: string;
  line: number;
  col: number;
  endLine: number;
  endCol: number;
  /** Unterminated string or comment. */
  open?: boolean;
  /** For strings: the quote character. */
  quote?: string;
  /** Bracket depth before this token. */
  depth: number;
}

export interface LineInfo {
  /** Leading whitespace length (the real lexer counts a tab as one column). */
  indent: number;
  /** The line starts inside a bracket opened on an earlier line. */
  inBracket: boolean;
  /** The line starts inside a multi-line string. */
  inString: boolean;
  /** The line starts inside a multi-line comment. */
  inComment: boolean;
  /** No code tokens on this line (blank or comment only). */
  blank: boolean;
  /** Index of the first token on (or overlapping the start of) this line. */
  firstTok: number;
  /** One past the index of the last token starting on this line. */
  endTok: number;
  /** Logical line start (the line where the outermost bracket/string open at this line's start was opened). */
  logicalStart: number;
}

export interface Scan {
  lines: string[];
  tokens: SToken[];
  /** 1-based: info[line]. info[0] is unused. */
  info: LineInfo[];
}

const isDigit = (c: number): boolean => c >= 48 && c <= 57;
const isIdentStart = (c: number): boolean => (c >= 65 && c <= 90) || (c >= 97 && c <= 122) || c === 95;
const isIdentPart = (c: number): boolean => isIdentStart(c) || isDigit(c);
const isPathChar = (c: number): boolean => isIdentPart(c) || c === 45 || c === 46 || c === 47 || c === 92;
const OPEN: Record<string, string> = { '(': ')', '[': ']', '{': '}' };
const CLOSE = new Set([')', ']', '}']);
const TWO = new Set(['>=', '<=', '==', '!=']);

export function splitLines(source: string): string[] {
  const lines = source.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (l.charCodeAt(l.length - 1) === 13) lines[i] = l.slice(0, -1);
  }
  return lines;
}

function leading(s: string): number {
  let i = 0;
  while (i < s.length && (s.charCodeAt(i) === 32 || s.charCodeAt(i) === 9)) i++;
  return i;
}

export function scan(source: string, linesIn?: string[]): Scan {
  const lines = linesIn ?? splitLines(source);
  const tokens: SToken[] = [];
  const info: LineInfo[] = new Array(lines.length + 1);
  const stack: Array<{ ch: string; line: number; indent: number }> = [];
  // multi-line string / comment carried into the next line
  let carry: { kind: 'string'; tok: SToken; quote: number; openIndent: number } | { kind: 'comment'; tok: SToken } | null = null;

  for (let li = 0; li < lines.length; li++) {
    const ln = li + 1;
    const text = lines[li];
    const n = text.length;
    const ind = leading(text);
    const lineBlankText = ind === n;
    // the real lexer continues a string only onto blank lines or lines indented deeper
    if (carry && carry.kind === 'string' && !lineBlankText && ind <= carry.openIndent) {
      carry.tok.open = true;
      carry = null;
    }
    const startsInString = carry?.kind === 'string';
    const startsInComment = carry?.kind === 'comment';
    let i = 0;
    const firstTok = tokens.length;

    // Recover from unclosed brackets: a line indented no deeper than the opener's line.
    if (!carry && stack.length > 0 && !lineBlankText) {
      const c0 = text[ind];
      const outer = stack[0];
      if (ind <= outer.indent && !CLOSE.has(c0) && !(c0 === '<' && text[ind + 1] === '#')) stack.length = 0;
    }
    const inBracket = stack.length > 0;
    let logicalStart = ln;
    if (inBracket) logicalStart = info[stack[0].line]?.logicalStart ?? stack[0].line;

    if (carry && carry.kind === 'string') {
      // the real lexer continues a string only onto blank lines or lines indented deeper
      const c = carry;
      if (!lineBlankText && ind <= c.openIndent) {
        c.tok.open = true;
        carry = null;
      } else {
        logicalStart = info[c.tok.line]?.logicalStart ?? c.tok.line;
        const end = scanStringBody(text, 0, c.quote);
        if (end.closed) {
          c.tok.endLine = ln;
          c.tok.endCol = end.pos + 2;
          c.tok.text += '\n' + text.slice(0, end.pos);
          i = end.pos + 1;
          carry = null;
        } else {
          c.tok.endLine = ln;
          c.tok.endCol = n + 1;
          c.tok.text += '\n' + text;
          i = n;
        }
      }
    } else if (carry && carry.kind === 'comment') {
      const close = text.indexOf('#>');
      const c = carry;
      if (close >= 0) {
        c.tok.endLine = ln;
        c.tok.endCol = close + 3;
        c.tok.text += '\n' + text.slice(0, close + 2);
        i = close + 2;
        carry = null;
      } else {
        c.tok.endLine = ln;
        c.tok.endCol = n + 1;
        c.tok.text += '\n' + text;
        i = n;
      }
    }

    while (i < n) {
      const c = text.charCodeAt(i);
      if (c === 32 || c === 9 || c === 13 || c === 12 || c === 0xfeff) {
        i++;
        continue;
      }
      const col = i + 1;
      const depth = stack.length;
      if (c === 60 && text.charCodeAt(i + 1) === 35) {
        const close = text.indexOf('#>', i + 2);
        if (close >= 0) {
          tokens.push({ type: 'comment', text: text.slice(i, close + 2), line: ln, col, endLine: ln, endCol: close + 3, depth });
          i = close + 2;
        } else {
          const tok: SToken = { type: 'comment', text: text.slice(i), line: ln, col, endLine: ln, endCol: n + 1, depth };
          tokens.push(tok);
          // Multi-line comment: the real lexer continues to the next '#>'. Only carry it when one exists later.
          if (laterClose(lines, li + 1)) carry = { kind: 'comment', tok };
          else tok.open = true;
          i = n;
        }
        continue;
      }
      if (c === 35) {
        tokens.push({ type: 'comment', text: text.slice(i), line: ln, col, endLine: ln, endCol: n + 1, depth });
        i = n;
        continue;
      }
      if (isDigit(c)) {
        let j = i;
        while (j < n && isDigit(text.charCodeAt(j))) j++;
        if (text.charCodeAt(j) === 46 && isDigit(text.charCodeAt(j + 1))) {
          j++;
          while (j < n && isDigit(text.charCodeAt(j))) j++;
        }
        tokens.push({ type: 'number', text: text.slice(i, j), line: ln, col, endLine: ln, endCol: j + 1, depth });
        i = j;
        continue;
      }
      if (isIdentStart(c)) {
        let j = i + 1;
        while (j < n && isIdentPart(text.charCodeAt(j))) j++;
        const word = text.slice(i, j);
        tokens.push({ type: VI_KEYWORDS.has(word) ? 'keyword' : 'ident', text: word, line: ln, col, endLine: ln, endCol: j + 1, depth });
        i = j;
        continue;
      }
      if (c === 34 || c === 39) {
        const end = scanStringBody(text, i + 1, c);
        const tok: SToken = { type: 'string', text: '', quote: String.fromCharCode(c), line: ln, col, endLine: ln, endCol: 0, depth };
        tokens.push(tok);
        if (end.closed) {
          tok.text = text.slice(i + 1, end.pos);
          tok.endCol = end.pos + 2;
          i = end.pos + 1;
        } else {
          tok.text = text.slice(i + 1);
          tok.endCol = n + 1;
          // continue onto deeper-indented lines (real lexer rule), else unterminated
          const next = nextNonBlank(lines, li + 1);
          if (next >= 0 && leading(lines[next]) > ind) carry = { kind: 'string', tok, quote: c, openIndent: ind };
          else tok.open = true;
          i = n;
        }
        continue;
      }
      if (c === 92 || c === 64) {
        let j = i + 1;
        while (j < n && isPathChar(text.charCodeAt(j))) j++;
        tokens.push({ type: 'path', text: text.slice(i, j), line: ln, col, endLine: ln, endCol: j + 1, depth });
        i = j;
        continue;
      }
      const two = text.substr(i, 2);
      if (TWO.has(two)) {
        tokens.push({ type: 'op', text: two, line: ln, col, endLine: ln, endCol: col + 2, depth });
        i += 2;
        continue;
      }
      const ch = text[i];
      tokens.push({ type: 'op', text: ch, line: ln, col, endLine: ln, endCol: col + 1, depth });
      if (OPEN[ch]) stack.push({ ch, line: ln, indent: ind });
      else if (CLOSE.has(ch)) {
        for (let k = stack.length - 1; k >= 0; k--) {
          if (OPEN[stack[k].ch] === ch) {
            stack.length = k;
            break;
          }
        }
      }
      i++;
    }
    const endTok = tokens.length;
    let blank = true;
    for (let k = firstTok; k < endTok; k++) {
      if (tokens[k].type !== 'comment') {
        blank = false;
        break;
      }
    }
    if (startsInString && firstTok === endTok) blank = true;
    info[ln] = { indent: ind, inBracket, inString: startsInString, inComment: startsInComment, blank, firstTok, endTok, logicalStart };
  }
  if (carry) carry.tok.open = true;
  return { lines, tokens, info };
}

function laterClose(lines: string[], from: number): boolean {
  for (let k = from; k < lines.length; k++) if (lines[k].includes('#>')) return true;
  return false;
}

function nextNonBlank(lines: string[], from: number): number {
  for (let k = from; k < lines.length; k++) if (leading(lines[k]) < lines[k].length) return k;
  return -1;
}

function scanStringBody(text: string, from: number, quote: number): { closed: boolean; pos: number } {
  let j = from;
  while (j < text.length) {
    const c = text.charCodeAt(j);
    if (c === quote) return { closed: true, pos: j };
    if (c === 92) j++;
    j++;
  }
  return { closed: false, pos: text.length };
}

/** Code tokens (no comments) of the physical line. */
export function lineTokens(s: Scan, line: number): SToken[] {
  const inf = s.info[line];
  if (!inf) return [];
  const out: SToken[] = [];
  for (let k = inf.firstTok; k < inf.endTok; k++) if (s.tokens[k].type !== 'comment') out.push(s.tokens[k]);
  return out;
}

/** Code tokens (no comments) of a logical line spanning [start, end]. */
export function rangeTokens(s: Scan, start: number, end: number): SToken[] {
  const out: SToken[] = [];
  const a = s.info[start]?.firstTok ?? 0;
  const b = s.info[end]?.endTok ?? a;
  for (let k = a; k < b; k++) if (s.tokens[k].type !== 'comment') out.push(s.tokens[k]);
  return out;
}

/** Last physical line of the logical line starting at `start`. */
export function logicalEnd(s: Scan, start: number): number {
  let e = start;
  while (e + 1 < s.info.length && s.info[e + 1] && (s.info[e + 1].inBracket || s.info[e + 1].inString) && s.info[e + 1].logicalStart === start) e++;
  // a multi-line string token that started on this logical line
  return e;
}

/** Index of the token containing (or ending exactly at) the position, or -1. */
export function tokenAt(s: Scan, line: number, col: number): number {
  const inf = s.info[line];
  if (!inf) return -1;
  // a token from an earlier line may span into this one (multi-line string/comment)
  const from = Math.max(0, inf.firstTok - 1);
  for (let k = from; k < Math.max(inf.endTok, from + 1) && k < s.tokens.length; k++) {
    const t = s.tokens[k];
    if (before(line, col, t.line, t.col)) continue;
    if (before(t.endLine, t.endCol, line, col)) continue;
    return k;
  }
  return -1;
}

/** a < b */
export function before(al: number, ac: number, bl: number, bc: number): boolean {
  return al < bl || (al === bl && ac < bc);
}

/** Index of the first code/comment token starting at or after the position, or -1. */
export function tokenFrom(s: Scan, line: number, col: number): number {
  for (let l = line; l < s.info.length; l++) {
    const inf = s.info[l];
    if (!inf) continue;
    for (let k = inf.firstTok; k < inf.endTok; k++) {
      const t = s.tokens[k];
      if (!before(t.line, t.col, line, col)) return k;
    }
  }
  return -1;
}
