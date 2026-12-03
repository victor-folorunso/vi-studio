/**
 * The `vi` language for Monaco:
 *  - language configuration from docs/language/language-configuration.json (the VS Code extension's),
 *  - a Monarch tokenizer whose word lists come from `@vi/compiler`'s `vocab`,
 *  - themes (wibro tokens) incl. semantic token colours,
 *  - IntelliSense providers that adapt `@vi/compiler`'s `service` 1:1, with simple
 *    word/vocab-based fallbacks while the service still returns empty results.
 */
import { monaco } from './monaco';
import { service, vocab, type Program, type Diagnostic, type Loc } from '@vi/compiler';
import langConfigJson from '../../../../docs/language/language-configuration.json';
import { viService, type ServiceArgs, type ServiceMethod, type ServiceResult, type WorkerSymbols } from './vi-service';
import { settings } from '$lib/stores/settings.svelte';

/** Refactors that create files ("Move 'header' to main_screen/header.vi"). */
export const REFACTOR_COMMAND = 'vi.refactor.applyWithFiles';
export interface TextEditLike { range: Loc; newText: string }
type RefactorHandler = (model: monaco.editor.ITextModel, edits: TextEditLike[], files: { path: string; text: string }[]) => Promise<void>;
let refactorHandler: RefactorHandler | null = null;
/** The editor store creates the files and applies the edits. */
export function setRefactorHandler(h: RefactorHandler) {
  refactorHandler = h;
}

type ViDocument = ReturnType<typeof service.createDocument>;
type SvcCompletion = ReturnType<typeof service.getCompletions>[number];
type SvcSymbol = ReturnType<typeof service.getDocumentSymbols>[number];
type SymbolKind = SvcCompletion['kind'];

export const VI = 'vi';
const L = monaco.languages;

// ── Helpers ─────────────────────────────────────────────────────────────────

export function locToRange(l: Loc): monaco.IRange {
  return {
    startLineNumber: l.line,
    startColumn: l.col,
    endLineNumber: l.endLine,
    endColumn: l.endLine === l.line && l.endCol <= l.col ? l.col + 1 : l.endCol,
  };
}
const pos = (p: monaco.Position) => ({ line: p.lineNumber, col: p.column });
const names = (xs: Array<string | { name: string }>) => xs.map((x) => (typeof x === 'string' ? x : x.name));

/** Diagnostics → Monaco markers. */
export function toMarkers(diags: Diagnostic[]): monaco.editor.IMarkerData[] {
  return diags.map((d) => ({
    ...locToRange(d),
    message: d.message,
    code: d.code,
    source: 'vi',
    severity:
      d.severity === 'error'
        ? monaco.MarkerSeverity.Error
        : d.severity === 'warning'
          ? monaco.MarkerSeverity.Warning
          : monaco.MarkerSeverity.Info,
  }));
}

// ── Document cache (one ViDocument per model version, shared with the compile) ──

const docCache = new Map<string, { version: number; doc: ViDocument }>();
/** Last successful parse per model (from compile()); used by fallbacks. */
const lastPrograms = new Map<string, Program>();

export function getDoc(model: monaco.editor.ITextModel): ViDocument {
  const key = model.uri.toString();
  const v = model.getVersionId();
  const hit = docCache.get(key);
  if (hit && hit.version === v) return hit.doc;
  let doc: ViDocument;
  try {
    doc = service.createDocument(model.getValue());
  } catch {
    doc = { source: model.getValue(), program: null, diagnostics: [], internal: null };
  }
  docCache.set(key, { version: v, doc });
  return doc;
}

export function setLastProgram(model: monaco.editor.ITextModel, program: Program | null) {
  if (program) lastPrograms.set(model.uri.toString(), program);
}

export function forgetModel(uri: string) {
  docCache.delete(uri);
  workerSymbols.delete(uri);
  viService.close(uri);
  lastPrograms.delete(uri);
}

/** Never let a service bug break the editor. */
function safe<T>(f: () => T, fallback: T): T {
  try {
    return f();
  } catch (e) {
    console.warn('[vi service]', e);
    return fallback;
  }
}

const CANCELLED = Symbol('cancelled');

/**
 * Ask the language service. Answers come from the worker (one document per model version);
 * without a worker, the service runs here on the UI thread. CANCELLED = the version moved on.
 */
async function ask<M extends ServiceMethod>(
  model: monaco.editor.ITextModel,
  method: M,
  args: ServiceArgs<M>,
  token?: monaco.CancellationToken,
): Promise<ServiceResult<M> | null | typeof CANCELLED> {
  const o = await viService.query(model, method, args, token);
  if (o.ok) return o.value;
  if (o.reason === 'cancelled' || model.isDisposed()) return CANCELLED;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return safe(() => (service[method] as (...a: any[]) => ServiceResult<M>)(getDoc(model), ...args), null);
}

/** Outline symbols per model, from the latest worker compile (keeps Outline/breadcrumbs synchronous). */
const workerSymbols = new Map<string, { version: number; symbols: WorkerSymbols }>();
export function setWorkerSymbols(model: monaco.editor.ITextModel, version: number, symbols: WorkerSymbols) {
  workerSymbols.set(model.uri.toString(), { version, symbols });
}

// ── Learn links in docs: [Learn more](vi-learn:attr-text) ─────────────────────
// Monaco's markdown sanitizer drops unknown URI schemes, so vi-learn: links are rewritten
// to a trusted command link that opens the lesson. A link opener also handles raw vi-learn: URIs.

export const OPEN_LESSON_COMMAND = 'vi.openLesson';
let lessonOpener: (id: string) => void = () => {};
export function setLessonOpener(f: (id: string) => void) {
  lessonOpener = f;
}
export function learnLinksToCommands(value: string): string {
  return value.replace(/\]\(vi-learn:([\w-]+)\)/g, (_m, id: string) => `](command:${OPEN_LESSON_COMMAND}?${encodeURIComponent(JSON.stringify([id]))} "Open the lesson")`);
}
function md(value: string | undefined): monaco.IMarkdownString | undefined {
  if (!value) return undefined;
  return { value: learnLinksToCommands(value), isTrusted: { enabledCommands: [OPEN_LESSON_COMMAND] } };
}
function registerLearnLinks() {
  monaco.editor.registerCommand(REFACTOR_COMMAND, (_accessor: unknown, uri: unknown, version: unknown, edits: unknown, files: unknown) => {
    const model = monaco.editor.getModel(monaco.Uri.parse(String(uri)));
    if (!model || !refactorHandler) return;
    if (model.getVersionId() !== version) return; // the file changed since the action was offered
    void refactorHandler(model, edits as TextEditLike[], files as { path: string; text: string }[]);
  });
  monaco.editor.registerCommand(OPEN_LESSON_COMMAND, (_accessor: unknown, id: unknown) => {
    if (typeof id === 'string') lessonOpener(id);
  });
  monaco.editor.registerLinkOpener({
    open(uri: monaco.Uri) {
      if (uri.scheme !== 'vi-learn') return false;
      lessonOpener(uri.path || uri.authority);
      return true;
    },
  });
}

