/** Panel sizes, visibility and active views. Saved with the session (and localStorage as a fallback). */
import type { SidebarView } from './ui.svelte';

const KEY = 'vi-studio.layout.v2';

export type PanelTab = 'problems' | 'output' | 'terminal';

export interface LayoutState {
  leftWidth: number;
  rightWidth: number;
  consoleHeight: number;
  leftCollapsed: boolean;
  rightCollapsed: boolean;
  consoleCollapsed: boolean;
  panelMaximized: boolean;
  sidebarView: SidebarView;
  panelTab: PanelTab;
  /** Explorer sections. */
  openEditorsOpen: boolean;
  outlineOpen: boolean;
  outlineHeight: number;
}

/** The sidebar never gets narrower than this: its panels (Explorer, Source Control, Assistant) need the room. */
export const LEFT_MIN = 230;
const LEFT_MAX = 640;

export const layoutDefaults: LayoutState = {
  leftWidth: 260,
  rightWidth: 440,
  consoleHeight: 210,
  leftCollapsed: false,
  rightCollapsed: false,
  consoleCollapsed: false,
  panelMaximized: false,
  sidebarView: 'explorer',
  panelTab: 'problems',
  openEditorsOpen: true,
  outlineOpen: true,
  outlineHeight: 200,
};

function load(): LayoutState {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const s: LayoutState = { ...layoutDefaults, ...JSON.parse(raw) };
      // A width saved by an older version may be below today's minimum.
      s.leftWidth = clamp(s.leftWidth, LEFT_MIN, LEFT_MAX);
      return s;
    }
  } catch {
    /* private mode / blocked storage: use defaults */
  }
  return { ...layoutDefaults };
}

export type MobileView = 'files' | 'code' | 'app' | 'panel';

class LayoutStore {
  /** A phone-sized window: one view at a time, picked with the tab bar at the bottom. */
  mobile = $state(false);
  mobileView = $state<MobileView>('code');

  s = $state<LayoutState>(load());

  save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(this.s));
    } catch {
      /* ignore */
    }
  }

  apply(partial: Partial<LayoutState>) {
    Object.assign(this.s, partial);
  }

  resizeLeft(dx: number) {
    this.s.leftWidth = clamp(this.s.leftWidth + dx, LEFT_MIN, LEFT_MAX);
  }
  resizeRight(dx: number) {
    this.s.rightWidth = clamp(this.s.rightWidth - dx, 260, 1200);
  }
  resizeConsole(dy: number) {
    this.s.consoleHeight = clamp(this.s.consoleHeight - dy, 90, 900);
  }
  toggle(which: 'leftCollapsed' | 'rightCollapsed' | 'consoleCollapsed' | 'panelMaximized') {
    this.s[which] = !this.s[which];
    this.save();
  }

  /** Activity bar click: switch view, or collapse when it's already the active one. */
  activity(view: SidebarView) {
    if (this.s.sidebarView === view && !this.s.leftCollapsed) this.s.leftCollapsed = true;
    else {
      this.s.sidebarView = view;
      this.s.leftCollapsed = false;
    }
    this.save();
  }

  showView(view: SidebarView) {
    this.s.sidebarView = view;
    this.s.leftCollapsed = false;
    this.save();
  }

  showPanel(tab: PanelTab) {
    this.s.panelTab = tab;
    this.s.consoleCollapsed = false;
    this.save();
  }

  togglePanel(tab: PanelTab) {
    if (!this.s.consoleCollapsed && this.s.panelTab === tab) this.s.consoleCollapsed = true;
    else this.showPanel(tab);
    this.save();
  }
}

function clamp(v: number, min: number, max: number) {
  return Math.max(min, Math.min(max, v));
}

export const layout = new LayoutStore();
