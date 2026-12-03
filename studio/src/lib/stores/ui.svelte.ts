/** UI state that isn't tied to one panel: toasts, context menu, palette, sidebar view. */

export interface ToastAction {
  label: string;
  run: () => void;
}
export interface Toast {
  id: number;
  kind: 'info' | 'warning' | 'error';
  text: string;
  actions: ToastAction[];
}

let toastId = 1;

class Notifications {
  toasts = $state<Toast[]>([]);
  /** Everything shown this session (bell in the status bar). */
  history = $state<Toast[]>([]);

  show(kind: Toast['kind'], text: string, actions: ToastAction[] = [], timeout?: number) {
    const t: Toast = { id: toastId++, kind, text, actions };
    this.toasts = [...this.toasts, t].slice(-5);
    this.history = [t, ...this.history].slice(0, 50);
    const ms = timeout ?? (actions.length ? 15000 : kind === 'error' ? 9000 : 4500);
    if (ms > 0) setTimeout(() => this.dismiss(t.id), ms);
    return t.id;
  }
  info(text: string, actions?: ToastAction[]) {
    return this.show('info', text, actions);
  }
  warn(text: string, actions?: ToastAction[]) {
    return this.show('warning', text, actions);
  }
  error(text: string, actions?: ToastAction[]) {
    return this.show('error', text, actions);
  }
  dismiss(id: number) {
    this.toasts = this.toasts.filter((t) => t.id !== id);
  }
}
export const notify = new Notifications();

export interface MenuItem {
  label?: string;
  keybinding?: string;
  icon?: string;
  disabled?: boolean;
  danger?: boolean;
  separator?: boolean;
  run?: () => void;
}

class ContextMenuStore {
  open = $state<{ x: number; y: number; items: MenuItem[] } | null>(null);
  show(e: MouseEvent | { clientX: number; clientY: number }, items: MenuItem[]) {
    if ('preventDefault' in e) {
      e.preventDefault();
      e.stopPropagation();
    }
    this.open = { x: e.clientX, y: e.clientY, items };
  }
  close() {
    this.open = null;
  }
}
export const contextMenu = new ContextMenuStore();

export type PaletteMode = 'files' | 'commands' | 'line' | 'symbol' | 'recent' | 'shell' | 'language';

class PaletteStore {
  open = $state(false);
  /** Text in the box; its prefix selects the mode ('>' commands, ':' line, '@' symbol). */
  query = $state('');
  /** Fixed mode (recent projects, shell picker…) that ignores prefixes. */
  fixed = $state<PaletteMode | null>(null);
  show(prefix = '', fixed: PaletteMode | null = null) {
    this.fixed = fixed;
    this.query = prefix;
    this.open = true;
  }
  close() {
    this.open = false;
    this.fixed = null;
  }
}
export const palette = new PaletteStore();

export type SidebarView = 'explorer' | 'search' | 'learn' | 'problems' | 'scm' | 'assistant';

/** Small shared flags for popovers/wizards. */
export const flags = $state({ qrOpen: false, newProject: false, /** Template the New Project dialog opens with (an Examples card). */ newProjectTemplate: '', about: false, notificationsOpen: false });