/** Project file → model URI (set by the editor store, for cross-file locations). */
let fileUri: (file: string) => monaco.Uri | null = () => null;
export function setFileUriResolver(f: (file: string) => monaco.Uri | null) {
  fileUri = f;
}

// ── Symbols found by a quick scan (fallback when the service is empty) ─────────

interface ScannedSymbols {
  containers: Array<{ name: string; line: number; col: number }>;
  functions: Array<{ name: string; params: string[]; line: number; col: number }>;
  variables: Array<{ name: string; line: number; col: number }>;
}

function scan(model: monaco.editor.ITextModel): ScannedSymbols {
  const out: ScannedSymbols = { containers: [], functions: [], variables: [] };
  const prog = lastPrograms.get(model.uri.toString());
  const lines = model.getLinesContent();
  let inComment = false;
  lines.forEach((text, i) => {
    let t = text;
    if (inComment) {
      const end = t.indexOf('#>');
      if (end < 0) return;
      inComment = false;
      t = ' '.repeat(end + 2) + t.slice(end + 2);
    }
    t = t.replace(/<#.*?#>/g, (m) => ' '.repeat(m.length));
    const open = t.indexOf('<#');
    if (open >= 0) {
      inComment = true;
      t = t.slice(0, open);
    }
    let m: RegExpMatchArray | null;
    if ((m = t.match(/^(\s*)([A-Za-z_]\w*)\s*\(([^)]*)\)\s*:\s*$/))) {
      out.functions.push({ name: m[2], params: m[3].split(',').map((s) => s.trim()).filter(Boolean), line: i + 1, col: m[1].length + 1 });
    } else if ((m = t.match(/^(\s*)(?:main\s+)?([A-Za-z_]\w*(?:\s*,\s*[A-Za-z_]\w*)*)\s*:\s*$/))) {
      const indent = m[1].length;
      const isAttr = vocab.ATTRIBUTE_NAMES.has(m[2]) || ['config', 'splash', 'screens', 'else'].includes(m[2]);
      if (!isAttr && (indent === 0 || /children/.test(lines.slice(Math.max(0, i - 40), i).join('\n')))) {
        let col = t.indexOf(m[2]) + 1;
        for (const n of m[2].split(',').map((s) => s.trim())) {
          out.containers.push({ name: n, line: i + 1, col });
          col += n.length + 1;
        }
      }
    } else if ((m = t.match(/^([A-Za-z_]\w*)\s*=(?!=)/))) {
      out.variables.push({ name: m[1], line: i + 1, col: 1 });
    }
  });
  if (prog) {
    const have = new Set(out.containers.map((c) => c.name));
    const walk = (cs: Program['containers']) =>
      cs.forEach((c) => {
        if (!have.has(c.name)) out.containers.push({ name: c.name, line: c.nameLoc.line, col: c.nameLoc.col });
        walk(c.children);
      });
    walk(prog.containers);
  }
  return out;
}

// ── Language registration ───────────────────────────────────────────────────

let registered = false;

