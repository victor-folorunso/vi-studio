/** Learn progress (read lessons, last lesson), stored in the app config dir. */
import { configLoad, configSave } from '$lib/tauri';
import { LESSONS } from '$lib/learn/lessons';

const LS = 'vi-studio.learn';

class LearnStore {
  read = $state<Record<string, boolean>>({});
  last = $state<string | null>(null);

  get readCount() {
    return LESSONS.filter((l) => this.read[l.id]).length;
  }

  async load() {
    let raw: string | null = null;
    try {
      raw = await configLoad('learn');
    } catch {
      try {
        raw = localStorage.getItem(LS);
      } catch {
        /* ignore */
      }
    }
    if (!raw) return;
    try {
      const p = JSON.parse(raw);
      this.read = p.read ?? {};
      this.last = p.last ?? null;
    } catch {
      /* ignore */
    }
  }

  markRead(id: string) {
    this.read[id] = true;
    this.last = id;
    this.#save();
  }

  toggleRead(id: string) {
    this.read[id] = !this.read[id];
    this.#save();
  }

  #save() {
    const json = JSON.stringify({ read: $state.snapshot(this.read), last: this.last });
    configSave('learn', json).catch(() => {
      try {
        localStorage.setItem(LS, json);
      } catch {
        /* ignore */
      }
    });
  }
}

export const learn = new LearnStore();
