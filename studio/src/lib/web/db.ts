/**
 * Vi Studio on the web keeps everything in this browser's IndexedDB:
 *   projects  name → { name, opened }
 *   files     "<project>\u0001<path>" → { text } | { bin } | { dir: true }, with mtime
 *   config    name → JSON text (settings, session, learn progress…)
 * Nothing is sent anywhere.
 */
export interface StoredFile {
  text?: string;
  bin?: Uint8Array;
  dir?: true;
  mtime: number;
}
export interface StoredProject {
  name: string;
  opened: number;
}

const SEP = '\u0001';
let dbp: Promise<IDBDatabase> | null = null;

function db(): Promise<IDBDatabase> {
  dbp ??= new Promise((resolve, reject) => {
    const open = indexedDB.open('vi-studio', 1);
    open.onupgradeneeded = () => {
      for (const s of ['projects', 'files', 'config']) open.result.createObjectStore(s);
    };
    open.onsuccess = () => resolve(open.result);
    open.onerror = () => reject(open.error ?? new Error('This browser blocks storage, so projects cannot be saved.'));
  });
  return dbp;
}

function req<T>(r: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

async function store(name: string, mode: IDBTransactionMode = 'readonly') {
  return (await db()).transaction(name, mode).objectStore(name);
}

export const fileKey = (project: string, path: string) => project + SEP + path;

export async function listProjects(): Promise<StoredProject[]> {
  const all = (await req((await store('projects')).getAll())) as StoredProject[];
  return all.sort((a, b) => b.opened - a.opened);
}
export async function getProject(name: string): Promise<StoredProject | undefined> {
  return req((await store('projects')).get(name)) as Promise<StoredProject | undefined>;
}
export async function putProject(p: StoredProject): Promise<void> {
  await req((await store('projects', 'readwrite')).put(p, p.name));
}

/** Every file and folder of a project (path → entry). */
export async function readProject(project: string): Promise<Map<string, StoredFile>> {
  const s = await store('files');
  const range = IDBKeyRange.bound(project + SEP, project + SEP + '\uffff');
  const [keys, values] = await Promise.all([req(s.getAllKeys(range)), req(s.getAll(range))]);
  const out = new Map<string, StoredFile>();
  keys.forEach((k, i) => out.set(String(k).slice(project.length + 1), values[i] as StoredFile));
  return out;
}

/** Write and delete files of one project in one go. */
export async function writeFiles(project: string, put: Map<string, StoredFile>, del: string[] = []): Promise<void> {
  const tx = (await db()).transaction('files', 'readwrite');
  const s = tx.objectStore('files');
  for (const p of del) s.delete(fileKey(project, p));
  for (const [p, f] of put) s.put(f, fileKey(project, p));
  await new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error ?? new Error('Storage is full: download your project and free some space.'));
  });
}

export async function deleteProject(name: string): Promise<void> {
  const files = await readProject(name);
  await writeFiles(name, new Map(), [...files.keys()]);
  await req((await store('projects', 'readwrite')).delete(name));
}

export async function configGet(name: string): Promise<string | null> {
  return ((await req((await store('config')).get(name))) as string | undefined) ?? null;
}
export async function configPut(name: string, json: string): Promise<void> {
  await req((await store('config', 'readwrite')).put(json, name));
}

/** Ask the browser not to clear our storage when space runs low (best effort). */
export function persistStorage(): void {
  navigator.storage?.persist?.().catch(() => {});
}
