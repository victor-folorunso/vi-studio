/** Every Studio command, registered once at startup. Menus, palette and keys all use these ids. */
import { commands, type Command } from './commands.svelte';
import { editor } from './stores/editor.svelte';
import { workspace } from './stores/workspace.svelte';
import { layout } from './stores/layout.svelte';
import { preview } from './stores/preview.svelte';
import { terminals } from './stores/terminal.svelte';
import { settings } from './stores/settings.svelte';
import { palette, notify, flags } from './stores/ui.svelte';
import { choice, dialogs, errMsg } from './stores/dialogs.svelte';
import { service } from '@vi/compiler';
import { viService } from './editor/vi-service';
import { output } from './stores/console.svelte';
import { learn } from './stores/learn.svelte';
import { session } from './stores/session.svelte';
import { ai } from './stores/ai.svelte';
import { git } from './stores/git.svelte';
import { LESSONS } from './learn/lessons';
import { api, isWeb, pickFolder, windowControls, openExternal } from './tauri';

const ed = (id: string) => () => editor.action(id);
/** The shell's way to set EAS_NO_VCS (the Expo project lives in .vi, outside git) before a command. */
function withEnv(shell: string, cmd: string): string {
  const s = shell.toLowerCase();
  if (s.includes('powershell') || s.includes('pwsh')) return `$env:EAS_NO_VCS='1'; ${cmd}`;
  if (s === 'cmd' || s.includes('cmd.exe')) return `set EAS_NO_VCS=1&& ${cmd}`;
  return `EAS_NO_VCS=1 ${cmd}`;
}

/**
 * Android / iOS build in Expo's cloud (EAS). Two questions, then a terminal runs `eas build`:
 * Expo sign-in, signing keys and Apple prompts happen there. Build numbers count up by themselves.
 */
async function buildNative() {
  const entry = editor.previewEntry ?? 'src/main.vi';
  const source = editor.textOf(entry) ?? (await api.fsRead(entry).catch(() => null));
  if (source == null) return notify.error(`Couldn't read ${entry}.`);
  // The config lives in its own file (src/config.vi): give appManifest the project's files.
  const m = service.appManifest(source, workspace.info?.name ?? 'vi-app', undefined, (p: string) => editor.textOf(p) ?? viService.files.get(p) ?? null, entry, () => [...viService.files.keys()]);
  if (m.problems.length) return notify.error(`Fix the config first: ${m.problems.join(' ')}`);
  const platform = await choice.choose(
    `Build "${m.name}" ${m.version}`,
    `Store id: ${m.id}${m.idGiven ? '' : ' (made from the name; add id: to config to choose your own, and never change it after publishing)'}. Builds run in Expo's cloud with a free Expo account.`,
    [
      { id: 'android', label: 'Android', primary: true },
      { id: 'ios', label: 'iOS' },
      { id: 'all', label: 'Both' },
      { id: 'cancel', label: 'Cancel' },
    ],
  );
  if (!platform || platform === 'cancel') return;
  const kind = await choice.choose(
    'What is the build for?',
    platform === 'ios'
      ? 'Store: an .ipa for the App Store / TestFlight (needs an Apple Developer account). Test: install on your registered iPhones.'
      : 'Store: an .aab for Google Play (and/or an .ipa for the App Store). Test: an .apk you can install straight on an Android phone.',
    [
      { id: 'production', label: 'Publish to the store', primary: true },
      { id: 'preview', label: 'Test on my phone' },
      { id: 'cancel', label: 'Cancel' },
    ],
  );
  if (!kind || kind === 'cancel') return;
  try {
    await api.buildPrepare({ name: m.name, id: m.id, version: m.version, slug: m.slug, icon: m.icon, splash: m.splash, scheme: m.scheme, website: m.website, ads: m.ads, mapsKey: m.mapsKey });
  } catch (e) {
    return notify.error(errMsg(e));
  }
  if (m.website) {
    notify.info(`Website links: upload the two files in .vi/website/.well-known/ to https://${m.website}/.well-known/ (fill in your Apple team id and the app's signing fingerprint first; the files say how).`);
  }
  const shell = settings.get<string>('terminal.shell') ?? 'powershell';
  const cmd = withEnv(shell, `npx --yes eas-cli@latest build --platform ${platform} --profile ${kind}`);
  terminals.create(shell, '.vi/expo', cmd, `Build ${platform}`);
  layout.showPanel('terminal');
  notify.info('Building in the terminal. Sign in to Expo when asked; the download link appears there (and on expo.dev) when the build is done.');
}

