/**
 * The app's store identity, read from the `config:` block, for Android / iOS builds.
 *
 *   config:
 *     name: "Shop"
 *     id: com.acme.shop        optional; made from the name when missing
 *     version: "1.2.0"         optional; 1.0.0 when missing
 *     icon: @icon.png
 *     splash:
 *       color: white
 *       logo: @splash.png
 *
 *     link: "myshop"           optional; links like myshop://… open the app (piece 26)
 *     link: "myshop", "myshop.com"   and website links (https://myshop.com/…) open it too
 *     ads: "ca-app-pub-…~…"    optional; the AdMob app id (piece 28), or ads: android: "…", ios: "…"
 *     maps_key: "…"            optional; Google Maps on Android (piece 27)
 *
 * Build numbers are never written by hand: EAS counts them up on every store build.
 */
import { tokenize } from '../lexer';
import { parse } from '../parser';
import { colorHex } from '../vocab';
import { link, type ProjectFiles } from '../link';
import type { ContainerDef, Expr } from '../ast';

export interface AppManifest {
  name: string;
  /** Store id: Android package and iOS bundle identifier. */
  id: string;
  /** True when `id:` was written; false when made up from the name. */
  idGiven: boolean;
  version: string;
  slug: string;
  icon: string | null;
  splash: { color: string; image: string | null } | null;
  /** `link:` → the app's own link scheme (myshop://). */
  scheme: string | null;
  /** `link: "myshop", "myshop.com"` → the website whose links open the app. */
  website: string | null;
  /** `ads:` → the AdMob app ids. */
  ads: { android: string; ios: string } | null;
  /** `maps_key:` → the Google Maps key for Android. */
  mapsKey: string | null;
  /** Problems the user must fix before a store build. */
  problems: string[];
}

function text(e: Expr | undefined): string | null {
  if (!e) return null;
  if (e.kind === 'literal') return String(e.value);
  if (e.kind === 'path') return e.path;
  if (e.kind === 'var') return e.name;
  if (e.kind === 'member') {
    const o = text(e.object);
    return o === null ? null : `${o}.${e.field}`;
  }
  return null;
}

function color(e: Expr | undefined): string | null {
  if (!e) return null;
  if (e.kind === 'literal' && typeof e.value === 'string' && /^#[0-9a-f]{3,8}$/i.test(e.value)) return e.value;
  if (e.kind === 'var') return colorHex(e.name);
  if (e.kind === 'index' && e.object.kind === 'var' && e.index.kind === 'literal' && typeof e.index.value === 'number') return colorHex(e.object.name, e.index.value);
  return null;
}

const path = (e: Expr | undefined): string | null => {
  if (!e) return null;
  if (e.kind === 'path') return e.path;
  if (e.kind === 'literal' && typeof e.value === 'string' && !/^[a-z]+:/i.test(e.value)) return e.value.replace(/\\+/g, '/').replace(/^\/+/, '');
  return null;
};

function attrs(def: ContainerDef | undefined | null): Map<string, Expr> {
  const m = new Map<string, Expr>();
  for (const a of def?.attributes ?? []) m.set(a.name, a.value);
  return m;
}

export const slugify = (s: string): string =>
  s.toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/[\s_]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '') || 'vi-app';

/** A valid Android package / iOS bundle id segment: letters, digits, underscores, starts with a letter. */
const idPart = (s: string): string => {
  const p = s.toLowerCase().replace(/[^a-z0-9_]/g, '');
  return /^[a-z]/.test(p) ? p : `app${p}`;
};

export const ID_RE = /^[a-zA-Z][a-zA-Z0-9_]*(\.[a-zA-Z][a-zA-Z0-9_]*)+$/;
const VERSION_RE = /^\d+(\.\d+){0,2}$/;

/**
 * Read the manifest. `fallbackName` (the project folder) is used when there is no `name:`;
 * `publisher` (e.g. the Expo account) makes up the id `com.<publisher>.<app>` when `id:` is missing.
 * Pass the project's `files` (and `listFiles`) when the config lives in another file (src/config.vi):
 * other files' configs are merged in, the entry file's own values win.
 */
export function appManifest(source: string, fallbackName: string, publisher?: string, files?: ProjectFiles, fileName = 'main.vi', listFiles?: () => string[]): AppManifest {
  let cfg: ContainerDef | null = null;
  const problems: string[] = [];
  try {
    const program = parse(tokenize(source));
    cfg = files ? link(program, fileName, files, listFiles?.()).program.config : program.config;
  } catch {
    problems.push('The code has a syntax error; fix it first.');
  }
  const a = attrs(cfg);
  const name = (text(a.get('name')) ?? fallbackName).trim() || 'Vi App';
  const slug = slugify(name);

  const rawId = text(a.get('id'));
  let id: string;
  if (rawId) {
    id = rawId.trim();
    if (!ID_RE.test(id)) problems.push(`id "${id}" isn't a valid store id. Use dots between words, like com.yourname.${idPart(slug)}.`);
  } else {
    id = `com.${idPart(publisher || 'vi')}.${idPart(slug.replace(/-/g, ''))}`;
  }

  const rawVersion = text(a.get('version'));
  const version = (rawVersion ?? '1.0.0').trim();
  if (!VERSION_RE.test(version)) problems.push(`version "${version}" should look like 1.0.0.`);

  const splashDef = cfg?.children.find((c) => c.name === 'splash');
  const s = attrs(splashDef);
  const splash = splashDef ? { color: color(s.get('color')) ?? '#FFFFFF', image: path(s.get('logo')) ?? path(s.get('image')) } : null;

  // link: "myshop" or link: "myshop", "myshop.com": a word with a dot is the website
  const linkExpr = a.get('link');
  const linkWords = (linkExpr?.kind === 'array' ? linkExpr.elements : linkExpr ? [linkExpr] : []).map(text).filter((x): x is string => !!x);
  const rawScheme = linkWords.find((w) => !w.includes('.')) ?? null;
  const rawSite = linkWords.find((w) => w.includes('.')) ?? null;
  let website: string | null = null;
  if (rawSite) {
    website = rawSite.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
    if (!/^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/.test(website)) {
      problems.push(`link "${rawSite}" should be a website like myshop.com.`);
      website = null;
    }
  }
  let scheme: string | null = null;
  if (rawScheme) {
    scheme = rawScheme.trim().replace(/:\/*$/, '').toLowerCase();
    if (!/^[a-z][a-z0-9+.-]*$/.test(scheme)) {
      problems.push(`link "${rawScheme}" should be one word of letters, like ${idPart(slug)}.`);
      scheme = null;
    }
  }

  const ADMOB = /^ca-app-pub-\d+~\d+$/;
  let ads: AppManifest['ads'] = null;
  const adsDef = cfg?.children.find((c) => c.name === 'ads');
  const oneAd = text(a.get('ads'));
  if (adsDef) {
    const x = attrs(adsDef);
    const android = text(x.get('android')), ios = text(x.get('ios'));
    if (android && ios) ads = { android, ios };
    else problems.push('ads: needs both an android: and an ios: AdMob app id.');
  } else if (oneAd) ads = { android: oneAd, ios: oneAd };
  if (ads && (!ADMOB.test(ads.android) || !ADMOB.test(ads.ios))) {
    problems.push('ads: an AdMob app id looks like "ca-app-pub-1234567890123456~1234567890" (the app id, with ~, not an ad unit id).');
    ads = null;
  }

  const mapsKey = text(a.get('maps_key'))?.trim() || null;

  return { name, id, idGiven: !!rawId, version, slug, icon: path(a.get('icon')), splash, scheme, website, ads, mapsKey, problems };
}
