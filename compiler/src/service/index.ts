/**
 * Vi language service: editor intelligence (IntelliSense) built on the real
 * lexer, parser and scope rules. Editor-agnostic: Studio adapts these results
 * to Monaco providers. All positions are 1-based (line, col), like Monaco.
 *
 * Contract: see docs/ARCHITECTURE.md section 5. Functions must never throw,
 * must tolerate broken/incomplete code (the user is mid-typing), and should
 * answer in a few milliseconds on files of a few thousand lines.
 *
 * Usage:
 *   const doc = createDocument(source);      // parse once per edit (cached)
 *   getCompletions(doc, { line, col });
 */
import type { Loc, Program } from '../ast';
import type { Diagnostic } from '../diagnostics';
import { buildDocument, type DocumentOptions } from './document';
export type { DocumentOptions } from './document';
import { completions } from './completions';
import { hover } from './hover';
import { signatureHelp } from './signature';
import { definition, highlights, prepare, references, rename } from './navigation';
import { documentSymbols } from './outline';
import { codeActions } from './codeActions';
import { semanticTokens } from './semantic';
import { colors } from './colors';
import { formatEdits } from './format';
import { applyTextEdits, nestEdits, nestedText } from './nest';
import { foldingRanges } from './folding';

export interface Position {
  line: number;
  col: number;
}

/** A parsed snapshot of one file. Build one per edit and reuse it for all queries. */
export interface ViDocument {
  source: string;
  /** Null when the file doesn't parse; services then fall back to token-level heuristics. */
  program: Program | null;
  diagnostics: Diagnostic[];
  /** Implementation-private caches (symbol table, token list, …). */
  readonly internal: unknown;
}

export type SymbolKind =
  | 'file'
  | 'container'
  | 'function'
  | 'parameterised_container'
  | 'variable'
  | 'parameter'
  | 'local'
  | 'attribute'
  | 'keyword'
  | 'builtin'
  | 'value' // attribute value words: max, center, bold, colours…
  | 'snippet'
  | 'event'
  | 'icon'
  | 'config';

export interface CompletionItem {
  label: string;
  kind: SymbolKind;
  /** Text to insert. May contain Monaco snippet syntax ($1, ${1:name}) when isSnippet. */
  insertText: string;
  isSnippet?: boolean;
  /** Text the editor matches what you typed against (default: label). */
  filterText?: string;
  /** One-line type/signature shown on the right, e.g. "number | max" or "(item) → container". */
  detail?: string;
  /** Markdown documentation shown in the side panel. */
  documentation?: string;
  /** Lower sorts first; use to rank by context relevance. */
  sortText?: string;
  /** Replace this range instead of the word at the cursor. */
  range?: Loc;
  /** Re-trigger completion after accepting (e.g. after inserting "attr: "). */
  retrigger?: boolean;
}

export interface Hover {
  /** Markdown. */
  contents: string;
  range: Loc;
}

export interface SignatureHelp {
  signatures: Array<{ label: string; documentation?: string; parameters: Array<{ label: string; documentation?: string }> }>;
  activeSignature: number;
  activeParameter: number;
}

export interface Location {
  range: Loc;
  /** Undefined = same file. */
  file?: string;
}

export interface DocumentSymbol {
  name: string;
  kind: SymbolKind;
  detail?: string;
  range: Loc;
  selectionRange: Loc;
  children: DocumentSymbol[];
}

export interface TextEdit {
  range: Loc;
  newText: string;
}

export interface CodeAction {
  title: string;
  /** Diagnostic codes this fixes, if any. */
  fixes?: string[];
  edits: TextEdit[];
  isPreferred?: boolean;
  /** 'refactor' for restructuring (not a fix). Default: quick fix. */
  kind?: 'quickfix' | 'refactor';
  /** Files the host must create first (project-relative; never overwrite an existing file). */
  newFiles?: { path: string; text: string }[];
}

export interface SemanticToken {
  range: Loc;
  type: 'container' | 'function' | 'variable' | 'parameter' | 'attribute' | 'value' | 'event' | 'builtin';
  modifiers?: Array<'declaration' | 'readonly' | 'local' | 'unknown'>;
}

export interface ColorInfo {
  range: Loc;
  /** 0–255 channels; alpha 0–1. */
  rgba: [number, number, number, number];
}