const needProject = () => {
  if (!workspace.info) {
    notify.warn('Open a folder first.', [{ label: 'Open Folder', run: () => commands.run('file.openFolder') }]);
    return false;
  }
  return true;
};

export function zoom(delta: number) {
  const cur = settings.get<number>('editor.fontSize') ?? 14;
  settings.set('editor.fontSize', delta === 0 ? 14 : Math.max(8, Math.min(40, cur + delta)));
}

export function registerAppCommands() {
  const list: Command[] = [
    // ── File ──
    { id: 'file.newFile', title: 'New File…', category: 'File', keybinding: 'Ctrl+N', run: () => needProject() && workspace.startCreate(false) },
    { id: 'file.newFolder', title: 'New Folder…', category: 'File', run: () => needProject() && workspace.startCreate(true) },
    { id: 'file.newProject', title: 'New Project…', category: 'File', keybinding: 'Ctrl+Alt+N', run: () => (flags.newProject = true) },
    { id: 'file.openFile', title: 'Open File…', category: 'File', keybinding: 'Ctrl+O', run: () => workspace.openFileDialog() },
    { id: 'file.openFolder', title: isWeb ? 'Open Project File…' : 'Open Folder…', category: 'File', keybinding: 'Ctrl+K Ctrl+O', run: () => workspace.openFolderDialog() },
    { id: 'file.download', title: 'Download Project', category: 'File', run: () => needProject() && workspace.downloadProject() },
    { id: 'file.upload', title: 'Upload Files…', category: 'File', run: () => needProject() && workspace.uploadFiles() },
    { id: 'file.openRecent', title: 'Open Recent…', category: 'File', keybinding: 'Ctrl+R', run: () => palette.show('', 'recent') },
    { id: 'file.save', title: 'Save', category: 'File', keybinding: 'Ctrl+S', run: () => editor.save() },
    { id: 'file.saveAs', title: 'Save As…', category: 'File', keybinding: 'Ctrl+Shift+S', run: () => editor.saveAs() },
    { id: 'file.saveAll', title: 'Save All', category: 'File', keybinding: 'Ctrl+K S', run: () => editor.saveAll() },
    { id: 'file.closeEditor', title: 'Close Editor', category: 'File', keybinding: 'Ctrl+W', run: () => editor.closeActive() },
    { id: 'file.closeAllEditors', title: 'Close All Editors', category: 'File', keybinding: 'Ctrl+K W', run: async () => { for (const g of [...editor.groups]) await editor.closeMany(g.id, () => true); } },
    { id: 'file.closeFolder', title: 'Close Folder', category: 'File', keybinding: 'Ctrl+K F', run: () => workspace.close() },
    { id: 'file.revealActive', title: 'Reveal Active File in File Explorer', category: 'File', keybinding: 'Shift+Alt+R', run: () => editor.activePath && workspace.reveal(editor.activePath) },
    { id: 'file.revealInExplorer', title: 'Reveal Active File in Explorer View', category: 'File', run: async () => { const p = editor.activePath; if (p) { await workspace.expandTo(p); workspace.select(p); layout.showView('explorer'); } } },
    { id: 'file.exit', title: 'Exit', category: 'File', run: () => windowControls.close() },
    { id: 'workbench.reopenClosed', title: 'Reopen Closed Editor', category: 'View', keybinding: 'Ctrl+Shift+T', run: () => editor.reopenClosed() },
    { id: 'workbench.nextTab', title: 'Next Editor', category: 'View', keybinding: 'Ctrl+Tab', run: () => editor.cycleTab(1) },
    { id: 'workbench.prevTab', title: 'Previous Editor', category: 'View', keybinding: 'Ctrl+Shift+Tab', run: () => editor.cycleTab(-1) },
    { id: 'workbench.nextTab2', title: 'Next Editor (PgDn)', category: 'View', keybinding: 'Ctrl+PageDown', hidden: true, run: () => editor.cycleTab(1) },
    { id: 'workbench.prevTab2', title: 'Previous Editor (PgUp)', category: 'View', keybinding: 'Ctrl+PageUp', hidden: true, run: () => editor.cycleTab(-1) },

    // ── Edit ──
    { id: 'edit.undo', title: 'Undo', category: 'Edit', keybinding: 'Ctrl+Z', editorOwns: true, run: () => editor.activeEditor?.trigger('studio', 'undo', null) },
    { id: 'edit.redo', title: 'Redo', category: 'Edit', keybinding: 'Ctrl+Y', editorOwns: true, run: () => editor.activeEditor?.trigger('studio', 'redo', null) },
    { id: 'edit.redo2', title: 'Redo', category: 'Edit', keybinding: 'Ctrl+Shift+Z', editorOwns: true, hidden: true, run: () => editor.activeEditor?.trigger('studio', 'redo', null) },
    { id: 'edit.cut', title: 'Cut', category: 'Edit', run: ed('editor.action.clipboardCutAction') },
    { id: 'edit.copy', title: 'Copy', category: 'Edit', run: ed('editor.action.clipboardCopyAction') },
    { id: 'edit.paste', title: 'Paste', category: 'Edit', run: ed('editor.action.clipboardPasteAction') },
    { id: 'edit.find', title: 'Find', category: 'Edit', keybinding: 'Ctrl+F', editorOwns: true, run: ed('actions.find') },
    { id: 'edit.replace', title: 'Replace', category: 'Edit', keybinding: 'Ctrl+H', editorOwns: true, run: ed('editor.action.startFindReplaceAction') },
    { id: 'edit.findInFiles', title: 'Find in Files', category: 'Edit', keybinding: 'Ctrl+Shift+F', run: () => layout.showView('search') },
    { id: 'edit.replaceInFiles', title: 'Replace in Files', category: 'Edit', keybinding: 'Ctrl+Shift+H', run: () => layout.showView('search') },
    { id: 'edit.toggleComment', title: 'Toggle Line Comment', category: 'Edit', keybinding: 'Ctrl+/', editorOwns: true, run: ed('editor.action.commentLine') },
    { id: 'edit.blockComment', title: 'Toggle Block Comment', category: 'Edit', keybinding: 'Shift+Alt+A', editorOwns: true, run: ed('editor.action.blockComment') },
    { id: 'edit.addComment', title: 'Add Line Comment', category: 'Edit', keybinding: 'Ctrl+K Ctrl+C', run: ed('editor.action.addCommentLine') },
    { id: 'edit.removeComment', title: 'Remove Line Comment', category: 'Edit', keybinding: 'Ctrl+K Ctrl+U', run: ed('editor.action.removeCommentLine') },
    { id: 'edit.format', title: 'Format Document', category: 'Edit', keybinding: 'Shift+Alt+F', editorOwns: true, run: ed('editor.action.formatDocument') },
    { id: 'edit.formatSelection', title: 'Format Selection', category: 'Edit', keybinding: 'Ctrl+K Ctrl+F', run: ed('editor.action.formatSelection') },
    { id: 'edit.trimWhitespace', title: 'Trim Trailing Whitespace', category: 'Edit', keybinding: 'Ctrl+K Ctrl+X', run: ed('editor.action.trimTrailingWhitespace') },

    // ── Selection ──
    { id: 'sel.all', title: 'Select All', category: 'Selection', keybinding: 'Ctrl+A', editorOwns: true, run: ed('editor.action.selectAll') },
    { id: 'sel.expand', title: 'Expand Selection', category: 'Selection', keybinding: 'Shift+Alt+Right', editorOwns: true, run: ed('editor.action.smartSelect.expand') },
    { id: 'sel.shrink', title: 'Shrink Selection', category: 'Selection', keybinding: 'Shift+Alt+Left', editorOwns: true, run: ed('editor.action.smartSelect.shrink') },
    { id: 'sel.copyLineUp', title: 'Copy Line Up', category: 'Selection', keybinding: 'Shift+Alt+Up', editorOwns: true, run: ed('editor.action.copyLinesUpAction') },
    { id: 'sel.copyLineDown', title: 'Copy Line Down', category: 'Selection', keybinding: 'Shift+Alt+Down', editorOwns: true, run: ed('editor.action.copyLinesDownAction') },
    { id: 'sel.moveLineUp', title: 'Move Line Up', category: 'Selection', keybinding: 'Alt+Up', editorOwns: true, run: ed('editor.action.moveLinesUpAction') },
    { id: 'sel.moveLineDown', title: 'Move Line Down', category: 'Selection', keybinding: 'Alt+Down', editorOwns: true, run: ed('editor.action.moveLinesDownAction') },
    { id: 'sel.deleteLine', title: 'Delete Line', category: 'Selection', keybinding: 'Ctrl+Shift+K', editorOwns: true, run: ed('editor.action.deleteLines') },
    { id: 'sel.cursorAbove', title: 'Add Cursor Above', category: 'Selection', keybinding: 'Ctrl+Alt+Up', editorOwns: true, run: ed('editor.action.insertCursorAbove') },
    { id: 'sel.cursorBelow', title: 'Add Cursor Below', category: 'Selection', keybinding: 'Ctrl+Alt+Down', editorOwns: true, run: ed('editor.action.insertCursorBelow') },
    { id: 'sel.addNext', title: 'Add Next Occurrence', category: 'Selection', keybinding: 'Ctrl+D', editorOwns: true, run: ed('editor.action.addSelectionToNextFindMatch') },
    { id: 'sel.allOccurrences', title: 'Select All Occurrences', category: 'Selection', keybinding: 'Ctrl+Shift+L', editorOwns: true, run: ed('editor.action.selectHighlights') },
    { id: 'sel.indent', title: 'Indent Line', category: 'Selection', keybinding: 'Ctrl+]', editorOwns: true, run: ed('editor.action.indentLines') },
    { id: 'sel.outdent', title: 'Outdent Line', category: 'Selection', keybinding: 'Ctrl+[', editorOwns: true, run: ed('editor.action.outdentLines') },
    { id: 'sel.columnMode', title: 'Column Selection Mode', category: 'Selection', run: () => settings.set('editor.columnSelection', !settings.get('editor.columnSelection')) },

    // ── View ──
    { id: 'view.commandPalette', title: 'Command Palette…', category: 'View', keybinding: 'Ctrl+Shift+P', run: () => palette.show('>') },
    { id: 'view.commandPaletteF1', title: 'Command Palette', category: 'View', keybinding: 'F1', hidden: true, run: () => palette.show('>') },
    { id: 'view.quickOpen', title: 'Go to File…', category: 'Go', keybinding: 'Ctrl+P', run: () => palette.show('') },
    { id: 'view.explorer', title: 'Show Explorer', category: 'View', keybinding: 'Ctrl+Shift+E', run: () => layout.showView('explorer') },
    { id: 'view.search', title: 'Show Search', category: 'View', run: () => layout.showView('search') },
    { id: 'view.learn', title: 'Show Learn', category: 'View', run: () => layout.showView('learn') },
    { id: 'view.problems', title: 'Show Problems', category: 'View', keybinding: 'Ctrl+Shift+M', run: () => layout.showPanel('problems') },
    { id: 'view.output', title: 'Show Output', category: 'View', keybinding: 'Ctrl+Shift+U', run: () => layout.showPanel('output') },
    { id: 'view.toggleSidebar', title: 'Toggle Primary Side Bar', category: 'View', keybinding: 'Ctrl+B', run: () => layout.toggle('leftCollapsed') },
    { id: 'view.togglePanel', title: 'Toggle Panel', category: 'View', keybinding: 'Ctrl+J', run: () => layout.toggle('consoleCollapsed') },
    { id: 'view.maximizePanel', title: 'Maximize Panel Size', category: 'View', run: () => layout.toggle('panelMaximized') },
    { id: 'view.togglePreview', title: 'Toggle Preview Panel', category: 'View', keybinding: 'Ctrl+Alt+B', run: () => layout.toggle('rightCollapsed') },
    { id: 'view.toggleMinimap', title: 'Toggle Minimap', category: 'View', run: () => settings.set('editor.minimap', !settings.get('editor.minimap')) },
    { id: 'view.wordWrap', title: 'Toggle Word Wrap', category: 'View', keybinding: 'Alt+Z', run: () => settings.set('editor.wordWrap', settings.get('editor.wordWrap') === 'on' ? 'off' : 'on') },
    { id: 'view.whitespace', title: 'Toggle Render Whitespace', category: 'View', run: () => settings.set('editor.renderWhitespace', settings.get('editor.renderWhitespace') === 'all' ? 'selection' : 'all') },
    { id: 'view.stickyScroll', title: 'Toggle Sticky Scroll', category: 'View', run: () => settings.set('editor.stickyScroll', !settings.get('editor.stickyScroll')) },
    // On the web these keys zoom the page, as in any site; the View menu still changes the editor font.
    { id: 'view.zoomIn', title: 'Zoom In', category: 'View', keybinding: isWeb ? undefined : 'Ctrl+=', run: () => zoom(1) },
    { id: 'view.zoomIn2', title: 'Zoom In', category: 'View', keybinding: isWeb ? undefined : 'Ctrl+Shift+=', hidden: true, run: () => zoom(1) },
    { id: 'view.zoomOut', title: 'Zoom Out', category: 'View', keybinding: isWeb ? undefined : 'Ctrl+-', run: () => zoom(-1) },
    { id: 'view.zoomReset', title: 'Reset Zoom', category: 'View', keybinding: isWeb ? undefined : 'Ctrl+0', run: () => zoom(0) },
    { id: 'view.split', title: 'Split Editor', category: 'View', keybinding: 'Ctrl+\\', run: () => editor.split() },
    { id: 'view.focusGroup1', title: 'Focus First Editor Group', category: 'View', keybinding: 'Ctrl+1', run: () => editor.focusGroup(0) },
    { id: 'view.focusGroup2', title: 'Focus Second Editor Group', category: 'View', keybinding: 'Ctrl+2', run: () => editor.focusGroup(1) },
    { id: 'view.focusGroup3', title: 'Focus Third Editor Group', category: 'View', keybinding: 'Ctrl+3', run: () => editor.focusGroup(2) },
    { id: 'view.markdownPreview', title: 'Markdown: Open Preview', category: 'View', keybinding: 'Ctrl+Shift+V', run: () => editor.openMarkdownPreview() },
    { id: 'view.markdownPreviewSide', title: 'Markdown: Open Preview to the Side', category: 'View', keybinding: 'Ctrl+K V', run: () => editor.openMarkdownPreview(editor.activePath, true) },
    { id: 'view.settings', title: 'Preferences: Open Settings', category: 'Preferences', keybinding: 'Ctrl+,', run: () => editor.openSettings() },
    { id: 'view.keybindings', title: 'Preferences: Keyboard Shortcuts', category: 'Preferences', keybinding: 'Ctrl+K Ctrl+S', run: () => editor.openKeybindings() },
    { id: 'view.theme', title: 'Preferences: Color Theme', category: 'Preferences', keybinding: 'Ctrl+K Ctrl+T', run: () => settings.set('appearance.theme', settings.theme === 'dark' ? 'light' : 'dark') },

    // ── Go ──
    { id: 'go.back', title: 'Go Back', category: 'Go', keybinding: 'Alt+Left', run: () => editor.navigate(-1) },
    { id: 'go.forward', title: 'Go Forward', category: 'Go', keybinding: 'Alt+Right', run: () => editor.navigate(1) },
    { id: 'go.line', title: 'Go to Line…', category: 'Go', keybinding: 'Ctrl+G', run: () => palette.show(':') },
    { id: 'go.symbol', title: 'Go to Symbol in Editor…', category: 'Go', keybinding: 'Ctrl+Shift+O', run: () => palette.show('@') },
    { id: 'go.definition', title: 'Go to Definition', category: 'Go', keybinding: 'F12', editorOwns: true, run: ed('editor.action.revealDefinition') },
    { id: 'go.peekDefinition', title: 'Peek Definition', category: 'Go', keybinding: 'Alt+F12', editorOwns: true, run: ed('editor.action.peekDefinition') },
    { id: 'go.references', title: 'Go to References', category: 'Go', keybinding: 'Shift+F12', editorOwns: true, run: ed('editor.action.goToReferences') },
    { id: 'go.rename', title: 'Rename Symbol', category: 'Go', keybinding: 'F2', editorOwns: true, run: ed('editor.action.rename') },
    { id: 'go.quickFix', title: 'Quick Fix…', category: 'Go', keybinding: 'Ctrl+.', editorOwns: true, run: ed('editor.action.quickFix') },
    { id: 'go.bracket', title: 'Go to Bracket', category: 'Go', keybinding: 'Ctrl+Shift+\\', editorOwns: true, run: ed('editor.action.jumpToBracket') },
    { id: 'go.nextProblem', title: 'Next Problem', category: 'Go', keybinding: 'F8', editorOwns: true, run: ed('editor.action.marker.nextInFiles') },
    { id: 'go.prevProblem', title: 'Previous Problem', category: 'Go', keybinding: 'Shift+F8', editorOwns: true, run: ed('editor.action.marker.prevInFiles') },
    { id: 'go.fold', title: 'Fold', category: 'Go', keybinding: 'Ctrl+Shift+[', editorOwns: true, run: ed('editor.fold') },
    { id: 'go.unfold', title: 'Unfold', category: 'Go', keybinding: 'Ctrl+Shift+]', editorOwns: true, run: ed('editor.unfold') },
    { id: 'go.foldAll', title: 'Fold All', category: 'Go', keybinding: 'Ctrl+K Ctrl+0', run: ed('editor.foldAll') },
    { id: 'go.unfoldAll', title: 'Unfold All', category: 'Go', keybinding: 'Ctrl+K Ctrl+J', run: ed('editor.unfoldAll') },
    { id: 'go.suggest', title: 'Trigger Suggest', category: 'Go', keybinding: 'Ctrl+Space', editorOwns: true, run: ed('editor.action.triggerSuggest') },

    // ── Run ──
    { id: 'run.start', title: 'Start Preview', category: 'Run', keybinding: 'F5', run: () => needProject() && preview.start() },
    { id: 'run.stop', title: 'Stop Preview', category: 'Run', keybinding: 'Shift+F5', run: () => preview.stop() },
    { id: 'run.restart', title: 'Restart Preview', category: 'Run', keybinding: 'Ctrl+Shift+F5', run: () => needProject() && preview.restart() },
    { id: 'run.reload', title: 'Reload Preview', category: 'Run', run: () => preview.reloadKey++ },
    { id: 'run.qr', title: 'Open on Phone (QR)…', category: 'Run', run: () => { layout.s.rightCollapsed = false; flags.qrOpen = true; } },
    { id: 'run.browser', title: 'Open Preview in Browser', category: 'Run', run: () => preview.status.webUrl && openExternal(preview.status.webUrl) },
    { id: 'run.tunnel', title: 'Toggle Tunnel Mode', category: 'Run', run: () => preview.setTunnel(!preview.status.tunnel) },
    {
      id: 'run.export', title: 'Export Expo Project…', category: 'Run',
      run: async () => {
        if (!needProject()) return;
        const dest = await pickFolder('Export Expo project to…');
        if (!dest) return;
        try {
          const out = await api.exportExpo(dest);
          notify.info(`Exported to ${out}`);
        } catch (e) {
          notify.error(errMsg(e));
        }
      },
    },
    {
      id: 'ai.ask', title: 'Ask the Assistant', category: 'Assistant', keybinding: 'Ctrl+I',
      run: () => {
        const ed = editor.activeEditor;
        const sel = ed?.getSelection();
        const model = ed?.getModel();
        const path = editor.activePath;
        if (sel && model && path && !sel.isEmpty()) {
          ai.selection = { path, from: sel.startLineNumber, to: sel.endLineNumber, text: model.getValueInRange(sel) };
        }
        layout.showView('assistant');
        ai.focusTick++;
      },
    },
    { id: 'ai.newChat', title: 'Assistant: New Chat', category: 'Assistant', run: () => { ai.newChat(); layout.showView('assistant'); } },
    { id: 'ai.stop', title: 'Assistant: Stop the Model', category: 'Assistant', run: () => void ai.stopServer() },
    { id: 'run.eas', title: 'Build for Android / iOS…', category: 'Run', run: () => needProject() && void buildNative() },

    // ── Git (Source Control) ──
    { id: 'view.scm', title: 'Show Source Control', category: 'View', keybinding: 'Ctrl+Shift+G', run: () => layout.showView('scm') },
    { id: 'git.init', title: 'Git: Initialize Repository', category: 'Git', run: () => git.initRepo() },
    { id: 'git.commit', title: 'Git: Commit', category: 'Git', run: () => { layout.showView('scm'); return git.commit(); } },
    { id: 'git.stageAll', title: 'Git: Stage All Changes', category: 'Git', run: () => git.stageAll() },
    { id: 'git.unstageAll', title: 'Git: Unstage All Changes', category: 'Git', run: () => git.unstageAll() },
    { id: 'git.discardAll', title: 'Git: Discard All Changes…', category: 'Git', run: () => git.discardAll() },
    { id: 'git.pull', title: 'Git: Pull', category: 'Git', run: () => git.pull() },
    { id: 'git.push', title: 'Git: Push', category: 'Git', run: () => git.push() },
    { id: 'git.sync', title: 'Git: Sync', category: 'Git', run: () => git.sync() },
    { id: 'git.fetch', title: 'Git: Fetch', category: 'Git', run: () => git.fetch() },
    { id: 'git.publish', title: 'Git: Publish to GitHub', category: 'Git', run: () => git.publish() },
    { id: 'git.createBranch', title: 'Git: Create Branch…', category: 'Git', run: () => git.createBranch() },
    { id: 'git.checkout', title: 'Git: Checkout Branch…', category: 'Git', run: () => git.pickBranch() },
    { id: 'git.refresh', title: 'Git: Refresh', category: 'Git', run: () => git.refresh() },

    // ── Terminal ──
    { id: 'terminal.toggle', title: 'Toggle Terminal', category: 'Terminal', keybinding: 'Ctrl+`', run: () => { if (!terminals.tabs.length) terminals.create(); layout.togglePanel('terminal'); } },
    { id: 'terminal.new', title: 'New Terminal', category: 'Terminal', keybinding: 'Ctrl+Shift+`', run: () => { terminals.create(); layout.showPanel('terminal'); } },
    { id: 'terminal.split', title: 'Split Terminal', category: 'Terminal', run: () => { terminals.create(); layout.showPanel('terminal'); } },
    { id: 'terminal.kill', title: 'Kill the Active Terminal', category: 'Terminal', run: () => terminals.kill() },
    { id: 'terminal.clear', title: 'Clear Terminal', category: 'Terminal', run: () => terminals.clear() },
    { id: 'terminal.selectShell', title: 'Select Default Shell…', category: 'Terminal', run: () => palette.show('', 'shell') },
    {
      id: 'terminal.rename', title: 'Rename Terminal…', category: 'Terminal',
      run: async () => {
        const k = terminals.active;
        if (k == null) return;
        const t = terminals.tabs.find((x) => x.key === k);
        const n = await dialogs.ask({ title: 'Rename Terminal', value: t?.title });
        if (n) terminals.rename(k, n);
      },
    },

    // ── Help ──
    { id: 'help.learn', title: 'Help: Learn Vi', category: 'Help', run: () => { layout.showView('learn'); editor.openLesson(learn.last ?? LESSONS[0].id); } },
    { id: 'help.startLearning', title: 'Start Learning', category: 'Help', run: () => { layout.showView('learn'); editor.openLesson(LESSONS[0].id); } },
    { id: 'help.welcome', title: 'Welcome', category: 'Help', run: () => workspace.close() },
    { id: 'help.about', title: 'About Vi Studio', category: 'Help', run: () => (flags.about = true) },
    { id: 'help.clearOutput', title: 'Output: Clear', category: 'Help', run: () => output.clear() },
    { id: 'help.saveSession', title: 'Developer: Save Session Now', category: 'Help', hidden: true, run: () => session.save() },
  ];
  commands.register(list);
}
