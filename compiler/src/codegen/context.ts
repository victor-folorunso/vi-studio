/** Shared generator state, lexical scopes and expression contexts. */
import type { Loc } from '../ast';
import type { Diagnostic, Severity } from '../diagnostics';
import type { Analysis, ContainerInfo, FnInfo } from './analysis';
import { safeIdent } from './names';

export interface Gen {
  a: Analysis;
  diagnostics: Diagnostic[];
  seen: Set<string>;
  /** Containers used as go_to() targets. */
  screenTargets: Set<string>;
  /** Component names: locals and params must not shadow them. */
  components: Set<string>;
  /** every() is used: the module stops the previous version's timers when it loads. */
  usesTimers?: boolean;
  /** The project's JavaScript exports by name, with the module alias App.tsx imports them under. */
  js?: Map<string, { exp: import('../ast').JsExport; mod: string }>;
  /** Write TypeScript (App.tsx). False for the plain-JS console script. */
  ts: boolean;
  /** reset() is used: vi.keep records the starting values. */
  usesReset?: boolean;
  /** `config: languages:`, for the missing-translation check. */
  languages?: string[];
  /** Containers that are pages of an `arrange: pages` container (go_to switches that area). */
  pages?: Set<string>;
}

/** `: any` in TypeScript output, nothing in plain JS. */
export const anyType = (g: Gen): string => (g.ts ? ': any' : '');

export function report(g: Gen, severity: Severity, code: string, message: string, loc: Loc): void {
  const key = `${code}|${loc.line}:${loc.col}-${loc.endLine}:${loc.endCol}|${message}`;
  if (g.seen.has(key)) return;
  g.seen.add(key);
  g.diagnostics.push({
    message,
    severity,
    line: loc.line,
    col: loc.col,
    endLine: loc.endLine,
    endCol: loc.endCol,
    ...(loc.file ? { file: loc.file } : {}),
    code,
  });
}

export type BindingKind = 'local' | 'param' | 'for';
export interface Binding {
  js: string;
  kind: BindingKind;
}

/** A lexical scope: params, locals and for-loop variables. Nested functions come from FnInfo. */
export class Scope {
  readonly vars = new Map<string, Binding>();
  constructor(
    readonly parent: Scope | null,
    /** The function this scope belongs to (null for a plain container). */
    readonly fn: FnInfo | null,
  ) {}

  lookup(name: string): Binding | null {
    for (let s: Scope | null = this; s; s = s.parent) {
      const b = s.vars.get(name);
      if (b) return b;
    }
    return null;
  }

  /** Declare a Vi name, picking a JS name that does not clash. */
  declare(g: Gen, name: string, kind: BindingKind): Binding {
    const b = { js: safeIdent(name, g.components), kind };
    this.vars.set(name, b);
    return b;
  }
}

/** Where an expression is being generated. */
export interface ExprCtx {
  scope: Scope | null;
  /** Container whose attributes/children are being generated (local name lookup, ctx.self). */
  container: ContainerInfo | null;
  /** `ctx` is in scope (inside an attrs function or a children function). */
  hasCtx: boolean;
  /** Set to true when the generated code reads `ctx`. */
  ctxUsed: { v: boolean };
  /** Inside an async function: calls to async functions get `await`. */
  inAsync: boolean;
  /** Config / state initialisers: no state, function or container references. */
  constMode: boolean;
  /** In constMode: set when a state variable or user function is referenced. */
  dynamicRef?: { v: boolean };
  /** Bare words always become keyword strings (type: button, shape: circle). */
  keywords?: boolean;
}

export function fnCtx(scope: Scope, inAsync: boolean, container: ContainerInfo | null = null): ExprCtx {
  return { scope, container, hasCtx: false, ctxUsed: { v: false }, inAsync, constMode: false };
}
