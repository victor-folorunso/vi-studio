import type { Loc } from './ast';

export type Severity = 'error' | 'warning' | 'info';

/**
 * A problem found while compiling. Lines and columns are 1-based;
 * endLine/endCol are exclusive. The Studio editor turns these straight into
 * squiggles, so give the tightest range you can.
 */
export interface Diagnostic {
  message: string;
  severity: Severity;
  line: number;
  col: number;
  endLine: number;
  endCol: number;
  /** Source file, for multi-file projects. Defaults to the file being compiled. */
  file?: string;
  /** Short stable code, e.g. 'parse/unexpected-token', 'codegen/unknown-container'. */
  code?: string;
}

/**
 * Thrown by the lexer and parser on a fatal error. `compile()` catches it and
 * turns it into a Diagnostic, so callers never see an exception.
 */
export class ViError extends Error {
  constructor(
    message: string,
    public readonly loc: Loc,
    public readonly code: string = 'error',
  ) {
    super(message);
    this.name = 'ViError';
  }

  toDiagnostic(file?: string): Diagnostic {
    return {
      message: this.message,
      severity: 'error',
      line: this.loc.line,
      col: this.loc.col,
      endLine: this.loc.endLine,
      endCol: this.loc.endCol,
      file,
      code: this.code,
    };
  }
}
