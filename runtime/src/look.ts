// Themes (piece 29) and languages (piece 31). Pure: no React Native.
//
// themes: light: background: white … → vi.themes({...}). A theme colour name is used like any colour;
// toColor() asks colorOf(). use_theme(name) switches the whole app.
// config: languages: english, yoruba → texts written { english: "Hi", yoruba: "Bawo" } show the one in
// use (str() asks pickLanguage()); a missing one falls back to the first.

import { commit } from './store';

// ── the app's config (read by Box for text_size, version) ──
let cfg: Record<string, unknown> = {};
export const setAppConfig = (c: object): void => { cfg = c as Record<string, unknown>; };
export const appConfig = (): Record<string, unknown> => cfg;

// ── themes ──────────────────────────────────────────────
let themes: Record<string, Record<string, unknown>> = {};
let theme = '';

export function setThemes(t: Record<string, Record<string, unknown>>): void {
  themes = t && typeof t === 'object' ? t : {};
  if (!themes[theme]) theme = Object.keys(themes)[0] ?? '';
}

/** use_theme(dark): the whole app switches. */
export function useTheme(name: unknown): void {
  const n = String(name ?? '');
  if (!themes[n]) {
    console.warn(`[vi] use_theme(${n}): there is no theme called "${n}" in themes:`);
    return;
  }
  theme = n;
  commit();
}

export const currentTheme = (): string => theme;

/** A theme colour's value (`background` → 'white'), or undefined. */
export function colorOf(name: string): unknown {
  const t = themes[theme];
  return t && Object.prototype.hasOwnProperty.call(t, name) ? t[name] : undefined;
}

// ── languages ───────────────────────────────────────────
let languages: string[] = [];
let current = '';

const CODES: Record<string, string> = {
  en: 'english', yo: 'yoruba', ha: 'hausa', ig: 'igbo', fr: 'french', es: 'spanish', pt: 'portuguese', de: 'german',
  it: 'italian', nl: 'dutch', ar: 'arabic', he: 'hebrew', fa: 'persian', ur: 'urdu', hi: 'hindi', zh: 'chinese',
  ja: 'japanese', ko: 'korean', ru: 'russian', tr: 'turkish', sw: 'swahili', am: 'amharic', zu: 'zulu', pl: 'polish',
  uk: 'ukrainian', id: 'indonesian', ms: 'malay', vi: 'vietnamese', th: 'thai', bn: 'bengali', ta: 'tamil',
};
const LOCALES: Record<string, string> = Object.fromEntries(Object.entries(CODES).map(([code, word]) => [word, code]));
const RTL = new Set(['arabic', 'hebrew', 'persian', 'urdu']);

export function setLanguages(list: unknown): void {
  const items = Array.isArray(list) ? list : list === undefined || list === null ? [] : [list];
  languages = items.map((x) => String(x).toLowerCase());
  if (!languages.includes(current)) current = languages[0] ?? '';
}

/** use_language(yoruba). An unknown language keeps the current one. */
export function useLanguage(name: unknown): void {
  const n = String(name ?? '').toLowerCase();
  if (languages.length && !languages.includes(n)) {
    console.warn(`[vi] use_language(${n}): add it to config: languages: first`);
    return;
  }
  current = n;
  commit();
}

/** The language in use: its word, a locale for dates and money, and whether rows run right to left. */
export function language(): { name: string; locale: string; rtl: boolean } {
  return { name: current, locale: LOCALES[current] ?? '', rtl: RTL.has(current) };
}

/** 'en-GB' / 'yo' → 'english' / 'yoruba' (the code itself when unknown). */
export function languageWord(code: string): string {
  const c = code.toLowerCase().split(/[-_]/)[0] ?? '';
  return CODES[c] ?? c;
}

/** { english: "Hi", yoruba: "Bawo" } → the text in use; undefined when it isn't a language object. */
export function pickLanguage(v: object): unknown {
  if (!languages.length || Array.isArray(v)) return undefined;
  const o = v as Record<string, unknown>;
  const keys = Object.keys(o);
  if (keys.length === 0 || !keys.every((k) => languages.includes(k))) return undefined;
  if (current in o) return o[current];
  return o[languages[0]!] ?? o[keys[0]!];
}
