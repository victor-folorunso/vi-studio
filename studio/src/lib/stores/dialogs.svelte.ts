/**
 * In-app modal dialogs (window.prompt/confirm don't work in the Tauri webview).
 * `ask` resolves to the typed text or null; `confirm` to true/false.
 */

export interface DialogRequest {
  kind: 'prompt' | 'confirm';
  title: string;
  message?: string;
  value?: string;
  placeholder?: string;
  okLabel?: string;
  danger?: boolean;
  /** For prompts: select this range of `value` initially (e.g. the name without extension). */
  selectTo?: number;
  resolve: (v: string | boolean | null) => void;
}

class DialogStore {
  current = $state<DialogRequest | null>(null);

  ask(opts: Omit<DialogRequest, 'kind' | 'resolve'>): Promise<string | null> {
    return new Promise((resolve) => {
      this.current?.resolve(null);
      this.current = { ...opts, kind: 'prompt', resolve: (v) => resolve(typeof v === 'string' ? v : null) };
    });
  }

  confirm(opts: Omit<DialogRequest, 'kind' | 'resolve' | 'value'>): Promise<boolean> {
    return new Promise((resolve) => {
      this.current?.resolve(null);
      this.current = { ...opts, kind: 'confirm', resolve: (v) => resolve(v === true) };
    });
  }

  close(value: string | boolean | null) {
    const c = this.current;
    this.current = null;
    c?.resolve(value);
  }
}

export const dialogs = new DialogStore();

/** Small toast-like notice in the title bar for errors that need no dialog. */
class NoticeStore {
  text = $state<string | null>(null);
  kind = $state<'error' | 'info'>('info');
  #timer: ReturnType<typeof setTimeout> | undefined;

  show(text: string, kind: 'error' | 'info' = 'info') {
    this.text = text;
    this.kind = kind;
    clearTimeout(this.#timer);
    this.#timer = setTimeout(() => (this.text = null), kind === 'error' ? 7000 : 3500);
  }
}

export const notice = new NoticeStore();

export function errMsg(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

/** A choice between several buttons (e.g. Save All / Don't Save / Cancel). Resolves to the button id or null. */
class ChoiceStore {
  current = $state<{ title: string; message?: string; buttons: Array<{ id: string; label: string; primary?: boolean; danger?: boolean }>; resolve: (v: string | null) => void } | null>(null);
  choose(title: string, message: string, buttons: Array<{ id: string; label: string; primary?: boolean; danger?: boolean }>): Promise<string | null> {
    return new Promise((resolve) => {
      this.current?.resolve(null);
      this.current = { title, message, buttons, resolve };
    });
  }
  close(v: string | null) {
    const c = this.current;
    this.current = null;
    c?.resolve(v);
  }
}
export const choice = new ChoiceStore();
