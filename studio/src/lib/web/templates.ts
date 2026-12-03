/** The project templates (templates/<id>/) and Vi's default icon, bundled into Studio on the web. */
import type { StoredFile } from './db';
import iconUrl from '../../../../brand/app-assets/icon.png?inline';
import splashUrl from '../../../../brand/app-assets/splash-icon.png?inline';

const SOURCES = import.meta.glob(['../../../../templates/**/*.vi', '../../../../templates/**/src/js/*.{js,jsx,ts,tsx}'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

function fromDataUrl(url: string): Uint8Array {
  const b = atob(url.slice(url.indexOf(',') + 1));
  const out = new Uint8Array(b.length);
  for (let i = 0; i < b.length; i++) out[i] = b.charCodeAt(i);
  return out;
}

/** A template's files with the project name filled in (like project.rs write_project). */
export function templateFiles(id: string, name: string): Map<string, StoredFile> {
  const prefix = `../../../../templates/${id}/`;
  const keys = Object.keys(SOURCES).filter((k) => k.startsWith(prefix));
  if (!/^[\w-]+$/.test(id) || !keys.includes(`${prefix}src/main.vi`)) throw new Error(`Unknown template: ${id}`);
  const appName = name.replace(/\\/g, '').replace(/"/g, "'").replace(/\{/g, '(').replace(/\}/g, ')');
  const now = Date.now();
  const out = new Map<string, StoredFile>();
  const dirs = (p: string) => {
    for (let d = p.slice(0, Math.max(0, p.lastIndexOf('/'))); d; d = d.slice(0, Math.max(0, d.lastIndexOf('/')))) out.set(d, { dir: true, mtime: now });
  };
  for (const k of keys) {
    const p = k.slice(prefix.length);
    dirs(p);
    out.set(p, { text: SOURCES[k].replaceAll('{{app_name}}', appName), mtime: now });
  }
  out.set('assets', { dir: true, mtime: now });
  out.set('assets/icon.png', { bin: fromDataUrl(iconUrl), mtime: now });
  out.set('assets/splash.png', { bin: fromDataUrl(splashUrl), mtime: now });
  out.set('.gitignore', { text: '.vi/\n', mtime: now });
  out.set('README.md', {
    text: `# ${name}\n\nA Vi app. Open it in Vi Studio: the app starts in src/main.vi and its settings are in src/config.vi.\nThe phone preview updates as you type.\n`,
    mtime: now,
  });
  return out;
}
