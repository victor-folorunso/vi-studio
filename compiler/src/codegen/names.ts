/**
 * Naming helpers and name lists for the React Native code generator.
 * Built-in words come from the shared vocabulary in ../vocab.ts.
 */
import { ATTRIBUTES, ATTRIBUTE_NAMES, BUILTINS, COLOR_NAMES, EVENT_NAMES } from '../vocab';

/** JavaScript / TypeScript reserved words and globals a Vi name must not shadow. */
const JS_RESERVED = new Set([
  'break', 'case', 'catch', 'class', 'const', 'continue', 'debugger', 'default', 'delete', 'do',
  'else', 'enum', 'export', 'extends', 'false', 'finally', 'for', 'function', 'if', 'import', 'in',
  'instanceof', 'new', 'null', 'return', 'super', 'switch', 'this', 'throw', 'true', 'try',
  'typeof', 'var', 'void', 'while', 'with', 'yield', 'let', 'static', 'implements', 'interface',
  'package', 'private', 'protected', 'public', 'await', 'async', 'arguments', 'eval', 'undefined',
  'NaN', 'Infinity', 'as', 'any', 'type', 'of',
]);

/** Names the generated module itself defines or imports. */
const RUNTIME_NAMES = new Set([
  'React', 'vi', 'Box', 'ViApp', 'Ctx', 'Ref', 'App', 'S', 'CONFIG', 'ctx', 'require',
  'Fragment', 'JSX',
]);

/** Capitalised JS globals a component name must not shadow. */
const JS_GLOBALS = new Set([
  'Array', 'Object', 'String', 'Number', 'Boolean', 'Math', 'Date', 'JSON', 'Promise', 'Map',
  'Set', 'Symbol', 'Error', 'RegExp', 'Function', 'Proxy', 'Reflect', 'Intl', 'WeakMap',
  'WeakSet', 'BigInt', 'Text', 'View', 'Image',
]);

export function isReservedIdent(name: string): boolean {
  return JS_RESERVED.has(name) || RUNTIME_NAMES.has(name) || JS_GLOBALS.has(name);
}

/** Make a Vi name usable as a JS identifier, appending `_` while it clashes. */
export function safeIdent(name: string, taken?: ReadonlySet<string>): string {
  let n = name;
  while (isReservedIdent(n) || (taken !== undefined && taken.has(n))) n += '_';
  return n;
}

/** `main_screen` → `Main_screen` (first letter capitalised, the rest kept). */
export function pascal(name: string): string {
  return name.length === 0 ? '_' : name[0]!.toUpperCase() + name.slice(1);
}

const IDENT_RE = /^[A-Za-z_$][A-Za-z0-9_$]*$/;
export function isIdent(s: string): boolean {
  return IDENT_RE.test(s);
}

/** Object key: bare when it is a valid identifier, quoted otherwise. */
export function objKey(key: string): string {
  return isIdent(key) ? key : jsString(key);
}

/** A JS string literal. Single quotes unless the text has single quotes but no double ones. */
export function jsString(s: string): string {
  const q = s.includes("'") && !s.includes('"') ? '"' : "'";
  let out = q;
  for (const ch of s) {
    if (ch === q) out += '\\' + ch;
    else if (ch === '\\') out += '\\\\';
    else if (ch === '\n') out += '\\n';
    else if (ch === '\r') out += '\\r';
    else if (ch === '\t') out += '\\t';
    else out += ch;
  }
  return out + q;
}

/** Escape text for use inside a JS template literal. */
export function templateText(s: string): string {
  return s.replace(/\\/g, '\\\\').replace(/`/g, '\\`').replace(/\$\{/g, '\\${');
}

/**
 * Attributes only the compiler writes: the parser and desugar turn `repeat:`, `on_swipe:` and `on_hit:`
 * into these (marking them with `written`). Written by hand they are unknown attributes.
 */
export const INTERNAL_EVENTS: ReadonlySet<string> = new Set(['on_swipe_left', 'on_swipe_right', 'on_swipe_up', 'on_swipe_down', 'on_collide']);
export const INTERNAL_ATTRS: ReadonlySet<string> = new Set(['repeat_by', ...INTERNAL_EVENTS]);

/** Event attributes (from the shared vocabulary), plus the internal ones. */
export const EVENTS: ReadonlySet<string> = new Set([...EVENT_NAMES, ...INTERNAL_EVENTS]);

/** Every container attribute (from the shared vocabulary), plus the internal ones. */
export const KNOWN_ATTRS: ReadonlySet<string> = new Set([...ATTRIBUTE_NAMES, ...INTERNAL_ATTRS]);

/** Attributes the React Native runtime does not support yet. */
export const UNSUPPORTED_ATTRS: ReadonlySet<string> = new Set(ATTRIBUTES.filter((a) => a.unsupported).map((a) => a.name));

/**
 * Attributes whose bare-word values are keywords: they never resolve to a container,
 * function or screen name (`icon: heart` stays 'heart' even if a container `heart` exists).
 */
export const KEYWORD_ATTRS = new Set([
  'shape', 'icon', 'visible', 'arrange', 'place', 'text_style', 'image',
  'camera', 'move', 'speed', 'gravity', 'stay_inside', 'starts_at', 'layer', 'appear', 'expects', 'zoom', 'ad',
]);

/** Container attributes whose value is an asset path. */
export const PATH_ATTRS: ReadonlySet<string> = new Set(ATTRIBUTES.filter((a) => a.value === 'path').map((a) => a.name));

/** Built-in function names. */
export const BUILTIN_NAMES: ReadonlySet<string> = new Set(BUILTINS.map((b) => b.name));

/** Colour words (`blue[600]` → vi.shade). */
export const COLORS: ReadonlySet<string> = new Set(COLOR_NAMES);
