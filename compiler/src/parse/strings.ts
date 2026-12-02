/**
 * String literal helpers shared by the lexer and the parser.
 *
 * The lexer keeps the exact source text between the quotes of every string
 * token in `Token.raw`, so the parser can split "{expr}" placeholders out of it
 * and map each placeholder back to its real line/column in the source.
 */
import type { Loc } from '../ast';
import { ViError } from '../diagnostics';

/** A `{expr}` placeholder found in a string. */
export interface RawPlaceholder {
  /** Source text between the braces. */
  src: string;
  /** Position of the first character of `src`. */
  line: number;
  col: number;
  /** Range of the placeholder including its braces. */
  loc: Loc;
}

export type RawPart = string | RawPlaceholder;

/**
 * Splits the raw text of a string literal into text and placeholders.
 *  - Backslash escapes: \n \t \r; any other escaped char stands for itself (\" \\ \{).
 *  - `{{` and `}}` are literal braces; a lone `}` is kept as is.
 *  - A line break inside the string (multi-line string) becomes one space,
 *    swallowing the spaces around it.
 * (line, col) is the position of raw[0]. With `strict`, an unclosed `{`
 * throws; otherwise it is kept as literal text.
 */
export function scanString(raw: string, line: number, col: number, strict: boolean): RawPart[] {
  const parts: RawPart[] = [];
  const n = raw.length;
  let buf = '';
  let i = 0;
  let l = line;
  let c = col;
  const step = (): void => {
    if (raw.charCodeAt(i) === 10) {
      l++;
      c = 1;
    } else {
      c++;
    }
    i++;
  };

  while (i < n) {
    const ch = raw[i];
    if (ch === '\\' && i + 1 < n) {
      step();
      const e = raw[i];
      buf += e === 'n' ? '\n' : e === 't' ? '\t' : e === 'r' ? '\r' : e;
      step();
      continue;
    }
    if (ch === '\r') {
      step();
      continue;
    }
    if (ch === '\n') {
      let end = buf.length;
      while (end > 0 && buf.charCodeAt(end - 1) === 32) end--;
      buf = buf.slice(0, end);
      step();
      while (i < n && (raw[i] === ' ' || raw[i] === '\t' || raw[i] === '\r')) step();
      buf += ' ';
      continue;
    }
    if (ch === '{') {
      if (raw[i + 1] === '{') {
        buf += '{';
        step();
        step();
        continue;
      }
      const close = findClosingBrace(raw, i + 1);
      if (close < 0) {
        if (strict) {
          throw new ViError(
            "This '{' is never closed. Close it with '}', or write '{{' for a literal brace.",
            { line: l, col: c, endLine: l, endCol: c + 1 },
            'parse/unclosed-placeholder',
          );
        }
        buf += '{';
        step();
        continue;
      }
      if (buf) parts.push(buf);
      buf = '';
      const sl = l;
      const sc = c;
      step();
      const il = l;
      const ic = c;
      const src = raw.slice(i, close);
      while (i < close) step();
      step(); // past '}'
      parts.push({ src, line: il, col: ic, loc: { line: sl, col: sc, endLine: l, endCol: c } });
      continue;
    }
    if (ch === '}' && raw[i + 1] === '}') {
      buf += '}';
      step();
      step();
      continue;
    }
    buf += ch;
    step();
  }
  if (buf) parts.push(buf);
  return parts;
}

/** Index of the `}` closing a placeholder whose content starts at `from`, or -1. */
function findClosingBrace(raw: string, from: number): number {
  let depth = 0;
  let quote = '';
  for (let j = from; j < raw.length; j++) {
    const ch = raw[j];
    if (quote) {
      if (ch === quote) quote = '';
      continue;
    }
    if (ch === '"' || ch === "'") quote = ch;
    else if (ch === '{') depth++;
    else if (ch === '}') {
      if (depth === 0) return j;
      depth--;
    }
  }
  return -1;
}

/** The token value of a string: escapes decoded, placeholders kept as `{src}`. */
export function decodeString(raw: string): string {
  let out = '';
  for (const p of scanString(raw, 1, 1, false)) out += typeof p === 'string' ? p : `{${p.src}}`;
  return out;
}
