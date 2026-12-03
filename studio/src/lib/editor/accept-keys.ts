/**
 * Which key accepts a suggestion: setting `editor.acceptSuggestion` = enter | tab | both.
 * Enter uses Monaco's "smart" mode: it accepts only when the suggestion changes what you typed,
 * so pressing Enter after a word you finished still starts a new line.
 * The first time a suggestion list opens, Studio asks once.
 */
import { monaco } from './monaco';
import { settings } from '$lib/stores/settings.svelte';
import { notify } from '$lib/stores/ui.svelte';

export type AcceptMode = 'enter' | 'tab' | 'both';

export function acceptMode(): AcceptMode {
  const m = settings.get<string>('editor.acceptSuggestion');
  return m === 'tab' || m === 'both' ? m : 'enter';
}

/** Editor option for the current mode. */
export function acceptOnEnter(mode = acceptMode()): 'off' | 'smart' {
  return mode === 'tab' ? 'off' : 'smart';
}

let tabRule: monaco.IDisposable | null = null;

/** Tab accepts unless the mode is Enter only (keybindings are global to all editors). */
export function applyTabRule(mode = acceptMode()) {
  if (mode === 'enter' && !tabRule) {
    tabRule = monaco.editor.addKeybindingRules([{ keybinding: monaco.KeyCode.Tab, command: '-acceptSelectedSuggestion' }]);
  } else if (mode !== 'enter' && tabRule) {
    tabRule.dispose();
    tabRule = null;
  }
}

const ASKED = 'editor.acceptSuggestionAsked';

/** Ask once (the first time a suggestion list shows) which key should accept suggestions. */
export function askAcceptKeyOnce() {
  if (!settings.loaded || settings.get(ASKED)) return;
  settings.set(ASKED, true);
  const pick = (m: AcceptMode) => () => settings.set('editor.acceptSuggestion', m);
  notify.info('Which key should accept a suggestion? Enter is on now. You can change it later in Settings → Editor.', [
    { label: 'Enter', run: pick('enter') },
    { label: 'Tab', run: pick('tab') },
    { label: 'Both', run: pick('both') },
  ]);
}