export function registerVi() {
  if (registered) return;
  registered = true;

  L.register({ id: VI, extensions: ['.vi'], aliases: ['Vi', 'vi'] });

  // The extension's language-configuration.json (strings → RegExp where Monaco needs them).
  const cfg = langConfigJson as unknown as {
    comments: { lineComment?: string; blockComment: [string, string] };
    brackets: Array<[string, string]>;
    autoClosingPairs: Array<{ open: string; close: string; notIn?: string[] }>;
    surroundingPairs: Array<[string, string]>;
    folding?: { markers?: { start: string; end: string } };
    indentationRules?: { increaseIndentPattern: string; decreaseIndentPattern: string };
  };
  L.setLanguageConfiguration(VI, {
    comments: { lineComment: '#', blockComment: cfg.comments.blockComment },
    brackets: cfg.brackets,
    autoClosingPairs: cfg.autoClosingPairs,
    surroundingPairs: cfg.surroundingPairs.map(([open, close]) => ({ open, close })),
    folding: {
      offSide: true,
      markers: cfg.folding?.markers ? { start: new RegExp(cfg.folding.markers.start), end: new RegExp(cfg.folding.markers.end) } : undefined,
    },
    indentationRules: cfg.indentationRules
      ? {
          increaseIndentPattern: new RegExp(cfg.indentationRules.increaseIndentPattern),
          decreaseIndentPattern: new RegExp(cfg.indentationRules.decreaseIndentPattern),
        }
      : undefined,
    onEnterRules: [{ beforeText: /:\s*(<#.*#>\s*|#(?!>).*)?$/, action: { indentAction: L.IndentAction.Indent } }],
    wordPattern: /-?\d*\.\d\w*|[A-Za-z_]\w*/,
  });

  L.setMonarchTokensProvider(VI, monarch());
  registerProviders();
}

function monarch(): monaco.languages.IMonarchLanguage {
  const kw = names(vocab.KEYWORDS).filter((k) => !['true', 'false', 'empty', 'from', 'import'].includes(k));
  return {
    defaultToken: '',
    keywords: kw,
    imports: ['from', 'import'],
    booleans: ['true', 'false', 'empty'],
    colors: vocab.COLOR_NAMES,
    specials: names(vocab.SPECIAL_VALUES),
    values: [...names(vocab.SHAPES), ...names(vocab.FONTS)],
    builtins: names(vocab.BUILTINS),
    attributes: names(vocab.ATTRIBUTES),
    events: vocab.EVENT_NAMES,
    tokenizer: {
      root: [
        [/<#/, 'comment', '@comment'],
        [/^(\s*)(main)(\s+)([A-Za-z_]\w*)/, ['white', 'keyword', 'white', 'entity.type.container']],
        // container / attribute block header: `name:` (or `a, b:`) at the end of a line
        [/^(\s*)([A-Za-z_]\w*)(?=\s*(?:,\s*[A-Za-z_]\w*\s*)*:\s*(?:<#.*|#.*)?$)/, ['white', { cases: { '@attributes': 'variable.property', '@default': 'entity.type.container' } }]],
        { include: '@expr' },
      ],
      expr: [
        [/[A-Za-z_]\w*(?=\s*\()/, { cases: { '@builtins': 'support.function', '@keywords': 'keyword', '@default': 'entity.function' } }],
        [/[A-Za-z_]\w*(?=\s*:(?!:))/, { cases: { '@attributes': 'variable.property', '@events': 'variable.property', '@default': 'variable.key' } }],
        [
          /[A-Za-z_]\w*/,
          {
            cases: {
              '@booleans': 'constant.language',
              '@imports': 'keyword.import',
              '@keywords': 'keyword',
              '@colors': 'constant.color',
              '@specials': 'constant.special',
              '@values': 'constant.value',
              '@builtins': 'support.function',
              '@default': 'identifier',
            },
          },
        ],
        [/#.*$/, 'comment'],
        [/@[\w.\-/]+/, 'string.path'],
        [/\d+\.\d+/, 'number.float'],
        [/\d+/, 'number'],
        [/"/, 'string', '@dstring'],
        [/'/, 'string', '@sstring'],
        [/[=><!]=|[-+*/<>=]/, 'operator'],
        [/[{}()[\]]/, '@brackets'],
        [/[,:.]/, 'delimiter'],
        [/\s+/, 'white'],
      ],
      comment: [
        [/#>/, 'comment', '@pop'],
        [/[^#]+/, 'comment'],
        [/#/, 'comment'],
      ],
      dstring: [
        [/\{\{|\}\}/, 'string.escape'],
        [/\\./, 'string.escape'],
        [/\{/, { token: 'delimiter.interpolation', next: '@interp' }],
        [/[^"\\{}]+/, 'string'],
        [/\}/, 'string'],
        [/"/, 'string', '@pop'],
      ],
      sstring: [
        [/\\./, 'string.escape'],
        [/[^'\\]+/, 'string'],
        [/'/, 'string', '@pop'],
      ],
      interp: [[/\}/, { token: 'delimiter.interpolation', next: '@pop' }], { include: '@expr' }],
    },
  } as monaco.languages.IMonarchLanguage;
}

// ── Themes ──────────────────────────────────────────────────────────────────

export const SEMANTIC_LEGEND: monaco.languages.SemanticTokensLegend = {
  tokenTypes: ['container', 'function', 'variable', 'parameter', 'attribute', 'value', 'event', 'builtin'],
  tokenModifiers: ['declaration', 'readonly', 'local', 'unknown'],
};

export function defineThemes() {
  monaco.editor.defineTheme('vi-dark', {
    base: 'vs-dark',
    inherit: true,
    rules: [
      { token: '', foreground: 'eef4ff' },
      { token: 'comment', foreground: '56679c', fontStyle: 'italic' },
      { token: 'keyword', foreground: 'c084ff' },
      { token: 'keyword.import', foreground: 'd4aaff' },
      { token: 'entity.type.container', foreground: '80eaff', fontStyle: 'bold' },
      { token: 'entity.function', foreground: '00d4ff' },
      { token: 'support.function', foreground: 'f0abfc' },
      { token: 'variable.property', foreground: '8ab4ff' },
      { token: 'variable.key', foreground: 'a9b8e8' },
      { token: 'constant.color', foreground: 'ff9ec7' },
      { token: 'constant.special', foreground: 'ffe08a' },
      { token: 'constant.value', foreground: 'ffb86b' },
      { token: 'constant.language', foreground: 'ff8fab' },
      { token: 'number', foreground: 'f7c97e' },
      { token: 'string', foreground: '7ee8b5' },
      { token: 'string.escape', foreground: '00ff9d' },
      { token: 'string.path', foreground: '7ee8b5', fontStyle: 'underline' },
      { token: 'delimiter.interpolation', foreground: 'c084ff', fontStyle: 'bold' },
      { token: 'operator', foreground: '80eaff' },
      { token: 'delimiter', foreground: '6a7aaa' },
      { token: 'identifier', foreground: 'eef4ff' },
      // semantic tokens
      { token: 'container', foreground: '80eaff' },
      { token: 'function', foreground: '00d4ff' },
      { token: 'variable', foreground: 'eef4ff' },
      { token: 'parameter', foreground: 'ffb86b', fontStyle: 'italic' },
      { token: 'attribute', foreground: '8ab4ff' },
      { token: 'value', foreground: 'ffe08a' },
      { token: 'event', foreground: 'f0abfc' },
      { token: 'builtin', foreground: 'f0abfc' },
      { token: 'variable.unknown', foreground: 'ff8fab', fontStyle: 'underline' },
    ],
    colors: {
      'editor.background': '#03030e',
      'editor.foreground': '#eef4ff',
      'editorLineNumber.foreground': '#2a3558',
      'editorLineNumber.activeForeground': '#7a90c8',
      'editor.lineHighlightBackground': '#0a0a20',
      'editor.lineHighlightBorder': '#00000000',
      'editor.selectionBackground': '#7c3aed55',
      'editor.inactiveSelectionBackground': '#7c3aed2a',
      'editor.wordHighlightBackground': '#00d4ff1f',
      'editor.findMatchBackground': '#ffe60055',
      'editor.findMatchHighlightBackground': '#ffe60026',
      'editorCursor.foreground': '#c084ff',
      'editorIndentGuide.background1': '#12122e',
      'editorIndentGuide.activeBackground1': '#2a2a5a',
      'editorWhitespace.foreground': '#202048',
      'editorBracketMatch.background': '#a855f722',
      'editorBracketMatch.border': '#a855f788',
      'editorWidget.background': '#07071a',
      'editorWidget.border': '#202048',
      'editorHoverWidget.background': '#07071a',
      'editorHoverWidget.border': '#202048',
      'editorSuggestWidget.background': '#07071a',
      'editorSuggestWidget.border': '#202048',
      'editorSuggestWidget.selectedBackground': '#2e1065',
      'editorSuggestWidget.highlightForeground': '#c084ff',
      'editorGutter.background': '#03030e',
      'editorError.foreground': '#ff1a4b',
      'editorWarning.foreground': '#ffe600',
      'editorInfo.foreground': '#00d4ff',
      'minimap.background': '#03030e',
      'scrollbarSlider.background': '#18183888',
      'scrollbarSlider.hoverBackground': '#2a2a5aaa',
      'scrollbarSlider.activeBackground': '#a855f766',
      'editorStickyScroll.background': '#03030e',
      'editorStickyScrollHover.background': '#0c0c24',
      'quickInput.background': '#07071a',
      'list.activeSelectionBackground': '#2e1065',
      'list.hoverBackground': '#0c0c24',
      'list.highlightForeground': '#c084ff',
      'focusBorder': '#a855f755',
      'input.background': '#03030e',
      'input.border': '#202048',
      'peekView.border': '#a855f7',
      'peekViewEditor.background': '#05051a',
      'peekViewResult.background': '#07071a',
      'peekViewTitle.background': '#0c0c24',
    },
  });
  monaco.editor.defineTheme('vi-light', {
    base: 'vs',
    inherit: true,
    rules: [
      { token: 'comment', foreground: '6b7aa8', fontStyle: 'italic' },
      { token: 'keyword', foreground: '7c3aed' },
      { token: 'keyword.import', foreground: '7c3aed' },
      { token: 'entity.type.container', foreground: '0077dd', fontStyle: 'bold' },
      { token: 'entity.function', foreground: '0060b0' },
      { token: 'support.function', foreground: 'a21caf' },
      { token: 'variable.property', foreground: '1d4ed8' },
      { token: 'variable.key', foreground: '334155' },
      { token: 'constant.color', foreground: 'be185d' },
      { token: 'constant.special', foreground: 'a16207' },
      { token: 'constant.value', foreground: 'c2410c' },
      { token: 'constant.language', foreground: 'be123c' },
      { token: 'number', foreground: 'b45309' },
      { token: 'string', foreground: '047857' },
      { token: 'string.escape', foreground: '059669' },
      { token: 'delimiter.interpolation', foreground: '7c3aed', fontStyle: 'bold' },
      { token: 'operator', foreground: '0369a1' },
      { token: 'container', foreground: '0077dd' },
      { token: 'function', foreground: '0060b0' },
      { token: 'parameter', foreground: 'c2410c', fontStyle: 'italic' },
      { token: 'attribute', foreground: '1d4ed8' },
      { token: 'value', foreground: 'a16207' },
      { token: 'event', foreground: 'a21caf' },
      { token: 'builtin', foreground: 'a21caf' },
    ],
    colors: { 'editor.background': '#fbfbff', 'editorCursor.foreground': '#7c3aed', 'editor.selectionBackground': '#a855f733' },
  });
}

// ── Providers ───────────────────────────────────────────────────────────────

const KIND: Record<SymbolKind, monaco.languages.CompletionItemKind> = {
  file: L.CompletionItemKind.File,
  container: L.CompletionItemKind.Struct,
  function: L.CompletionItemKind.Function,
  parameterised_container: L.CompletionItemKind.Constructor,
  variable: L.CompletionItemKind.Variable,
  parameter: L.CompletionItemKind.Variable,
  local: L.CompletionItemKind.Variable,
  attribute: L.CompletionItemKind.Property,
  keyword: L.CompletionItemKind.Keyword,
  builtin: L.CompletionItemKind.Method,
  value: L.CompletionItemKind.EnumMember,
  snippet: L.CompletionItemKind.Snippet,
  event: L.CompletionItemKind.Event,
  icon: L.CompletionItemKind.Constant,
  config: L.CompletionItemKind.Module,
};

const SYMBOL_KIND: Record<SymbolKind, monaco.languages.SymbolKind> = {
  file: L.SymbolKind.File,
  container: L.SymbolKind.Class,
  function: L.SymbolKind.Function,
  parameterised_container: L.SymbolKind.Constructor,
  variable: L.SymbolKind.Variable,
  parameter: L.SymbolKind.Variable,
  local: L.SymbolKind.Variable,
  attribute: L.SymbolKind.Property,
  keyword: L.SymbolKind.Key,
  builtin: L.SymbolKind.Method,
  value: L.SymbolKind.EnumMember,
  snippet: L.SymbolKind.Object,
  event: L.SymbolKind.Event,
  icon: L.SymbolKind.Constant,
  config: L.SymbolKind.Module,
};

const RETRIGGER = { id: 'editor.action.triggerSuggest', title: 'Suggest' };

function adaptCompletion(c: SvcCompletion, defaultRange: monaco.IRange): monaco.languages.CompletionItem {
  return {
    label: c.label,
    kind: KIND[c.kind] ?? L.CompletionItemKind.Text,
    insertText: c.insertText,
    insertTextRules: c.isSnippet ? L.CompletionItemInsertTextRule.InsertAsSnippet : undefined,
    filterText: c.filterText,
    detail: c.detail,
    documentation: md(c.documentation),
    sortText: c.sortText,
    range: c.range ? locToRange(c.range) : defaultRange,
    command: c.retrigger ? RETRIGGER : undefined,
  };
}

function valueWordsFor(kind: string): Array<[string, string, SymbolKind]> {
  const v = (xs: Array<{ name: string; doc: string }>): Array<[string, string, SymbolKind]> => xs.map((x) => [x.name, x.doc, 'value']);
  switch (kind) {
    case 'size':
      return [['max', 'Fill the parent.', 'value'], ['auto', 'Fit the content.', 'value']];
    case 'boolean':
      return [['true', '', 'value'], ['false', '', 'value']];
    case 'shape':
      return v(vocab.SHAPES);
    case 'font':
      return v(vocab.FONTS);
    case 'align':
    case 'position':
      return v(vocab.SPECIAL_VALUES);
    case 'color':
      return vocab.COLOR_NAMES.map((c) => [c, vocab.colorHex(c) ?? '', 'value']);
    case 'icon':
      return vocab.ICONS.map((i) => [`"${i}"`, 'Icon', 'icon']);
    default:
      return [];
  }
}

function fallbackCompletions(model: monaco.editor.ITextModel, p: monaco.Position): monaco.languages.CompletionItem[] {
  const before = model.getLineContent(p.lineNumber).slice(0, p.column - 1);
  const w = model.getWordUntilPosition(p);
  const range = { startLineNumber: p.lineNumber, endLineNumber: p.lineNumber, startColumn: w.startColumn, endColumn: w.endColumn };
  const sym = scan(model);
  const out: monaco.languages.CompletionItem[] = [];
  const add = (label: string, kind: SymbolKind, insertText = label, detail?: string, doc?: string, snippet = false, retrigger = false, sort = '5') =>
    out.push({
      label,
      kind: KIND[kind],
      insertText,
      detail,
      documentation: doc ? { value: doc } : undefined,
      insertTextRules: snippet ? L.CompletionItemInsertTextRule.InsertAsSnippet : undefined,
      range,
      sortText: sort + label,
      command: retrigger ? RETRIGGER : undefined,
    });
  const addNames = (sort = '5') => {
    sym.containers.forEach((c) => add(c.name, 'container', c.name, 'container', undefined, false, false, sort));
    sym.functions.forEach((f) => add(f.name, 'function', `${f.name}(${f.params.map((x, i) => `\${${i + 1}:${x}}`).join(', ')})`, `(${f.params.join(', ')})`, undefined, true, false, sort));
    sym.variables.forEach((v) => add(v.name, 'variable', v.name, 'variable', undefined, false, false, sort));
  };
  const addBuiltins = () => vocab.BUILTINS.forEach((b) => add(b.name, 'builtin', b.snippet, b.signature, b.doc, true, false, '6'));

  if (/\.\s*[A-Za-z_]*$/.test(before)) {
    vocab.ARRAY_METHODS.forEach((m) => add(m.name, 'builtin', m.snippet, m.signature, m.doc, true, false, '1'));
    vocab.ATTRIBUTES.forEach((a) => add(a.name, 'attribute', a.name, a.detail, a.doc, false, false, '3'));
    add('children', 'attribute');
    return out;
  }
  const indent = (before.match(/^\s*/) ?? [''])[0].length;
  const attr = before.match(/^\s*([A-Za-z_]\w*)\s*:\s*(.*)$/);
  if (attr) {
    const def = vocab.ATTRIBUTES.find((a) => a.name === attr[1]);
    if (def?.value === 'children') {
      sym.containers.forEach((c) => add(c.name, 'container', c.name, 'container', undefined, false, false, '1'));
      return out;
    }
    if (def?.value === 'event') {
      sym.functions.forEach((f) => add(`${f.name}()`, 'function', `${f.name}(${f.params.map((x, i) => `\${${i + 1}:${x}}`).join(', ')})`, 'call', undefined, true, false, '1'));
      return out;
    }
    for (const [label, doc, kind] of valueWordsFor(def?.value ?? '')) add(label, kind, label, def?.detail, doc, false, false, '1');
    if (def?.value === 'color') add('rgb', 'builtin', 'rgb(${1:r}, ${2:g}, ${3:b})', 'rgb(r, g, b)', 'A colour from red, green and blue (0–255).', true, false, '2');
    addNames('4');
    addBuiltins();
    return out;
  }
  if (/^\s*[A-Za-z_]*$/.test(before)) {
    if (indent > 0) {
      const set = new Set<string>();
      for (let l = p.lineNumber - 1; l >= 1; l--) {
        const t = model.getLineContent(l);
        const ind = (t.match(/^\s*/) ?? [''])[0].length;
        if (!t.trim()) continue;
        if (ind < indent) break;
        const m = t.match(/^\s*([A-Za-z_]\w*)\s*:/);
        if (ind === indent && m) set.add(m[1]);
      }
      vocab.ATTRIBUTES.forEach((a) => add(a.name, 'attribute', `${a.name}: `, a.detail, a.doc, false, true, set.has(a.name) ? '8' : '2'));
      ['if', 'for', 'while', 'return', 'else'].forEach((k) => add(k, 'keyword', k, 'keyword', undefined, false, false, '6'));
      addNames('4');
      addBuiltins();
    } else {
      add('container', 'snippet', '${1:name}:\n  width: ${2:max}\n  height: ${3:auto}\n  $0', 'New container', undefined, true, false, '1');
      add('main', 'snippet', 'main ${1:app}:\n  width: max\n  height: max\n  children: [$0]', 'Main container', undefined, true, false, '1');
      add('function', 'snippet', '${1:name}(${2}):\n  $0', 'New function', undefined, true, false, '1');
      add('config', 'snippet', 'config:\n  title: "${1:My App}"\n  $0', 'Config block', undefined, true, false, '1');
      addNames('3');
    }
    return out;
  }
  addNames('3');
  addBuiltins();
  for (const [label, doc] of valueWordsFor('align')) add(label, 'value', label, undefined, doc, false, false, '7');
  ['true', 'false', 'empty', 'and', 'or', 'not', 'to', 'in'].forEach((k) => add(k, 'keyword', k, undefined, undefined, false, false, '8'));
  return out;
}

function wordAt(model: monaco.editor.ITextModel, p: monaco.Position) {
  const w = model.getWordAtPosition(p);
  return w ? { word: w.word, range: new monaco.Range(p.lineNumber, w.startColumn, p.lineNumber, w.endColumn) } : null;
}

function fallbackHover(model: monaco.editor.ITextModel, p: monaco.Position): monaco.languages.Hover | null {
  const w = wordAt(model, p);
  if (!w) return null;
  const n = w.word;
  const md = (s: string) => ({ contents: [{ value: s }], range: w.range });
  const a = vocab.ATTRIBUTES.find((x) => x.name === n);
  if (a) return md(`**${n}** *(attribute)*: \`${a.detail}\`\n\n${a.doc}${a.unsupported ? '\n\n_Not supported in the preview yet._' : ''}`);
  const b = vocab.BUILTINS.find((x) => x.name === n);
  if (b) return md(`**${b.signature}** *(built-in)*\n\n${b.doc}`);
  const k = vocab.KEYWORDS.find((x) => x.name === n);
  if (k) return md(`**${n}** *(keyword)*\n\n${k.doc}`);
  const v = [...vocab.SPECIAL_VALUES, ...vocab.SHAPES, ...vocab.FONTS].find((x) => x.name === n);
  if (v) return md(`**${n}** *(value)*\n\n${v.doc}`);
  const hex = vocab.colorHex(n);
  if (hex) return md(`**${n}** *(colour)* \`${hex}\``);
  const s = scan(model);
  const c = s.containers.find((x) => x.name === n);
  if (c) return md(`**${n}** *(container)*, defined on line ${c.line}`);
  const f = s.functions.find((x) => x.name === n);
  if (f) return md(`**${n}(${f.params.join(', ')})** *(function)*, line ${f.line}`);
  const vv = s.variables.find((x) => x.name === n);
  if (vv) return md(`**${n}** *(variable)*: \`${model.getLineContent(vv.line).split('=').slice(1).join('=').trim().slice(0, 80)}\``);
  return null;
}

function wordOccurrences(model: monaco.editor.ITextModel, word: string): monaco.IRange[] {
  return model.findMatches(`\\b${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, false, true, true, null, false).map((m) => m.range);
}

function editDistance(a: string, b: string) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}

function fallbackColors(model: monaco.editor.ITextModel): monaco.languages.IColorInformation[] {
  const out: monaco.languages.IColorInformation[] = [];
  const words = vocab.COLOR_NAMES.join('|');
  const re = new RegExp(`\\b(?:(${words})(?:\\[(\\d+)\\])?|rgb\\(\\s*(\\d+)\\s*,\\s*(\\d+)\\s*,\\s*(\\d+)\\s*\\))`, 'g');
  model.getLinesContent().forEach((text, i) => {
    if (/^\s*<#/.test(text)) return;
    for (const m of text.matchAll(re)) {
      let rgb: number[] | null = null;
      if (m[1]) {
        // Only colour words in value position (after ':' or in a list), not container names.
        if (!/[:,[(=]\s*$/.test(text.slice(0, m.index))) continue;
        const hex = vocab.colorHex(m[1], m[2] ? Number(m[2]) : undefined);
        if (hex) rgb = [1, 3, 5].map((k) => parseInt(hex.slice(k, k + 2), 16));
      } else rgb = [m[3], m[4], m[5]].map(Number);
      if (!rgb) continue;
      out.push({
        color: { red: rgb[0] / 255, green: rgb[1] / 255, blue: rgb[2] / 255, alpha: 1 },
        range: { startLineNumber: i + 1, endLineNumber: i + 1, startColumn: (m.index ?? 0) + 1, endColumn: (m.index ?? 0) + 1 + m[0].length },
      });
    }
  });
  return out;
}

function indentFolding(model: monaco.editor.ITextModel): monaco.languages.FoldingRange[] {
  const lines = model.getLinesContent();
  const ind = lines.map((t) => (t.trim() ? (t.match(/^\s*/) ?? [''])[0].length : -1));
  const out: monaco.languages.FoldingRange[] = [];
  for (let i = 0; i < lines.length; i++) {
    if (ind[i] < 0) continue;
    let end = i;
    for (let j = i + 1; j < lines.length; j++) {
      if (ind[j] < 0) continue;
      if (ind[j] <= ind[i]) break;
      end = j;
    }
    if (end > i) out.push({ start: i + 1, end: end + 1 });
    if (lines[i].includes('<#') && !lines[i].includes('#>')) {
      const close = lines.findIndex((t, j) => j > i && t.includes('#>'));
      if (close > i) out.push({ start: i + 1, end: close + 1, kind: L.FoldingRangeKind.Comment });
    }
  }
  return out;
}

function fallbackFormat(model: monaco.editor.ITextModel, tabSize: number): monaco.languages.TextEdit[] {
  const lines = model.getLinesContent();
  const out: string[] = [];
  let inComment = false;
  for (const raw of lines) {
    let t = raw.replace(/\t/g, ' '.repeat(tabSize)).replace(/\s+$/, '');
    if (!inComment && !t.includes('"') && !t.includes('<#')) t = t.replace(/^(\s*[A-Za-z_]\w*)\s*:\s*(?=\S)/, '$1: ');
    if (t.includes('<#') && !t.includes('#>')) inComment = true;
    if (t.includes('#>')) inComment = false;
    out.push(t);
  }
  // collapse 3+ blank lines into 1
  const text = out.join('\n').replace(/\n{3,}/g, '\n\n');
  if (text === model.getValue()) return [];
  return [{ range: model.getFullModelRange(), text }];
}

function registerProviders() {
  registerLearnLinks();
  L.registerCompletionItemProvider(VI, {
    triggerCharacters: ['.', ':', ' ', '{', '(', ',', '\\', '@'],
    async provideCompletionItems(model, p, ctx, token) {
      const before = model.getLineContent(p.lineNumber).slice(0, p.column - 1);
      // A space only triggers after `attr:`; avoid popping up on every space.
      if (ctx.triggerCharacter === ' ' && !/:\s$/.test(before)) return { suggestions: [] };
      const w = model.getWordUntilPosition(p);
      const range = { startLineNumber: p.lineNumber, endLineNumber: p.lineNumber, startColumn: w.startColumn, endColumn: w.endColumn };
      const r = await ask(model, 'getCompletions', [pos(p)], token);
      if (r === CANCELLED) return undefined;
      const items = r ?? [];
      const suggestions = items.length ? items.map((c) => adaptCompletion(c, range)) : fallbackCompletions(model, p);
      return { suggestions };
    },
  });

  L.registerHoverProvider(VI, {
    async provideHover(model, p, token) {
      const h = await ask(model, 'getHover', [pos(p)], token);
      if (h === CANCELLED) return undefined;
      if (h) return { contents: [md(h.contents)!], range: locToRange(h.range) };
      return fallbackHover(model, p);
    },
  });

  L.registerSignatureHelpProvider(VI, {
    signatureHelpTriggerCharacters: ['(', ','],
    signatureHelpRetriggerCharacters: [','],
    async provideSignatureHelp(model, p, token) {
      const s = await ask(model, 'getSignatureHelp', [pos(p)], token);
      if (s === CANCELLED) return undefined;
      if (s)
        return {
          value: {
            signatures: s.signatures.map((x) => ({
              label: x.label,
              documentation: md(x.documentation),
              parameters: x.parameters.map((q) => ({ label: q.label, documentation: md(q.documentation) })),
            })),
            activeSignature: s.activeSignature,
            activeParameter: s.activeParameter,
          },
          dispose() {},
        };
      // Fallback: find the call we're inside.
      const before = model.getLineContent(p.lineNumber).slice(0, p.column - 1);
      let depth = 0;
      let commas = 0;
      for (let i = before.length - 1; i >= 0; i--) {
        const ch = before[i];
        if (ch === ')') depth++;
        else if (ch === '(') {
          if (depth === 0) {
            const name = before.slice(0, i).match(/([A-Za-z_]\w*)\s*$/)?.[1];
            if (!name) return null;
            const b = vocab.BUILTINS.find((x) => x.name === name);
            const f = scan(model).functions.find((x) => x.name === name);
            const params = b?.params ?? f?.params;
            if (!params) return null;
            const label = b?.signature ?? `${name}(${params.join(', ')})`;
            return {
              value: { signatures: [{ label, documentation: b?.doc, parameters: params.map((q) => ({ label: q })) }], activeSignature: 0, activeParameter: Math.min(commas, Math.max(0, params.length - 1)) },
              dispose() {},
            };
          }
          depth--;
        } else if (ch === ',' && depth === 0) commas++;
      }
      return null;
    },
  });

  const toLocation = (model: monaco.editor.ITextModel, l: { range: Loc; file?: string }): monaco.languages.Location => ({
    uri: l.file ? (fileUri(l.file) ?? model.uri) : model.uri,
    range: locToRange(l.range),
  });

  L.registerDefinitionProvider(VI, {
    async provideDefinition(model, p, token) {
      const r = await ask(model, 'getDefinition', [pos(p)], token);
      if (r === CANCELLED) return undefined;
      const defs = r ?? [];
      if (defs.length) return defs.map((d) => toLocation(model, d));
      const w = wordAt(model, p);
      if (!w) return [];
      const s = scan(model);
      const hit = [...s.containers, ...s.functions, ...s.variables].find((x) => x.name === w.word);
      return hit ? [{ uri: model.uri, range: new monaco.Range(hit.line, hit.col, hit.line, hit.col + hit.name.length) }] : [];
    },
  });

  L.registerReferenceProvider(VI, {
    async provideReferences(model, p, ctx, token) {
      const r = await ask(model, 'getReferences', [pos(p), ctx.includeDeclaration], token);
      if (r === CANCELLED) return undefined;
      const refs = r ?? [];
      if (refs.length) return refs.map((r) => toLocation(model, r));
      const w = wordAt(model, p);
      return w ? wordOccurrences(model, w.word).map((range) => ({ uri: model.uri, range })) : [];
    },
  });

  L.registerDocumentHighlightProvider(VI, {
    async provideDocumentHighlights(model, p, token) {
      const r = await ask(model, 'getDocumentHighlights', [pos(p)], token);
      if (r === CANCELLED) return undefined;
      const hs = r ?? [];
      if (hs.length)
        return hs.map((h) => ({ range: locToRange(h.range), kind: h.kind === 'write' ? L.DocumentHighlightKind.Write : L.DocumentHighlightKind.Read }));
      const w = wordAt(model, p);
      if (!w || vocab.ATTRIBUTE_NAMES.has(w.word)) return [];
      return wordOccurrences(model, w.word).map((range) => ({ range, kind: L.DocumentHighlightKind.Text }));
    },
  });

  L.registerRenameProvider(VI, {
    async resolveRenameLocation(model, p, token) {
      const r = await ask(model, 'prepareRename', [pos(p)], token);
      if (r === CANCELLED) return undefined;
      if (r) return { range: locToRange(r.range), text: r.placeholder };
      const w = wordAt(model, p);
      if (!w || vocab.ATTRIBUTE_NAMES.has(w.word) || vocab.KEYWORDS.some((k) => k.name === w.word))
        return { range: new monaco.Range(p.lineNumber, p.column, p.lineNumber, p.column), text: '', rejectReason: "This symbol can't be renamed." };
      return { range: w.range, text: w.word };
    },
    async provideRenameEdits(model, p, newName, token) {
      if (!/^[A-Za-z_]\w*$/.test(newName)) return { edits: [], rejectReason: `'${newName}' is not a valid Vi name.` };
      const got = await ask(model, 'getRenameEdits', [pos(p), newName], token);
      if (got === CANCELLED) return undefined;
      const r = got ?? [];
      if (!Array.isArray(r)) return { edits: [], rejectReason: r.error };
      let edits = r.map((e) => ({ range: locToRange(e.range), text: e.newText }));
      if (!edits.length) {
        const w = wordAt(model, p);
        if (w) edits = wordOccurrences(model, w.word).map((range) => ({ range, text: newName }));
      }
      return { edits: edits.map((textEdit) => ({ resource: model.uri, textEdit, versionId: model.getVersionId() })) };
    },
  });

  const toDocSymbol = (s: SvcSymbol): monaco.languages.DocumentSymbol => ({
    name: s.name,
    detail: s.detail ?? '',
    kind: SYMBOL_KIND[s.kind] ?? L.SymbolKind.Object,
    tags: [],
    range: locToRange(s.range),
    selectionRange: locToRange(s.selectionRange),
    children: s.children.map(toDocSymbol),
  });

  L.registerDocumentSymbolProvider(VI, {
    displayName: 'Vi',
    async provideDocumentSymbols(model, token) {
      const r = await ask(model, 'getDocumentSymbols', [], token);
      if (r === CANCELLED) return undefined;
      const syms = r ?? [];
      if (syms.length) return syms.map(toDocSymbol);
      return fallbackSymbols(model);
    },
  });

  L.registerCodeActionProvider(VI, {
    async provideCodeActions(model, range, ctx, token) {
      const diags: Diagnostic[] = ctx.markers.map((m) => ({
        message: m.message,
        severity: m.severity === monaco.MarkerSeverity.Error ? 'error' : m.severity === monaco.MarkerSeverity.Warning ? 'warning' : 'info',
        line: m.startLineNumber,
        col: m.startColumn,
        endLine: m.endLineNumber,
        endCol: m.endColumn,
        code: typeof m.code === 'string' ? m.code : m.code?.value,
      }));
      const loc: Loc = { line: range.startLineNumber, col: range.startColumn, endLine: range.endLineNumber, endCol: range.endColumn };
      const got = await ask(model, 'getCodeActions', [loc, diags], token);
      if (got === CANCELLED) return undefined;
      const acts = got ?? [];
      const actions: monaco.languages.CodeAction[] = acts.map((a) =>
        a.newFiles?.length
          ? {
              // Refactors that create files: Studio writes them, then edits this file (one undo step).
              title: a.title,
              kind: 'refactor.move',
              command: { id: REFACTOR_COMMAND, title: a.title, arguments: [model.uri.toString(), model.getVersionId(), a.edits, a.newFiles] },
            }
          : {
              title: a.title,
              kind: a.kind === 'refactor' ? 'refactor' : 'quickfix',
              isPreferred: a.isPreferred,
              diagnostics: a.kind === 'refactor' ? [] : ctx.markers.filter((m) => !a.fixes || a.fixes.includes(String(typeof m.code === 'string' ? m.code : m.code?.value))),
              edit: { edits: a.edits.map((e) => ({ resource: model.uri, textEdit: { range: locToRange(e.range), text: e.newText }, versionId: model.getVersionId() })) },
            },
      );
      if (!actions.length) {
        // Fallback: "Did you mean 'color'?" for an unknown attribute name under a marker.
        for (const m of ctx.markers) {
          const line = model.getLineContent(m.startLineNumber);
          const am = line.match(/^(\s*)([A-Za-z_]\w*)\s*:/);
          if (!am || vocab.ATTRIBUTE_NAMES.has(am[2])) continue;
          const best = vocab.ATTRIBUTES.map((a) => [a.name, editDistance(a.name, am[2])] as const).sort((x, y) => x[1] - y[1])[0];
          if (best && best[1] <= 3) {
            const col = am[1].length + 1;
            actions.push({
              title: `Did you mean '${best[0]}'?`,
              kind: 'quickfix',
              isPreferred: true,
              diagnostics: [m],
              edit: { edits: [{ resource: model.uri, textEdit: { range: new monaco.Range(m.startLineNumber, col, m.startLineNumber, col + am[2].length), text: best[0] }, versionId: model.getVersionId() }] },
            });
          }
        }
      }
      return { actions, dispose() {} };
    },
  });

  L.registerDocumentSemanticTokensProvider(VI, {
    getLegend: () => SEMANTIC_LEGEND,
    async provideDocumentSemanticTokens(model, _lastResultId, token) {
      const got = await ask(model, 'getSemanticTokens', [], token);
      if (got === CANCELLED) return null;
      const toks = (got ?? []).filter((t) => t.range.line === t.range.endLine);
      toks.sort((a, b) => a.range.line - b.range.line || a.range.col - b.range.col);
      const data: number[] = [];
      let pl = 1;
      let pc = 1;
      for (const t of toks) {
        const dl = t.range.line - pl;
        const dc = dl === 0 ? t.range.col - pc : t.range.col - 1;
        const type = SEMANTIC_LEGEND.tokenTypes.indexOf(t.type);
        const mods = (t.modifiers ?? []).reduce((m, x) => m | (1 << SEMANTIC_LEGEND.tokenModifiers.indexOf(x)), 0);
        data.push(dl, dc, t.range.endCol - t.range.col, type, mods);
        pl = t.range.line;
        pc = t.range.col;
      }
      return { data: new Uint32Array(data) };
    },
    releaseDocumentSemanticTokens() {},
  });

  L.registerColorProvider(VI, {
    async provideDocumentColors(model, token) {
      const got = await ask(model, 'getColors', [], token);
      if (got === CANCELLED) return undefined;
      const cs = got ?? [];
      if (cs.length)
        return cs.map((c) => ({ range: locToRange(c.range), color: { red: c.rgba[0] / 255, green: c.rgba[1] / 255, blue: c.rgba[2] / 255, alpha: c.rgba[3] } }));
      return fallbackColors(model);
    },
    provideColorPresentations(_model, info) {
      const c = info.color;
      const r = (x: number) => Math.round(x * 255);
      return [{ label: `rgb(${r(c.red)}, ${r(c.green)}, ${r(c.blue)})` }];
    },
  });

  L.registerDocumentFormattingEditProvider(VI, {
    async provideDocumentFormattingEdits(model, opts, token) {
      const got = await ask(model, 'format', [{ nestContainers: settings.get<boolean>('editor.nestContainers') ?? true }], token);
      if (got === CANCELLED) return undefined;
      const edits = got ?? [];
      if (edits.length) return edits.map((e) => ({ range: locToRange(e.range), text: e.newText }));
      return fallbackFormat(model, opts.tabSize);
    },
  });

  L.registerFoldingRangeProvider(VI, {
    async provideFoldingRanges(model, _ctx, token) {
      const got = await ask(model, 'getFoldingRanges', [], token);
      if (got === CANCELLED) return undefined;
      const fs = got ?? [];
      if (fs.length)
        return fs.map((f) => ({ start: f.startLine, end: f.endLine, kind: f.kind === 'comment' ? L.FoldingRangeKind.Comment : f.kind === 'region' ? L.FoldingRangeKind.Region : undefined }));
      return indentFolding(model);
    },
  });
}

function fallbackSymbols(model: monaco.editor.ITextModel): monaco.languages.DocumentSymbol[] {
  const s = scan(model);
  const lines = model.getLineCount();
  const blockEnd = (line: number) => {
    const base = (model.getLineContent(line).match(/^\s*/) ?? [''])[0].length;
    let end = line;
    for (let l = line + 1; l <= lines; l++) {
      const t = model.getLineContent(l);
      if (!t.trim()) continue;
      if ((t.match(/^\s*/) ?? [''])[0].length <= base) break;
      end = l;
    }
    return end;
  };
  const mk = (name: string, kind: monaco.languages.SymbolKind, line: number, col: number, detail = ''): monaco.languages.DocumentSymbol => {
    const end = blockEnd(line);
    return {
      name,
      detail,
      kind,
      tags: [],
      range: new monaco.Range(line, 1, end, model.getLineMaxColumn(end)),
      selectionRange: new monaco.Range(line, col, line, col + name.length),
      children: [],
    };
  };
  const all = [
    ...s.variables.map((v) => mk(v.name, L.SymbolKind.Variable, v.line, v.col)),
    ...s.functions.map((f) => mk(f.name, L.SymbolKind.Function, f.line, f.col, `(${f.params.join(', ')})`)),
    ...s.containers.map((c) => mk(c.name, L.SymbolKind.Class, c.line, c.col, 'container')),
  ].sort((a, b) => a.range.startLineNumber - b.range.startLineNumber);
  // Nest by range containment.
  const roots: monaco.languages.DocumentSymbol[] = [];
  const stack: monaco.languages.DocumentSymbol[] = [];
  for (const sym of all) {
    while (stack.length && stack[stack.length - 1].range.endLineNumber < sym.range.startLineNumber) stack.pop();
    if (stack.length) stack[stack.length - 1].children!.push(sym);
    else roots.push(sym);
    stack.push(sym);
  }
  return roots;
}

/** Colourise Vi code to HTML (Learn reader). */
export async function colorizeVi(code: string, theme: 'dark' | 'light' = document.documentElement.dataset.theme === 'light' ? 'light' : 'dark'): Promise<string> {
  registerVi();
  defineThemes();
  // Token colours (.mtkN) only exist once a theme is applied; with no editor open yet, apply it here.
  monaco.editor.setTheme(theme === 'light' ? 'vi-light' : 'vi-dark');
  return monaco.editor.colorize(code, VI, { tabSize: 2 });
}

/** Outline / breadcrumbs / Ctrl+Shift+O: service symbols, or the scan fallback. */
export function documentSymbols(model: monaco.editor.ITextModel): monaco.languages.DocumentSymbol[] {
  if (model.getLanguageId() !== VI) return [];
  const conv = (s: SvcSymbol): monaco.languages.DocumentSymbol => ({
    name: s.name,
    detail: s.detail ?? '',
    kind: SYMBOL_KIND[s.kind] ?? L.SymbolKind.Object,
    tags: [],
    range: locToRange(s.range),
    selectionRange: locToRange(s.selectionRange),
    children: s.children.map(conv),
  });
  // The worker's outline from the latest compile (at most one debounce behind the text);
  // without a worker, ask the service here.
  const cached = workerSymbols.get(model.uri.toString());
  const syms = cached ? cached.symbols : viService.available ? [] : safe(() => service.getDocumentSymbols(getDoc(model)), []);
  return syms.length ? syms.map(conv) : fallbackSymbols(model);
}

export function symbolIcon(kind: monaco.languages.SymbolKind): string {
  switch (kind) {
    case L.SymbolKind.Class:
      return 'ti-box';
    case L.SymbolKind.Function:
    case L.SymbolKind.Method:
    case L.SymbolKind.Constructor:
      return 'ti-math-function';
    case L.SymbolKind.Variable:
      return 'ti-variable';
    case L.SymbolKind.Module:
      return 'ti-settings';
    case L.SymbolKind.Property:
      return 'ti-point';
    default:
      return 'ti-code';
  }
}
