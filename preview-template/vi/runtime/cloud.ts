// cloud variables, accounts and files (piece 19), on Supabase.
//
//   config:
//     supabase:
//       url: "https://abc.supabase.co"
//       key: "the public anon key"
//   cloud tasks = []          the `tasks` table, kept live
//
// The list holds the rows this person may see (Supabase's row rules decide). Adding, changing and
// removing items writes to the table; changes made elsewhere arrive by themselves. Each row is
// matched by its `id` column.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { Platform } from 'react-native';
import { revive } from './dates';
import { addKeeper, type Kept } from './kept';
import { setLastError } from './net';
import { commit, subscribe, warnOnce } from './store';

type Row = Record<string, unknown> & { id?: unknown };

let client: SupabaseClient | null = null;
let user: { id: string; email: string | null } | null = null;

/** vi.config(CONFIG) passes config.supabase here. */
export function setCloud(cfg: unknown): void {
  const c = cfg as { url?: unknown; key?: unknown } | undefined;
  if (!c || client) return;
  const url = String(c.url ?? ''), key = String(c.key ?? '');
  if (!/^https:\/\//.test(url) || !key) {
    warnOnce('cloud:config', 'config: supabase: needs url: "https://….supabase.co" and key: (the public anon key)');
    return;
  }
  client = createClient(url, key, {
    auth: { storage: AsyncStorage, autoRefreshToken: true, persistSession: true, detectSessionInUrl: Platform.OS === 'web' },
  });
  client.auth.getSession().then(({ data }) => setUser(data.session?.user ?? null)).catch(() => {});
  client.auth.onAuthStateChange((_e, session) => setUser(session?.user ?? null));
}

function setUser(u: { id: string; email?: string | null } | null): void {
  const was = user?.id ?? null;
  user = u ? { id: u.id, email: u.email ?? null } : null;
  if ((user?.id ?? null) !== was) {
    // another person: other rows
    for (const t of tables) void t.load();
    commit();
  }
}

const need = (): SupabaseClient | null => {
  if (!client) setLastError('Add supabase: to config first');
  return client;
};

// ── accounts ────────────────────────────────────────────
export async function signIn(email: unknown, password: unknown): Promise<true | null> {
  const c = need();
  if (!c) return null;
  const { error } = await c.auth.signInWithPassword({ email: String(email ?? ''), password: String(password ?? '') });
  setLastError(error ? error.message : null);
  return error ? null : true;
}

export async function signUp(email: unknown, password: unknown): Promise<true | null> {
  const c = need();
  if (!c) return null;
  const { error } = await c.auth.signUp({ email: String(email ?? ''), password: String(password ?? '') });
  setLastError(error ? error.message : null);
  return error ? null : true;
}

export async function signOut(): Promise<void> {
  await client?.auth.signOut().catch(() => {});
}

export const currentUser = (): { id: string; email: string | null } | null => user;