/** Run a service; never throw (the editor calls these on every keystroke). */
function safe<T>(fallback: T, f: () => T): T {
  try {
    return f();
  } catch (e) {
    if (typeof process !== 'undefined' && process.env?.VI_SERVICE_DEBUG) throw e;
    return fallback;
  }
}

/** `options.files`: the project's other .vi files, so imported names resolve. */
export function createDocument(source: string, options: DocumentOptions = {}): ViDocument {
  return safe<ViDocument>({ source, program: null, diagnostics: [], internal: null }, () => buildDocument(String(source ?? ''), options));
}
/** Context-aware completions (see ARCHITECTURE.md §5 for the rules). */
export function getCompletions(doc: ViDocument, pos: Position): CompletionItem[] {
  return safe([], () => completions(doc, pos));
}
export function getHover(doc: ViDocument, pos: Position): Hover | null {
  return safe(null, () => hover(doc, pos));
}
export function getSignatureHelp(doc: ViDocument, pos: Position): SignatureHelp | null {
  return safe(null, () => signatureHelp(doc, pos));
}
export function getDefinition(doc: ViDocument, pos: Position): Location[] {
  return safe([], () => definition(doc, pos));
}
export function getReferences(doc: ViDocument, pos: Position, includeDeclaration = true): Location[] {
  return safe([], () => references(doc, pos, includeDeclaration));
}
export function getDocumentHighlights(doc: ViDocument, pos: Position): Array<{ range: Loc; kind: 'read' | 'write' }> {
  return safe([], () => highlights(doc, pos));
}
/** null = can't rename here. Otherwise the edits to apply (all occurrences in scope). */
export function prepareRename(doc: ViDocument, pos: Position): { range: Loc; placeholder: string } | null {
  return safe(null, () => prepare(doc, pos));
}
export function getRenameEdits(doc: ViDocument, pos: Position, newName: string): TextEdit[] | { error: string } {
  return safe<TextEdit[] | { error: string }>({ error: 'Rename failed.' }, () => rename(doc, pos, newName));
}
/** Outline: containers (nested by children / local definitions), functions, variables, config. */
export function getDocumentSymbols(doc: ViDocument): DocumentSymbol[] {
  return safe([], () => documentSymbols(doc));
}
/** Quick fixes for diagnostics in range, plus refactors (e.g. "Extract to container"). */
export function getCodeActions(doc: ViDocument, range: Loc, diagnostics: Diagnostic[]): CodeAction[] {
  return safe([], () => codeActions(doc, range, diagnostics ?? []));
}
export function getSemanticTokens(doc: ViDocument): SemanticToken[] {
  return safe([], () => semanticTokens(doc));
}
/** Colour swatches for red, blue[600], rgb(…) values. */
export function getColors(doc: ViDocument): ColorInfo[] {
  return safe([], () => colors(doc));
}
export interface FormatOptions {
  /** Also move containers used by only one parent inside that parent (see nest.ts). */
  nestContainers?: boolean;
}

/** Indentation-aware formatting: 2-space indent, `attr: value` spacing, blank line between top-level blocks. */
export function format(doc: ViDocument, options: FormatOptions = {}): TextEdit[] {
  return safe([], () => {
    const nested = options.nestContainers ? nestedText(doc) : null;
    if (nested === null) return formatEdits(doc);
    const text = applyTextEdits(nested, formatEdits(buildDocument(nested)));
    const lines = doc.source.split('\n');
    const last = lines[lines.length - 1] ?? '';
    return [{ range: { line: 1, col: 1, endLine: lines.length, endCol: last.length + 1 }, newText: text }];
  });
}

/** Move containers used by only one parent inside that parent. Empty when there is nothing to nest. */
export function nestContainers(doc: ViDocument): TextEdit[] {
  return safe([], () => nestEdits(doc));
}
/** Folding ranges by indentation blocks and multi-line comments. */
export function getFoldingRanges(doc: ViDocument): Array<{ startLine: number; endLine: number; kind?: 'comment' | 'region' }> {
  return safe([], () => foldingRanges(doc));
}

/** Drag-and-drop from the phone preview: move a container between/within children lists. */
export { appManifest, slugify, type AppManifest } from './appManifest';
export { moveContainer, definesContainer, setAttribute, containerAttributes, snapSpacing, SPACING_STEPS, type MoveRequest, type MoveResult, type DropPlace } from './layoutEdit';
