/**
 * Projects on the web live in the browser; a project file (.zip) carries one between browsers,
 * phones and the desktop app. Download zips the project into a folder of its name; Open takes a
 * .zip (a project) or a single .vi file (a new project with it as src/main.vi).
 */
import { unzipSync, zipSync } from 'fflate';
import type { StoredFile } from './db';
import { createProject, freeName, projectFiles, toStored } from './backend';

const SKIP = /(^|\/)(\.vi|node_modules|\.git|\.expo)(\/|$)/;

export async function downloadProject(name: string): Promise<void> {
  const files = await projectFiles(name);
  const tree: Record<string, Uint8Array> = {};
  for (const [p, f] of files) {
    if (f.dir || SKIP.test(p)) continue;
    tree[`${name}/${p}`] = f.bin ?? new TextEncoder().encode(f.text ?? '');
  }
  const zip = zipSync(tree, { level: 6 });
  const url = URL.createObjectURL(new Blob([zip as BlobPart], { type: 'application/zip' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `${name}.zip`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Let the person pick files; resolves with what they picked (empty when they cancel). */
export function pickFiles(accept: string, multiple = false, folder = false): Promise<File[]> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.multiple = multiple;
    if (folder) input.setAttribute('webkitdirectory', '');
    input.style.display = 'none';
    input.onchange = () => {
      resolve([...(input.files ?? [])]);
      input.remove();
    };
    input.oncancel = () => {
      resolve([]);
      input.remove();
    };
    document.body.appendChild(input);
    input.click();
  });
}

/** Make a saved project from a picked .zip or .vi file. Resolves with its name. */
export async function importProjectFile(file: File): Promise<string> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const stem = file.name.replace(/\.(zip|vi)$/i, '') || 'my-app';
  const out = new Map<string, StoredFile>();
  const now = Date.now();
  const addDirs = (p: string) => {
    for (let d = p.slice(0, Math.max(0, p.lastIndexOf('/'))); d; d = d.slice(0, Math.max(0, d.lastIndexOf('/')))) out.set(d, { dir: true, mtime: now });
  };
  if (/\.vi$/i.test(file.name)) {
    out.set('src', { dir: true, mtime: now });
    out.set('src/main.vi', toStored('src/main.vi', bytes));
  } else {
    let entries: Record<string, Uint8Array>;
    try {
      entries = unzipSync(bytes);
    } catch {
      throw new Error(`${file.name} is not a .zip file`);
    }
    const paths = Object.keys(entries).filter((p) => !p.endsWith('/') && !SKIP.test(p) && !/(^|\/)__MACOSX\//.test(p));
    // A zip of a folder: drop the folder itself.
    const tops = new Set(paths.map((p) => p.split('/')[0]));
    const strip = tops.size === 1 && paths.every((p) => p.includes('/')) ? [...tops][0] + '/' : '';
    if (!paths.some((p) => /\.vi$/i.test(p))) throw new Error(`${file.name} has no .vi files, so it isn't a Vi project`);
    for (const p of paths) {
      const rel = p.slice(strip.length);
      if (!rel || rel.split('/').some((s) => s === '..' || s === '')) continue;
      addDirs(rel);
      out.set(rel, toStored(rel, entries[p]));
    }
  }
  const name = await freeName(stem.replace(/[\\/:*?"<>|]/g, '-'));
  await createProject(name, out);
  return name;
}