/** upload(photo) → its web address (in the `uploads` storage bucket). */
export async function upload(file: unknown): Promise<string | null> {
  const c = need();
  if (!c) return null;
  const uri = typeof file === 'string' ? file : '';
  if (!uri) {
    setLastError('upload() needs a photo, video or sound');
    return null;
  }
  try {
    const res = await fetch(uri);
    const body = await res.arrayBuffer();
    const type = res.headers.get('content-type') ?? 'application/octet-stream';
    const ext = (/\.(\w{2,5})(?:\?|$)/.exec(uri)?.[1] ?? type.split('/')[1] ?? 'bin').toLowerCase();
    const path = `${user?.id ?? 'anyone'}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
    const { error } = await c.storage.from('uploads').upload(path, body, { contentType: type });
    if (error) {
      setLastError(error.message);
      return null;
    }
    setLastError(null);
    return c.storage.from('uploads').getPublicUrl(path).data.publicUrl;
  } catch (e) {
    setLastError(e instanceof Error ? e.message : 'Upload failed');
    return null;
  }
}

// ── cloud tables ────────────────────────────────────────
const json = (r: unknown) => {
  try {
    return JSON.stringify(r);
  } catch {
    return '';
  }
};

class Table {
  /** Rows as last seen in the database, by id. */
  private seen = new Map<string, string>();
  private inserting = new WeakSet<object>();
  constructor(private S: Record<string, unknown>, private v: Kept) {}
  private get name(): string { return this.v.table ?? this.v.name; }
  private get list(): Row[] {
    const l = this.S[this.v.name];
    return Array.isArray(l) ? (l as Row[]) : [];
  }

  async load(): Promise<void> {
    const c = client;
    if (!c) return;
    const { data, error } = await c.from(this.name).select('*');
    if (error) {
      warnOnce(`cloud:${this.name}`, `cloud ${this.v.name}: ${error.message}`);
      return;
    }
    const rows = (data ?? []).map((r) => JSON.parse(JSON.stringify(r), revive) as Row);
    this.seen = new Map(rows.map((r) => [String(r.id), json(r)]));
    this.S[this.v.name] = rows;
    commit();
  }

  listen(): void {
    const c = client;
    if (!c) return;
    c.channel(`vi-${this.name}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: this.name }, (p) => {
        const list = this.list;
        const row = (p.new && Object.keys(p.new).length ? p.new : p.old) as Row;
        const id = String(row.id);
        const at = list.findIndex((r) => String(r.id) === id);
        if (p.eventType === 'DELETE') {
          if (at >= 0) list.splice(at, 1);
          this.seen.delete(id);
        } else {
          const fresh = JSON.parse(JSON.stringify(p.new), revive) as Row;
          if (at >= 0) Object.assign(list[at]!, fresh);
          else list.push(fresh);
          this.seen.set(id, json(fresh));
        }
        commit();
      })
      .subscribe();
  }

  /** After each change in the app: write what differs from the database. */
  sync(): void {
    const c = client;
    if (!c) return;
    const list = this.list;
    const ids = new Set<string>();
    for (const row of list) {
      if (!row || typeof row !== 'object') continue;
      if (row.id === undefined || row.id === null) {
        if (this.inserting.has(row)) continue;
        this.inserting.add(row);
        void c.from(this.name).insert(row).select().single().then(({ data, error }) => {
          if (error) warnOnce(`cloud:add:${this.name}`, `cloud ${this.v.name}: could not add (${error.message})`);
          else if (data) {
            Object.assign(row, data);
            this.seen.set(String(data.id), json(row));
            commit();
          }
        });
        continue;
      }
      const id = String(row.id);
      ids.add(id);
      const now = json(row);
      if (this.seen.get(id) === now) continue;
      const isNew = !this.seen.has(id);
      this.seen.set(id, now);
      const q = isNew ? c.from(this.name).upsert(row) : c.from(this.name).update(row).eq('id', row.id);
      void q.then(({ error }) => { if (error) warnOnce(`cloud:save:${this.name}`, `cloud ${this.v.name}: could not save (${error.message})`); });
    }
    for (const id of [...this.seen.keys()]) {
      if (ids.has(id)) continue;
      this.seen.delete(id);
      void c.from(this.name).delete().eq('id', id).then(({ error }) => {
        if (error) warnOnce(`cloud:remove:${this.name}`, `cloud ${this.v.name}: could not remove (${error.message})`);
      });
    }
  }
}

const tables: Table[] = [];

addKeeper({
  start(S, all) {
    const mine = all.filter((v) => v.kind === 'cloud');
    if (mine.length === 0) return;
    if (!client) {
      warnOnce('cloud:none', 'cloud variables need config: supabase: with url: and key:');
      return;
    }
    tables.length = 0;
    for (const v of mine) {
      const t = new Table(S, v);
      tables.push(t);
      void t.load().then(() => t.listen());
    }
    subscribe(() => { for (const t of tables) t.sync(); });
  },
  forget() {
    // reset(x) on a cloud list puts the starting value back; sync() removes the rows that went
  },
});
