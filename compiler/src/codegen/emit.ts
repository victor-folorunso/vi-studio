/** A small indentation-aware line writer (two spaces per level). */
export class Writer {
  private readonly out: string[] = [];
  private level = 0;

  constructor(level = 0) {
    this.level = level;
  }

  get indentLevel(): number {
    return this.level;
  }

  /** Current indentation as a string. */
  get pad(): string {
    return '  '.repeat(this.level);
  }

  /** Add a line (text containing newlines becomes several lines, all indented). */
  line(text = ''): this {
    for (const part of text.split('\n')) this.out.push(part === '' ? '' : this.pad + part);
    return this;
  }

  /** Add already-indented lines (from a nested Writer) as they are. */
  raw(lines: string[]): this {
    this.out.push(...lines);
    return this;
  }

  indent(fn: () => void): this {
    this.level++;
    try {
      fn();
    } finally {
      this.level--;
    }
    return this;
  }

  /** `open` line, indented body, `close` line. */
  block(open: string, close: string, fn: () => void): this {
    this.line(open);
    this.indent(fn);
    this.line(close);
    return this;
  }

  get lines(): string[] {
    return this.out;
  }

  toString(): string {
    return this.out.join('\n');
  }
}

/** Maximum line width before a construct is broken over several lines. */
export const MAX_LINE = 100;
