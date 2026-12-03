// Dates and time (docs/REDESIGN.md piece 23). Pure: no React Native.
//
// now(), date(2026, 12, 25), date("2026-12-25") give a ViDate. Reading it needs no formatting codes:
// .date (3 Dec 2026), .time (14:05), .weekday, .ago, .day, .month, .year, .hour, .minute.
// Times are seconds (`3 days` compiles to 259200); months and years follow the calendar: vi.months(n).

import { language } from './look';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const pad = (n: number) => String(n).padStart(2, '0');

/** Intl in the language in use, or null (English words then). */
function fmt(opts: Intl.DateTimeFormatOptions): Intl.DateTimeFormat | null {
  const loc = language().locale;
  if (!loc || loc.startsWith('en')) return null;
  try {
    return new Intl.DateTimeFormat(loc, opts);
  } catch {
    return null;
  }
}

export class ViDate {
  constructor(readonly ms: number) {}
  private get d(): Date { return new Date(this.ms); }
  get date(): string {
    const f = fmt({ day: 'numeric', month: 'short', year: 'numeric' });
    const d = this.d;
    return f ? f.format(d) : `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
  }
  get time(): string {
    const d = this.d;
    return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }
  get weekday(): string {
    const f = fmt({ weekday: 'long' });
    return f ? f.format(this.d) : WEEKDAYS[this.d.getDay()]!;
  }
  get ago(): string { return agoText(this.ms - Date.now()); }
  get day(): number { return this.d.getDate(); }
  get month(): number { return this.d.getMonth() + 1; }
  get year(): number { return this.d.getFullYear(); }
  get hour(): number { return this.d.getHours(); }
  get minute(): number { return this.d.getMinutes(); }
  valueOf(): number { return this.ms; }
  toString(): string { return `${this.date}, ${this.time}`; }
  /** Saved and sent as { $date: "2026-12-25T…" }. */
  toJSON(): { $date: string } { return { $date: new Date(this.ms).toISOString() }; }
}

export const isDate = (v: unknown): v is ViDate => v instanceof ViDate;

/** A saved { $date } back into a ViDate (used when loading saved data). */
export function revive(_k: string, v: unknown): unknown {
  if (v && typeof v === 'object' && !Array.isArray(v) && typeof (v as { $date?: unknown }).$date === 'string') {
    const ms = Date.parse((v as { $date: string }).$date);
    return Number.isFinite(ms) ? new ViDate(ms) : null;
  }
  return v;
}

export const now = (): ViDate => new ViDate(Date.now());

/** date(2026, 12, 25) or date("2026-12-25") → a date, or empty when it isn't one. */
export function date(a: unknown, month?: unknown, day?: unknown): ViDate | null {
  if (a instanceof ViDate) return a;
  if (typeof a === 'string') {
    const t = a.trim();
    // a plain day ("2026-12-25") is that day at midnight here, not in London
    const m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(t);
    const ms = m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])).getTime() : Date.parse(t);
    return Number.isFinite(ms) ? new ViDate(ms) : null;
  }
  if (typeof a === 'number' && month === undefined) return new ViDate(a);
  const y = Number(a), mo = Number(month ?? 1), d = Number(day ?? 1);
  if (![y, mo, d].every(Number.isFinite)) return null;
  return new ViDate(new Date(y, mo - 1, d).getTime());
}

export interface Months { $months: number }
export const months = (n: unknown): Months => ({ $months: Number(n) || 0 });
const isMonths = (v: unknown): v is Months => !!v && typeof v === 'object' && '$months' in (v as object);

/** `a + b` / `a - b` where one side is a time: a date moves; plain numbers stay numbers. */
export function timeMath(a: unknown, op: string, b: unknown): unknown {
  const sign = op === '-' ? -1 : 1;
  const shift = (d: ViDate, t: unknown, s: number): ViDate | null => {
    if (isMonths(t)) {
      // 31 January + 1 month is the last day of February, not 3 March
      const x = new Date(d.ms);
      const day = x.getDate();
      x.setDate(1);
      x.setMonth(x.getMonth() + s * t.$months);
      const last = new Date(x.getFullYear(), x.getMonth() + 1, 0).getDate();
      x.setDate(Math.min(day, last));
      return new ViDate(x.getTime());
    }
    const n = Number(t);
    return Number.isFinite(n) ? new ViDate(d.ms + s * n * 1000) : null;
  };
  if (a instanceof ViDate) return shift(a, b, sign);
  if (b instanceof ViDate && sign === 1) return shift(b, a, 1);
  if (isMonths(a) || isMonths(b)) return null;
  return sign === 1 ? Number(a) + Number(b) : Number(a) - Number(b);
}

// ── time between dates ──────────────────────────────────
export interface Span { days: number; hours: number; minutes: number; seconds: number; text: string }

const UNITS: Array<[string, number]> = [['year', 365 * 86400], ['week', 7 * 86400], ['day', 86400], ['hour', 3600], ['minute', 60], ['second', 1]];
const plural = (n: number, u: string) => `${n} ${u}${n === 1 ? '' : 's'}`;

function spanOf(ms: number): Span {
  const s = Math.max(0, Math.floor(ms / 1000));
  const parts: string[] = [];
  let rest = s;
  for (const [u, per] of UNITS.slice(2)) {
    const n = Math.floor(rest / per);
    if (n > 0 && parts.length < 2) parts.push(plural(n, u));
    rest -= n * per;
  }
  return {
    days: Math.floor(s / 86400), hours: Math.floor(s / 3600), minutes: Math.floor(s / 60), seconds: s,
    text: parts.length ? parts.join(', ') : '0 seconds',
  };
}

const msOf = (d: unknown): number | null => (d instanceof ViDate ? d.ms : date(d)?.ms ?? null);

export function timeUntil(d: unknown): Span | null {
  const ms = msOf(d);
  return ms === null ? null : spanOf(ms - Date.now());
}

export function timeSince(d: unknown): Span | null {
  const ms = msOf(d);
  return ms === null ? null : spanOf(Date.now() - ms);
}

/** "3 minutes ago" / "in 2 days" / "just now". */
export function agoText(diffMs: number): string {
  const s = Math.round(Math.abs(diffMs) / 1000);
  if (s < 45) return 'just now';
  for (const [u, per] of UNITS) {
    if (s >= per * 0.95) {
      const n = Math.max(1, Math.round(s / per));
      return diffMs < 0 ? `${plural(n, u)} ago` : `in ${plural(n, u)}`;
    }
  }
  return 'just now';
}
