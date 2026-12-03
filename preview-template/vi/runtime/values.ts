// Helpers written on a value (piece 24): name.upper, price.round(2), scores.total, now().ago …
// Pure: no React Native. builtins.get() asks helper() for words; generated code calls vi.call() for
// helpers with brackets.

import { language } from './look';
import { isDate } from './dates';

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const numbers = (xs: unknown[]): number[] => xs.map(Number).filter(Number.isFinite);

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE = /^\+?[\d\s\-().]{7,20}$/;

/** number("42") → 42; empty when the text is not a number. */
export function number(v: unknown): number | null {
  if (isNum(v)) return v;
  if (typeof v !== 'string') return null;
  const t = v.trim().replace(/,/g, '');
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

function round(n: number, places = 0): number {
  const p = 10 ** Math.max(0, Math.min(10, Math.floor(places)));
  return Math.round(n * p) / p;
}

function commas(n: number): string {
  const [whole, frac] = String(n).split('.');
  const w = whole!.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return frac ? `${w}.${frac}` : w;
}

const SYMBOLS: Record<string, string> = { NGN: '₦', USD: '$', EUR: '€', GBP: '£', JPY: '¥', INR: '₹', GHS: '₵', KES: 'KSh ', ZAR: 'R' };

/** 1250 .money("NGN") → "₦1,250.00" (Intl when the phone has it; separators follow the language). */
function money(n: number, currency: unknown): string {
  const cur = String(currency ?? 'USD').toUpperCase();
  try {
    return new Intl.NumberFormat(language().locale || 'en', { style: 'currency', currency: cur, currencyDisplay: 'narrowSymbol' }).format(n);
  } catch {
    const sym = SYMBOLS[cur] ?? `${cur} `;
    const fixed = Math.abs(n).toFixed(2);
    return `${n < 0 ? '-' : ''}${sym}${commas(Number(fixed.split('.')[0]))}.${fixed.split('.')[1]}`;
  }
}

/** A helper word on a value, or undefined when the value has none by that name. */
export function helper(v: unknown, field: string): { value: unknown } | undefined {
  if (typeof v === 'string') {
    switch (field) {
      case 'upper': return { value: v.toUpperCase() };
      case 'lower': return { value: v.toLowerCase() };
      case 'tidy': return { value: v.trim() };
      case 'is_email': return { value: EMAIL.test(v.trim()) };
      case 'is_number': return { value: number(v) !== null };
      case 'is_phone': return { value: PHONE.test(v.trim()) && v.replace(/\D/g, '').length >= 7 };
    }
    return undefined;
  }
  if (isNum(v)) {
    switch (field) {
      case 'round': return { value: round(v) };
      case 'commas': return { value: commas(v) };
    }
    return undefined;
  }
  if (Array.isArray(v)) {
    const ns = numbers(v);
    switch (field) {
      case 'total': return { value: ns.reduce((a, b) => a + b, 0) };
      case 'average': return { value: ns.length ? ns.reduce((a, b) => a + b, 0) / ns.length : null };
      case 'biggest': return { value: ns.length ? Math.max(...ns) : null };
      case 'smallest': return { value: ns.length ? Math.min(...ns) : null };
    }
  }
  return undefined;
}

// ── places ──────────────────────────────────────────────
export interface Place { latitude?: number; longitude?: number; address?: string; [k: string]: unknown }

/** location(6.60, 3.35) or location("Lekki Phase 1") (a map looks a name up when it shows it). */
export function location(a: unknown, b?: unknown): Place | null {
  if (a && typeof a === 'object' && 'latitude' in (a as object)) return a as Place;
  if (typeof a === 'string' && b === undefined) return { address: a };
  const lat = Number(a), lng = Number(b);
  return Number.isFinite(lat) && Number.isFinite(lng) ? { latitude: lat, longitude: lng } : null;
}

function distance(p: Place, q: Place): { km: number; miles: number; text: string } | null {
  if (!isNum(p?.latitude) || !isNum(p?.longitude) || !isNum(q?.latitude) || !isNum(q?.longitude)) return null;
  const R = 6371, rad = Math.PI / 180;
  const dLat = (q.latitude - p.latitude) * rad, dLng = (q.longitude - p.longitude) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(p.latitude * rad) * Math.cos(q.latitude * rad) * Math.sin(dLng / 2) ** 2;
  const km = 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
  const text = km < 1 ? `${Math.round(km * 1000)} m` : `${round(km, km < 10 ? 1 : 0)} km`;
  return { km: round(km, 3), miles: round(km * 0.621371, 3), text };
}

/** value.method(args) for the helpers with brackets. */
export function call(v: unknown, method: string, ...args: unknown[]): unknown {
  switch (method) {
    case 'join':
      return Array.isArray(v) ? v.map((x) => (typeof x === 'string' ? x : String(x ?? ''))).join(String(args[0] ?? ', ')) : String(v ?? '');
    case 'starts_with':
      return typeof v === 'string' && v.startsWith(String(args[0] ?? ''));
    case 'ends_with':
      return typeof v === 'string' && v.endsWith(String(args[0] ?? ''));
    case 'split':
      return typeof v === 'string' ? v.split(String(args[0] ?? ',')).map((s) => s.trim()) : [];
    case 'replace':
      return typeof v === 'string' ? v.split(String(args[0] ?? '')).join(String(args[1] ?? '')) : v;
    case 'round': {
      const n = Number(v);
      return Number.isFinite(n) ? round(n, Number(args[0] ?? 0)) : null;
    }
    case 'money': {
      const n = Number(v);
      return Number.isFinite(n) ? money(n, args[0]) : '';
    }
    case 'distance_to':
      return distance(v as Place, args[0] as Place);
  }
  if (isDate(v)) return (v as unknown as Record<string, unknown>)[method];
  return undefined;
}
